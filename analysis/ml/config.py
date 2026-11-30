"""Parâmetros do pipeline de TinyML do BeeCooler.

Tudo que é escolha (limiares, horizontes, regras de QC) fica aqui, para que o
pipeline possa ser re-treinado com novas coletas sem mexer no código: basta
colocar os novos dias em `coleta_dados/<campanha>/BEE/<nó>/<AAAAMMDD>/` e rodar
`python run_all.py`.

Convenção dos documentos: ✅ fechado · 🟡 provisório · 🔴 pendente de validação.
"""
import os
from pathlib import Path

ML_DIR = Path(__file__).resolve().parent
# BeeCooler/analysis/ml -> system-computationals/
ROOT = ML_DIR.parents[2]
# Raiz dos dados de campo (somente leitura, fora do repositório). Cada subpasta com
# BEE/<nó>/<dia>/rec.bin é lida. Pode ser trocada pela variável de ambiente BEECOOLER_DATA.
DATA_ROOT = Path(os.environ.get("BEECOOLER_DATA", ROOT / "coleta_dados"))
OUT = ML_DIR / "out"
REPO = ML_DIR.parents[1]
# Destinos no firmware: o cabeçalho gerado vira a lib BeeCoolerML e os vetores
# alimentam o teste nativo (pio test -e native -f test_tinyml).
LIB_ML_DIR = REPO / "lib" / "BeeCoolerML" / "src"
TEST_ML_DIR = REPO / "test" / "test_tinyml"

# Fuso do local de coleta (o DS1302 grava epoch UTC).
UTC_OFFSET_H = -3

# ---------------------------------------------------------------- fontes
# Além dos rec.bin do microSD, exports do DynamoDB (registro canônico de 24 B em
# base64 na coluna `raw`). Onde as duas fontes têm o mesmo (nó, seq), vale o microSD.
CLOUD_CSVS = sorted(DATA_ROOT.glob("results-*.csv"))
CLOUD_NODE_MAP = {1: "N01"}           # node_id na nuvem -> nó no microSD
# Início da campanha de campo por nó: a nuvem também guarda bancada (05/10) e
# epochs inválidos (2099) com os mesmos seq; tudo antes disto é descartado.
CAMPAIGN_START = {"N01": "2026-11-21"}

# Eventos anotados pela equipe (hora local). A nebulização manual fica FORA do
# treino (o modelo aprende a dinâmica natural) e é avaliada à parte, incluindo
# NEB_AFTER_MIN de efeito residual depois do fim. O temporal é natural: fica no treino.
EVENTS = [
    dict(kind="nebulizacao", start="2026-11-28 18:00", end="2026-11-28 18:30"),
    dict(kind="nebulizacao", start="2026-11-29 10:50", end="2026-11-29 11:10"),
    dict(kind="nebulizacao", start="2026-11-30 10:30", end="2026-11-30 10:40"),
    dict(kind="temporal", start="2026-11-28 20:20", end="2026-11-28 20:30"),
]
NEB_AFTER_MIN = 60
# Contrafactual "sem nebulização": a partir do último registro antes da nebulização
# (corte), simula a T_in até `until` com modelos treinados sem nebulização.
COUNTERFACTUAL = [
    dict(cut="2026-11-29 10:40", start="2026-11-29 10:50", end="2026-11-29 11:10", until="2026-11-29 14:00"),
    dict(cut="2026-11-30 10:20", start="2026-11-30 10:30", end="2026-11-30 10:40", until="2026-11-30 14:00"),
]

# ---------------------------------------------------------------- QC
QC = dict(
    nominal_period_s=600,          # grade de 10 min
    test_fast_period_s=60,         # registros com período <= isto são do modo TEST_FAST (bancada)
    segment_gap_s=3600,            # lacuna > 60 min quebra o segmento (o nó também perde a RTC RAM num cold boot)
    t_valid=(5.0, 60.0),           # faixa física plausível de T (°C)
    rh_out_min=0.5,                # RH_ext <= isto = falha do SHT30 externo (observado em 24/11 e 27/11)
    max_step_c=10.0,               # salto > 10 °C em 10 min = suspeito (sol direto já dá +6 °C em 10 min no sensor externo)
    vib_peak_sat=6553.0,           # vib_peak saturado (0xFFFF·0,1 mg)
)

# ---------------------------------------------------------------- features
# Constantes de tempo das médias móveis exponenciais (inércia térmica), em minutos.
EMA_TAUS_MIN = (30, 60, 120, 240)
# Amostras descartadas no início de cada segmento (EMA ainda não convergiu): 60 min.
WARMUP_MIN = 60

# ---------------------------------------------------------------- rótulos (🟡 provisórios)
# Não há limiar publicado específico para tiúba (Melipona fasciculata); ver
# docs/tinyml_pipeline_v0.md, seção "Revisão rápida". Valores escolhidos como
# ponto de partida e avaliados em análise de sensibilidade.
LABEL = dict(
    t_on=36.0,             # liga a nebulização quando T_in >= t_on (ou a previsão atinge t_on)
    t_off=35.0,            # desliga quando T_in <= t_off (histerese de 1 °C)
    min_on_min=20,         # tempo mínimo ligado
    min_off_min=20,        # tempo mínimo desligado
    t_alarm=40.0,          # alarme (aproxima-se de CTmax de outros Meliponini, ~43–44 °C)
    # Janela do TinyML (D34). Testada 07–19h na v1, mas depois das 18h a T_in já está
    # caindo e a nebulização de 28/11 18:00 foi só teste: mantida 07–18h.
    day_window_h=(7, 18),
)
SENSITIVITY_T_ON = (35.0, 36.0, 37.0)

# ---------------------------------------------------------------- modelos
HORIZON_MIN = 60            # horizonte do modelo exportado: o alerta sai ~1 h antes (operação manual da bomba)
HORIZONS_EVAL = (30, 60, 90)  # horizontes comparados na validação (múltiplos de 10 min)
# Validação temporal: treina antes desta data e testa depois (dias que o modelo nunca viu,
# com outro tempo e as nebulizações). Complementa a validação deixando um dia de fora.
HOLDOUT_FROM = "2026-11-28"
RANDOM_STATE = 0
MLP_HIDDEN = (16, 8)
# L2 forte: com ~650 amostras a MLP sobreajusta com alpha pequeno (varredura em
# docs/tinyml_pipeline_v0.md: alpha 1e-3/1e-1/1 × camadas (4,)/(8,)/(16,8)).
MLP_ALPHA = 1.0
# Modelo exportado por tarefa: "auto" = MLP só se o MAE LODO for >= MIN_GAIN melhor que o
# linear (o mais simples vence empate); ou force "linear" / "mlp".
MODEL_CHOICE = {"FC": "auto", "VS": "auto"}
MLP_MIN_GAIN = 0.05
