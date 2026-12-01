"""Efeito das nebulizações manuais na T_in (contrafactual pelo modelo e por dias análogos).

Para cada nebulização anotada em config.EVENTS:
  - previsão feita NO INÍCIO da nebulização pelo modelo treinado sem nebulização
    (validação deixando o dia de fora) contra a T_in medida em +h: resíduo < 0
    indica interior mais frio do que a dinâmica natural previa;
  - dias análogos: variação da T_in no mesmo horário (início → +h) nos dias sem
    nebulização, como segunda referência;
  - o que o sensor externo viu durante a nebulização (T_ext e RH_ext);
  - freio e estabilidade (o efeito que a equipe percebeu em campo): inclinação da
    T_in nos 30 min antes do início e na hora seguinte ao fim, e faixa/desvio da T_in
    nas 2 h seguintes, contra os mesmos horários nos dias sem nebulização.
São poucos eventos, curtos e sem controle: o resultado é indicativo (🟡), não prova.
"""
from __future__ import annotations

import numpy as np
import pandas as pd


def _at(X, t):
    r = X[X.t_local == t]
    return r.iloc[0] if len(r) else None


def _stats(X, a, b):
    """Inclinação (°C por 10 min, ajuste linear), média, desvio e faixa da T_in em [a, b]."""
    w = X[(X.t_local >= a) & (X.t_local <= b)]
    if len(w) < 3 or w.seg_id.nunique() > 1:
        return None
    t = (w.t_local - w.t_local.iloc[0]).dt.total_seconds() / 600
    return dict(inclinacao=float(np.polyfit(t, w.t_in, 1)[0]), media=float(w.t_in.mean()),
                desvio=float(w.t_in.std()), faixa=float(w.t_in.max() - w.t_in.min()), n=len(w))


def _brake(X, a, b, analog_days):
    """Freio/estabilidade: 30 min antes do início, 60 min e 120 min depois do fim."""
    wins = {"antes": (a - pd.Timedelta(minutes=30), a), "depois60": (b, b + pd.Timedelta(minutes=60)),
            "depois120": (b, b + pd.Timedelta(minutes=120))}
    row = {}
    for name, (w0, w1) in wins.items():
        ev = _stats(X, w0, w1)
        need = int((w1 - w0).total_seconds() // 600) + 1
        # janela do evento pode ser parcial (o 30/11 acaba 20 min depois do fim); a dos análogos, não
        full = ev is not None and ev["n"] >= need
        ana = []
        for d in analog_days:
            off = pd.Timestamp(d) - w0.normalize()
            st = _stats(X, w0 + off, w1 + off)
            if st is not None and st["n"] >= need:
                ana.append(st)
        row[f"{name}_analogos_n"] = len(ana)
        for k in ("inclinacao", "desvio", "faixa", "media"):
            if name == "antes" and k in ("desvio", "faixa", "media"):
                continue
            row[f"{name}_{k}"] = ev[k] if ev else np.nan
            row[f"{name}_{k}_analogos"] = float(np.mean([x[k] for x in ana])) if ana else np.nan
            row[f"{name}_{k}_analogos_min_max"] = (f"{min(x[k] for x in ana):.2f}..{max(x[k] for x in ana):.2f}"
                                                   if ana else "")
        row[f"{name}_n"] = ev["n"] if ev else 0
        row[f"{name}_completa"] = bool(full)
    return row


def analyze(X: pd.DataFrame, preds: dict, events: list, model: str, resid_sd: dict) -> pd.DataFrame:
    """preds: {h: DataFrame da validação com pred_<model> e t_local}."""
    neb_days = {pd.Timestamp(e["start"]).strftime("%Y-%m-%d") for e in events if e["kind"] == "nebulizacao"}
    out = []
    for e in events:
        if e["kind"] != "nebulizacao":
            continue
        a, b = pd.Timestamp(e["start"]), pd.Timestamp(e["end"])
        r0, r1 = _at(X, a), _at(X, b)
        if r0 is None:
            continue
        before = _at(X, a - pd.Timedelta(minutes=30))
        row = dict(inicio=a.strftime("%d/%m %H:%M"), fim=b.strftime("%H:%M"), duracao_min=int((b - a).total_seconds() // 60),
                   t_in_inicio=r0.t_in, t_out_inicio=r0.t_out, rh_out_inicio=r0.rh_out,
                   t_in_tendencia_antes_C_10min=(r0.t_in - before.t_in) / 3 if before is not None else np.nan,
                   t_out_var_durante=(r1.t_out - r0.t_out) if r1 is not None else np.nan,
                   rh_out_var_durante=(r1.rh_out - r0.rh_out) if r1 is not None else np.nan)
        for h, D in preds.items():
            p = D[D.t_local == a]
            obs = _at(X, a + pd.Timedelta(minutes=h))
            pred = float(p[f"pred_{model}"].iloc[0]) if len(p) else np.nan
            o = obs.t_in if obs is not None else np.nan
            row[f"prev_{h}min"] = pred
            row[f"medido_{h}min"] = o
            row[f"residuo_{h}min"] = o - pred
            row[f"residuo_{h}min_em_sd"] = (o - pred) / resid_sd[h] if resid_sd.get(h) else np.nan
            # dias análogos: mesma hora, sem nebulização, segmento contínuo
            deltas = []
            for d in sorted(set(X.day) - neb_days):
                t0 = pd.Timestamp(f"{d} {a.strftime('%H:%M')}")
                x0, x1 = _at(X, t0), _at(X, t0 + pd.Timedelta(minutes=h))
                if x0 is not None and x1 is not None and x0.seg_id == x1.seg_id:
                    deltas.append(x1.t_in - x0.t_in)
            row[f"analogos_{h}min_dT_media"] = float(np.mean(deltas)) if deltas else np.nan
            row[f"analogos_{h}min_dT_sd"] = float(np.std(deltas, ddof=1)) if len(deltas) > 1 else np.nan
            row[f"analogos_{h}min_n"] = len(deltas)
            row[f"medido_{h}min_dT"] = o - r0.t_in
        row.update(_brake(X, a, b, sorted(set(X.day) - neb_days)))
        out.append(row)
    return pd.DataFrame(out)
