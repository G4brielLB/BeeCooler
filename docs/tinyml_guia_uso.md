# TinyML do BeeCooler — guia de uso

Guia curto para operar o alerta de calor e retreinar o modelo. Detalhes técnicos, números e limites: [`tinyml_pipeline_v0.md`](tinyml_pipeline_v0.md) (as seções 9.3 e 9.7 contêm o resultado das nebulizações).
Estado em 30/11/2026, branch `feat/tinyml`.

## 1. O que o sistema faz

> Atualizado em 01/12/2026 (branch `feat/s3-firmware`): o alerta passou a olhar **só a previsão**. A regra antiga (liga em 36 °C, desliga em 35 °C) foi removida.

```text
nó (sensor_ml) a cada 10 min (de dia): mede T/RH → TinyML prevê a T_in daqui a 60 min
  → previsão ≥ limite de conforto (34 °C) e acima da T_in atual, em 2 registros seguidos: ALERTA
  → sessão LoRa na hora: STATUS + EVENT do alerta + dados pendentes
  → central → POST /v1/telemetry (sessions[].events) → API → painel
  → a equipe nebuliza à mão por ~15–20 min para frear a subida
```

- **Modelo:** uma rede neural pequena (MLP, 321 parâmetros) roda no próprio ESP32-S3, só entre 07h e 18h.
- **Precisão:** erro médio de ~0,2 °C na previsão de +60 min em dias que o modelo não viu.
- **Quando o alerta sai:** quando a T_in **prevista** para daqui a 60 min passa do limite de conforto e ainda está acima da T_in atual (aquecimento), em **2 registros seguidos**. Se um registro no meio sai da condição, a contagem volta a zero.
- **Repetição:** um alerta por subida; se a condição continuar sem interrupção, sai outro a cada 2 h.
- **Sem previsão, sem alerta:** na primeira hora depois de ligar, com sensor inválido ou à noite. "Temperatura elevada" pela T_in medida é calculada no painel, não no nó.
- **Envio:** o alerta vai num frame `EVENT` (16 B: hora, T_in, previsão, limite, horizonte, registros seguidos). Sem ACK, ele fica pendente e o nó tenta de novo a cada ciclo até a hora prevista.
- **Bit 14 das flags:** marca cada registro em que a previsão ficou acima do limite (mesmo sem confirmar).
- **Parâmetros** (flags do env `sensor_ml` no `platformio.ini`, 🟡 experimentais): `BEE_ALERT_COMFORT_MAX_C` (34 °C), `BEE_ALERT_CONFIRM_STEPS` (2), `BEE_ALERT_REALERT_MIN` (120).

**Agenda e energia do `sensor_ml`:**
- **06h–18h:** coleta a cada 10 min e envio a cada 1 h.
- **18h–06h:** coleta a cada 30 min e envio só às 18h, 0h e 6h (`BEE_NIGHT_SCHEDULE`).
- **Sem microSD** (`BEE_NO_SD`): o cartão não é inicializado nem usado. Os dados ficam no ring da flash até o ACK da central.

## 2. Rotina de campo (enquanto o atuador não é automático)

1. **Alerta no painel**: ligar a nebulização por **15–20 min**.
   - Com 20 min de nebulização no início da subida (29/11), a T_in parou de subir e ficou ~2 °C abaixo do previsto até a caixa entrar na sombra.
   - Com 10 min (30/11), o efeito foi pequeno.
2. **Anotar** o horário de início e fim da nebulização (anotar também chuva, temporal, abertura da caixa ou mudança de posição de sensor). Essas anotações são essenciais para medir o efeito.
3. **Não é preciso nebulizar a tarde toda.** Perto do meio-dia a caixa entra na sombra e a temperatura se estabiliza sozinha. O trecho que importa é entre o início da subida rápida (~10h) e a sombra (~12h).
4. Se possível, deixe alguns dias **sem** nebulizar, com tempo parecido, para comparação.

O que **não** fazer: mudar o sensor externo de lugar sem anotar. O modelo aprendeu a posição atual (sol pela manhã, sombra ao meio-dia).

## 3. Gravar o firmware no nó

```powershell
cd BeeCooler
pio run -e sensor_ml -t upload        # sensor_prod + TinyML
pio device monitor                    # linhas "[ml ...]" a cada ciclo
```

- Na bancada, use `sensor_ml_fast` (ciclo de 30 s). Esses registros não entram no conjunto de dados.
- No monitor, cada ciclo imprime algo como: `ml seq=… motivo=ok acima=1 seguidos=2 alerta=1 t_in=34.80 prev60min=35.40 limite=35.0 virtual=… h=10.83 us=…`; o envio aparece como `[alerta] EVENT seq=… ACK`.
- Valores de `motivo`:
  - `aquecendo`: primeira hora depois de ligar o nó; sem previsão, sem alerta.
  - `noite`: fora da janela 07–18h.
  - `ext_invalido`: sensor externo com falha; sem previsão.
  - `int_virtual`: sensor interno com falha; a T_in passa a ser estimada pelo sensor externo, sem previsão.
  - `sem_sensor` ou `sem_relogio`: sem alerta.
