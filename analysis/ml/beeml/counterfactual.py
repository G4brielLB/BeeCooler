"""Contrafactual da nebulização: como estaria a T_in SEM nebulizar.

A partir do último registro antes da nebulização (o "corte"), um modelo DIRETO por
horizonte (10, 20, …, 240 min) prevê T_in(corte + h) usando só o que foi medido até
o corte. Não se encadeia o modelo de +60 min porque isso exigiria a T_ext futura,
que a própria nebulização altera.

Implementação: UMA MLP multi-saída (média de 5 sementes) prevê todos os horizontes
de uma vez, para a trajetória ser coerente (modelos separados por horizonte davam
saltos de até 1,4 °C entre passos vizinhos). Treino: todos os dias exceto o dia
simulado, só com amostras cuja janela inteira [t, t + H] fica longe de nebulização.
Incerteza: erros fora da amostra (deixando um dia de fora) de previsões feitas na
mesma faixa de horário (corte ± 40 min) em dias sem nebulização, percentis 5–95 %.
Segunda referência: dias sem nebulização, mesmos horários, ancorados na T_in do corte.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .features import FC_FEATURES
from .train import linear, mlp

HORIZONS = tuple(range(10, 250, 10))


def _targets(X: pd.DataFrame, h: int) -> tuple[np.ndarray, np.ndarray]:
    """T_in em t + h (mesmo segmento) e se [t, t + h] fica livre de nebulização."""
    y = np.full(len(X), np.nan)
    clean = np.ones(len(X), dtype=bool)
    for sg, g in X.groupby("seg_id"):
        ts = g.ts.to_numpy()
        tin = g.t_in.to_numpy()
        neb_ts = ts[g.neb_effect.to_numpy()]
        pos = np.searchsorted(ts, ts + h * 60)
        ok = (pos < len(ts)) & (ts[np.minimum(pos, len(ts) - 1)] == ts + h * 60)
        idx = g.index.to_numpy()
        y[X.index.get_indexer(idx[ok])] = tin[pos[ok]]
        if len(neb_ts):
            lo = np.searchsorted(neb_ts, ts, side="left")
            hi = np.searchsorted(neb_ts, ts + h * 60, side="right")
            clean[X.index.get_indexer(idx)] = hi == lo
    return y, clean


class _Ensemble:
    """Média de várias MLPs multi-saída (sementes diferentes): trajetória mais estável."""

    def __init__(self, cfg, seeds=5):
        self.ms = [make_pipeline(StandardScaler(), MLPRegressor(hidden_layer_sizes=(32, 16), alpha=cfg.MLP_ALPHA,
                                                                 max_iter=5000, learning_rate_init=3e-3,
                                                                 random_state=cfg.RANDOM_STATE + k))
                   for k in range(seeds)]

    def fit(self, X, Y):
        for m in self.ms:
            m.fit(X, Y)
        return self

    def predict(self, X):
        return np.mean([m.predict(X) for m in self.ms], axis=0)


def _fit(kind, cfg, Xtr, Ytr):
    m = _Ensemble(cfg) if kind == "mlp" else clone(linear())
    return m.fit(Xtr, Ytr)


def _matrix(X, hs):
    """ΔT_in para todos os horizontes; amostra válida se todos existem e nenhum toca nebulização."""
    Y = np.full((len(X), len(hs)), np.nan)
    ok = np.ones(len(X), dtype=bool)
    for j, h in enumerate(hs):
        y, clean = _targets(X, h)
        Y[:, j] = y - X.t_in.to_numpy()
        ok &= ~np.isnan(Y[:, j]) & clean
    return Y, ok


def simulate(X: pd.DataFrame, cfg, cut: str, until: str, neb_days: set, band_window_min: int = 40) -> pd.DataFrame:
    """Uma MLP multi-saída prevê de uma vez T_in(corte + 10 … corte + H) a partir do estado no corte."""
    X = X[X.age_min >= cfg.WARMUP_MIN].reset_index(drop=True)
    cut_t, until_t = pd.Timestamp(cut), pd.Timestamp(until)
    r0 = X[X.t_local == cut_t]
    if r0.empty:
        raise ValueError(f"sem registro utilizável em {cut}")
    r0 = r0.iloc[0]
    day = cut_t.strftime("%Y-%m-%d")
    cut_hour = cut_t.hour + cut_t.minute / 60
    hs = [h for h in HORIZONS if cut_t + pd.Timedelta(minutes=h) <= until_t]
    Y, ok = _matrix(X, hs)
    days = X.day.to_numpy()
    x0 = r0[FC_FEATURES].to_frame().T.astype(float)
    tr = ok & (days != day)
    sims = {k: r0.t_in + _fit(k, cfg, X.loc[tr, FC_FEATURES], Y[tr]).predict(x0)[0] for k in ("mlp", "linear")}
    # incerteza: LODO em dias sem nebulização, partidas na mesma faixa de horário
    near = ok & (np.abs(X.hour.to_numpy() - cut_hour) <= band_window_min / 60) & ~np.isin(days, list(neb_days))
    E = {}
    for kind in ("mlp", "linear"):
        errs = []
        for d in sorted(set(days[near])):
            te = near & (days == d)
            trd = ok & (days != d) & (days != day)
            errs.append(Y[te] - _fit(kind, cfg, X.loc[trd, FC_FEATURES], Y[trd]).predict(X.loc[te, FC_FEATURES]))
        E[kind] = np.vstack(errs) if errs else np.full((0, len(hs)), np.nan)
    rows = []
    for j, h in enumerate(hs):
        t_h = cut_t + pd.Timedelta(minutes=h)
        row = dict(hora=t_h, h_min=h, sim_mlp=float(sims["mlp"][j]), sim_linear=float(sims["linear"][j]))
        for kind in ("mlp", "linear"):
            e = E[kind][:, j]
            row[f"{kind}_erro_p05"] = float(np.percentile(e, 5)) if len(e) else np.nan
            row[f"{kind}_erro_p95"] = float(np.percentile(e, 95)) if len(e) else np.nan
            row[f"{kind}_mae"] = float(np.mean(np.abs(e))) if len(e) else np.nan
        row["erro_n"] = len(E["mlp"])
        ana = []
        for d in sorted(set(X.day) - neb_days - {day}):
            off = pd.Timestamp(d) - cut_t.normalize()
            a0, a1 = X[X.t_local == cut_t + off], X[X.t_local == t_h + off]
            if len(a0) and len(a1) and a0.seg_id.iloc[0] == a1.seg_id.iloc[0]:
                ana.append(r0.t_in + a1.t_in.iloc[0] - a0.t_in.iloc[0])
        row.update(analogos_media=float(np.mean(ana)) if ana else np.nan, analogos_min=float(np.min(ana)) if ana else np.nan,
                   analogos_max=float(np.max(ana)) if ana else np.nan, analogos_n=len(ana))
        meas = X[X.t_local == t_h]
        row["medido"] = float(meas.t_in.iloc[0]) if len(meas) else np.nan
        rows.append(row)
    out = pd.DataFrame(rows)
    for kind in ("mlp", "linear"):
        out[f"{kind}_lo"] = out[f"sim_{kind}"] + out[f"{kind}_erro_p05"]
        out[f"{kind}_hi"] = out[f"sim_{kind}"] + out[f"{kind}_erro_p95"]
    out.insert(0, "corte", cut_t)
    out.insert(1, "t_in_corte", r0.t_in)
    out.attrs["amostras_treino"] = int(tr.sum())
    return out


def _slope(t, v):
    m = ~np.isnan(v)
    if m.sum() < 3:
        return np.nan
    return float(np.polyfit(t[m], v[m], 1)[0])


def summarize(sim: pd.DataFrame, neb_start: str, neb_end: str) -> dict:
    """Medido × referências: viés antes do efeito, inclinação na hora seguinte ao fim
    (°C por 10 min) e diferenças em horários fixos."""
    st, e = pd.Timestamp(neb_start), pd.Timestamp(neb_end)
    refs = {"linear": "sim_linear", "mlp": "sim_mlp", "analogos": "analogos_media"}
    pre = sim[sim.hora <= st]  # registros até o início: a nebulização ainda não agiu
    after = sim[(sim.hora >= e) & (sim.hora <= e + pd.Timedelta(minutes=60))]
    t = ((after.hora - e).dt.total_seconds() / 600).to_numpy()
    res = dict(corte=str(sim.corte.iloc[0]), t_in_corte=float(sim.t_in_corte.iloc[0]),
               medido_ate=str(sim.dropna(subset=["medido"]).hora.max()),
               inclinacao_depois_medida=_slope(t, after.medido.to_numpy()))
    for k, c in refs.items():
        res[f"vies_antes_do_efeito_{k}"] = float((pre[c] - pre.medido).mean()) if len(pre) else None
        res[f"inclinacao_depois_{k}"] = _slope(t, after[c].to_numpy())
        res[f"max_{k}_ate_14h"] = float(sim[c].max())
    res["max_medido"] = float(sim.medido.max())
    for hh in ("11:00", "11:30", "12:00", "12:30", "13:00", "14:00"):
        r = sim[sim.hora.dt.strftime("%H:%M") == hh]
        if not len(r):
            continue
        r = r.iloc[0]
        res[f"{hh}_medido"] = None if np.isnan(r.medido) else round(float(r.medido), 2)
        for k, c in refs.items():
            res[f"{hh}_{k}"] = round(float(r[c]), 2)
        res[f"{hh}_faixa_linear"] = [round(float(r.linear_lo), 2), round(float(r.linear_hi), 2)]
        res[f"{hh}_faixa_mlp"] = [round(float(r.mlp_lo), 2), round(float(r.mlp_hi), 2)]
    return res
