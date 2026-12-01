# Pipeline de TinyML — BeeCooler

> Dados de campo (`coleta_dados/`, fora do repositório, somente leitura) → QC → features → rótulos → modelos (validação deixando um dia de fora) → cabeçalho C em `lib/BeeCoolerML/`, usado pela variante de firmware `sensor_ml`.
> **Guia de uso** (rotina de campo, firmware, retreino): **[`docs/tinyml_guia_uso.md`](../../docs/tinyml_guia_uso.md)**. Decisões, resultados e limites: [`docs/tinyml_pipeline_v0.md`](../../docs/tinyml_pipeline_v0.md).

## Rodar

O ambiente Python é o da raiz do repositório (`BeeCooler/.venv`, dependências em `BeeCooler/requirements.txt`):

```powershell
cd BeeCooler
uv venv .venv --python 3.12
uv pip install --python .venv/Scripts/python.exe -r requirements.txt
cd analysis/ml
../../.venv/Scripts/python.exe run_all.py
```

Por padrão os dados são lidos de `../coleta_dados` em relação à pasta que contém o repositório; em outra máquina, aponte `BEECOOLER_DATA` para a pasta da coleta (`$env:BEECOOLER_DATA = "D:/coleta_dados"`).

`requirements.lock.txt` congela as versões com que o pipeline foi treinado. O teste de paridade C precisa de um `gcc` no PATH; sem ele, o resto roda e a paridade é marcada como "não executado".

## Re-treinar com mais dados

1. **Dados** (somente leitura) em `coleta_dados/`:
   - exports do DynamoDB, como `results-<n>.csv` (lidos pela coluna `raw`; nó da nuvem → nó do SD em `CLOUD_NODE_MAP`);
   - microSD em `<campanha>/BEE/<nó>/<AAAAMMDD>/rec.bin`.
   Onde as duas fontes têm o mesmo `(nó, seq)`, vale o microSD. Tudo antes de `CAMPAIGN_START` é descartado.
2. **Anotar** nebulizações e temporais em `config.EVENTS`, e as simulações "sem nebulização" em `config.COUNTERFACTUAL`.
3. **Rodar** `run_all.py`. QC, validações (deixando um dia de fora e temporal), análise das nebulizações, contrafactual e exportação são refeitos. A MLP só é exportada se for ≥ 5 % melhor que o linear (`MODEL_CHOICE = "auto"`).
4. O `run_all.py` sobrescreve `lib/BeeCoolerML/src/beecooler_tinyml.h` e `test/test_tinyml/vectors.h`. Compare `out/metricas.json` com a versão anterior, rode `pio test -e native -f test_tinyml` e só então commite o novo modelo.

Limiares, horizonte, regras de QC e hiperparâmetros ficam em `config.py`.

## Estrutura

| Arquivo | Papel |
|---|---|
| `config.py` | caminhos, regras de QC, limiares de rótulo (🟡), horizonte, hiperparâmetros |
| `beeml/ingest.py` | decodifica `rec.bin` (ExtendedRecord 64 B, CRC16) e os exports do DynamoDB (`raw`, 24 B) |
| `beeml/qc.py` | marca exclusões (TEST_FAST, falha do SHT30 externo, saltos) e segmentos contínuos |
| `beeml/features.py` | features em *streaming* (EMAs com passo irregular, tendências, hora) — mesmo algoritmo do C |
| `beeml/labels.py` | rótulo por histerese, rótulo antecipado, episódios |
| `beeml/train.py` | baselines + linear + árvore + MLP; validação deixando um dia de fora; avaliação da decisão da bomba |
| `beeml/export.py` | modelo final → `lib/BeeCoolerML/src/beecooler_tinyml.h` (float32 e INT8), `test/test_tinyml/vectors.h`, vetores CSV e paridade C |
| `beeml/events.py` | efeito das nebulizações: previsão no início, dias análogos, freio e estabilidade |
| `beeml/counterfactual.py` | simulação da T_in sem nebulização a partir do corte (MLP e linear multi-saída) |
| `beeml/eda.py` | figuras |
| `run_all.py` | executa tudo e grava `out/` |

## Saídas (`out/`)

`registros_qc.csv` (todos os registros com motivo de exclusão) · `features_rotulos.csv` · `episodios_regra.csv` · `pred_lodo_*.csv` (previsões fora da amostra) · `nebulizacoes_efeito.csv` · `contrafactual_sem_nebulizacao.csv` · `metricas.json` · `run_log.txt` · `figs/*.png` · `c/test_vectors.csv`, `c/parity_test.c`. O cabeçalho do modelo fica em `lib/BeeCoolerML/src/`.