- ⚠️ **O `sensor_ml` ainda não foi compilado nem rodado no S3** (o PlatformIO não estava instalado na máquina em que foi escrito). Antes de levar a campo:
  - rode `pio test -e native -f test_tinyml`;
  - rode `pio run -e sensor_ml`;
  - teste na bancada com o `sensor_ml_fast`.
- O card de alerta do painel (`dashboard/js/app.js`) foi testado no navegador só com `?mock&alerta` (branch `feat/painel-tinyml`); falta republicar no S3 e ver um alerta real.

## 4. Retreinar com dados novos

**Pré-requisitos:** Python 3.12 e `uv` (instalação na primeira vez):

```powershell
cd BeeCooler
uv venv .venv --python 3.12
uv pip install --python .venv/Scripts/python.exe -r requirements.txt
```

**Passos:**

1. **Dados** — na pasta `coleta_dados/`, ao lado do repositório (ou na pasta indicada em `$env:BEECOOLER_DATA`). Os arquivos originais não devem ser editados.
   - **Export do DynamoDB:** salve como `coleta_dados/results-<n>.csv`, no mesmo formato do `results-3.csv`. O pipeline lê a coluna `raw`. Um export novo e completo pode substituir o anterior; registros repetidos são descartados.
   - **microSD:** copie para `coleta_dados/<campanha>/BEE/N01/<AAAAMMDD>/` (`rec.bin`).
2. **Anotar eventos** em `analysis/ml/config.py`:
   - nebulizações e temporais em `EVENTS`. A nebulização fica fora do treino e entra na análise de efeito;
   - para simular "sem nebulização", acrescente a nebulização em `COUNTERFACTUAL`, com `cut` = último registro antes do início.
3. **Rodar:**
   ```powershell
   cd BeeCooler/analysis/ml
   ../../.venv/Scripts/python.exe run_all.py
   ```
   O resumo sai em `out/run_log.txt`.
4. **Conferir:**
   - **Erros:** `out/metricas.json`, chaves `modelos.horizontes` (erro por horizonte) e `exportacao.paridade_c` (precisa terminar em `OK`, se houver `gcc`).
   - **Nebulizações:** `out/figs/08_nebulizacoes.png` e `09_contrafactual.png`, e as tabelas `out/nebulizacoes_efeito.csv` e `out/contrafactual_sem_nebulizacao.csv`.
5. **Levar ao firmware:**
   - O `run_all.py` já reescreve `lib/BeeCoolerML/src/beecooler_tinyml.h` e `test/test_tinyml/vectors.h`.
   - Rode `pio test -e native -f test_tinyml`, depois `pio run -e sensor_ml -t upload`.
   - Commite junto o modelo e as saídas (`analysis/ml/out`).

**Parâmetros mais prováveis de mudar** (`config.py`):

| Parâmetro | Hoje | O que faz |
|---|---|---|
| `LABEL["t_on"]` / `["t_off"]` | 36 / 35 °C | só rótulos e figuras do treino; o alerta do nó usa `BEE_ALERT_COMFORT_MAX_C` (a revisar na fase de melhorias do TinyML) |
| `HORIZON_MIN` | 60 | antecedência da previsão (30 dá menos alertas falsos e menos aviso) |
| `LABEL["day_window_h"]` | (7, 18) | horário em que o TinyML decide |
| `EVENTS`, `COUNTERFACTUAL` | 29 e 30/11 | nebulizações anotadas |

## 5. Onde está cada coisa

| Caminho | Conteúdo |
|---|---|
| `analysis/ml/` | pipeline Python (`run_all.py`, `config.py`, `beeml/`), com o `README.md` técnico |
| `analysis/ml/out/` | resultados: figuras, métricas, tabelas |
| `lib/BeeCoolerML/` | TinyML em C (o cabeçalho é gerado; não editar à mão) |
| `src/sensor_prod/main.cpp` | firmware; a parte do TinyML fica em `#if BEE_TINYML` |
| `test/test_tinyml/` | teste nativo da lib contra o Python |
| `dashboard/js/app.js` | card de alerta no painel (`dashboard/BeeCooler_Dashboard.md`, seção v9) |
| `docs/tinyml_pipeline_v0.md` | documento técnico completo (v0 e v1) |

## 6. Limites (ler antes de tirar conclusões)

- **Uma colônia de tiúba, um nó e ~8 dias**, quase todos de sol forte. Os números não valem para *Apis mellifera* nem para o apiário da Fase 3.
- **Efeito da nebulização:** é claro num evento (29/11, 20 min) e fraco no outro (30/11, 10 min). Ainda é indicativo, não prova.
- **Sensor virtual** (estimar a T_in só pelo sensor externo): é um estudo, não substitui o sensor interno.
- **O que não foi validado:** a compilação e a execução no S3, o painel publicado e a corrente extra das sessões LoRa antecipadas.
