"""Efeito das nebulizações manuais na T_in (contrafactual pelo modelo e por dias análogos).

Para cada nebulização anotada em config.EVENTS:
  - previsão feita NO INÍCIO da nebulização pelo modelo treinado sem nebulização
    (validação deixando o dia de fora) contra a T_in medida em +h: resíduo < 0
    indica interior mais frio do que a dinâmica natural previa;
  - dias análogos: variação da T_in no mesmo horário (início → +h) nos dias sem
    nebulização, como segunda referência;
  - o que o sensor externo viu durante a nebulização (T_ext e RH_ext).
São poucos eventos, curtos e sem controle: o resultado é indicativo (🟡), não prova.
"""
from __future__ import annotations

import numpy as np
import pandas as pd


def _at(X, t):
    r = X[X.t_local == t]
    return r.iloc[0] if len(r) else None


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
        out.append(row)
    return pd.DataFrame(out)
