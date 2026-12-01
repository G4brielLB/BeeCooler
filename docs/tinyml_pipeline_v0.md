# BeeCooler — Pipeline de TinyML v0 (atuação e sensor virtual)

**Versão:** v1 — 30/11/2026 (v0 de 27/11; a seção 9 resume o que mudou) · **Código:** `../analysis/ml/` (`run_all.py`) · **Dados:** `coleta_dados/coleta1e2/BEE/N01/` (microSD, 22–27/11) e `coleta_dados/results-3.csv` (export do DynamoDB, até 30/11 12:00) — campo, tiúba, quintal; fora do repositório, caminho em `BEECOOLER_DATA` ou `config.DATA_ROOT`)
Convenção: `✅` fechado · `🟡` provisório · `🔴` pendente de medição ou validação.

> **Para usar** (rotina de campo, gravar o firmware, retreinar): [`tinyml_guia_uso.md`](tinyml_guia_uso.md). Este documento é o registro técnico: as seções 1–8 são da **v0 (dados até 27/11, previsão de +30 min)**; o estado atual (+60 min, alerta pelo LoRa, nebulizações) está na **seção 9**.

> **Escopo dos dados.** As seções 2–8 descrevem a v0 e a seção 9 acrescenta 28–30/11 (temporal e três nebulizações manuais). Os números da v0 vêm de **uma colônia de *Melipona fasciculata* (tiúba), um nó (N01), ~4,5 dias úteis, tempo estável e ensolarado**, no quintal da casa de um integrante. Não extrapolar para *Apis mellifera*, para o apiário da Fase 3, nem para dias nublados ou chuvosos.

---

## 1. Objetivos

| # | Objetivo | Formulação adotada |
|---|---|---|
| A | Indicar **quando** acionar a bomba de nebulização e **por quanto tempo** | Previsão de T_in em +30 min (regressão, formulação B da seção 31 de `energia_revisao_v6.md` (documentação de engenharia da equipe, fora do repositório)), com uma camada de regras de histerese decidindo a bomba |
| B | Avaliar se o sensor **externo** consegue estimar a T_in (eliminar o SHT30 interno) | Regressão T_in(t) usando só o sensor externo e a hora (sensor virtual) |

A nebulização é **externa**: a água é borrifada no ambiente ao redor da caixa, não dentro dela. Para o sensor virtual isso é favorável, porque o sensor externo enxerga o efeito da atuação e a T_in responde através da caixa (ver §8).

## 2. Revisão rápida de literatura (limiares) 🟡

Não foi encontrado limiar de estresse térmico publicado **específico para tiúba**. Referências úteis, lidas só pelo resumo ou trecho (conferir o texto completo antes de citar no relatório):

| Fonte | O que informa |
|---|---|
| Embrapa, X Jornada Científica — condições ambientais de colônias de tiúba ([PDF](https://www.alice.cnptia.embrapa.br/alice/bitstream/doc/1188581/1/CondicoesAmbientais-p25AnaisXJornadaCientifica.pdf)) | T interna média de 32,2–33,4 °C contra 32,3–34,2 °C fora; RH interna variou de 31,8 a 65,7 % (controle de umidade mais difícil) |
| Embrapa, IV Jornada Científica 2018 ([1](https://www.alice.cnptia.embrapa.br/alice/bitstream/doc/1120945/1/QuartaJornadaCientifica00016.pdf), [2](https://www.alice.cnptia.embrapa.br/alice/bitstream/doc/1121122/1/QuartaJornadaCientifica2018300054.pdf)) | Picos da T interna entre 11:20 e 12:40 (coerente com o pico de ~12h observado aqui) |
| *M. scutellaris*, termogênese da cria ([FAPESP](https://bv.fapesp.br/pt/publicacao/270628)) | Atividade metabólica da cria elevada entre 25 e 32,5 °C, sugerindo uma faixa de desenvolvimento mais baixa; regulação **heterotérmica**, não homeostática |
| *M. subnitida*, Apidologie 2020 ([DOI](https://doi.org/10.1007/s13592-020-00811-z)) | Tolerância ao calor das campeiras **cai com o tempo de exposição** — a duração acima do limiar importa, não só o pico |
| Meliponíneos australianos ([PubMed](https://pubmed.ncbi.nlm.nih.gov/37677867/)) | CTmax de 43–44,5 °C; *T. carbonaria*: 95 % de mortalidade após 1 h a 42 °C |

**Leitura para o projeto:** a colônia observada passa de 37 °C todos os dias entre ~11h e ~17h, acima da faixa típica relatada para tiúba (32–33 °C) e da faixa de cria de *Melipona* (até ~32,5 °C), mas abaixo da CTmax de adultos (~43 °C). Limiares adotados como ponto de partida, em `config.LABEL`: **t_on = 36 °C, t_off = 35 °C** (histerese de 1 °C), mínimo de 20 min ligada e 20 min desligada, alarme em 40 °C. Fica `🟡` até haver validação com um meliponicultor ou com o texto completo das fontes.

## 3. Dados e controle de qualidade

`rec.bin` = registros estendidos de 64 B (`ExtendedRecord`, CRC16 CCITT-FALSE), 1 a cada 10 min. Todos os 770 registros passaram no CRC.

| Problema | Registros | Tratamento |
|---|---|---|
| Modo TEST_FAST (ciclo de 30 s, bancada antes da instalação, T_in ≈ 24 °C) | 80 (seq 1–80) | Excluído ✅ |
| **SHT30 externo com falha**: RH_ext = 0,00 % e T_ext implausível (13–27 °C com T_in a 37 °C) | 25 (24/11 09:00; 27/11 06:50–13:30) | Excluído ✅ — **o firmware não marcou `kShtOutFail`** (o sensor respondeu com CRC válido) |
| Lacunas e *cold boots* | 22/11 00:00→11:50; 24/11 07:40→10:10; 27/11 manhã | Quebram o segmento ✅ |
| Vibração com estouro de FIFO ou pico saturado (madrugada de 24/11) | 10 entre os utilizáveis | Mascarado ✅ |
| `vbat` sempre 0xFFFF | 770 | Sem dado de bateria 🔴 |

Resultado: **665 registros utilizáveis em 2 segmentos contínuos** (22/11 11:50 → 24/11 07:40 e 24/11 10:10 → 27/11 04:50).

**Achados de firmware** (para o time de firmware, não corrigidos aqui):
1. **Falha do SHT30 externo sem flag.** RH = 0 com T plausível passa pela checagem. Sugestão: tratar RH ≤ 0,5 % (ou T_ext < T_in − 10 °C de dia) como `kShtOutFail`.
2. **As 3 leituras do SHT30 não são independentes.** Em 99,7 % dos ciclos, a 1ª leitura repete o valor do ciclo anterior e a 2ª é idêntica à 3ª. A "mediana de 3" não filtra ruído, e **o ruído do sensor não é estimável com estes dados** 🔴. Investigar o modo de medição e a temporização em `src/sensor/Sht30Pair.cpp`.

## 4. Comportamento observado

Figuras em `../analysis/ml/out/figs/` (`01_serie_qc`, `02_perfil_horario`, `03_inercia`, `04_vibracao`, `05_rotulos`).

- **T_in**: ~30–31 °C de madrugada; sobe das 9h às 12h; **pico de 38,0 ± 0,4 °C perto do meio-dia e patamar de 37–37,5 °C até ~16h** em todos os dias completos.
- **Noite**: T_in fica ~2,3 °C acima da T_ext (isolamento da caixa somado ao calor da colônia). **De dia**: T_in fica abaixo da T_ext.
- **T_ext**: sobe até 43–47 °C entre 10h e 11h e cai para 39–40 °C ao meio-dia. Esse é o padrão de **sol direto no sensor externo**, seguido de sombra (a equipe confirmou em 30/11 que **a caixa entra na sombra perto do meio-dia**; por isso o pico da T_in fica entre 11:30 e 12:00, e depois ela cai um pouco e estabiliza): ele mede "aquele ponto", não a temperatura do ar. O modelo aprende essa instalação; mudar o sensor de lugar exige re-treino.
- **Inércia térmica**: T_in segue melhor uma versão suavizada da T_ext do que a instantânea (EMAs de 30–240 min; `03_inercia.png`).
- **Vibração**: RMS de 24–26 mg com deriva diária que acompanha a temperatura; energia por banda plana ao longo do dia. **Nenhum sinal de atividade da colônia visível nos resumos** — coerente com a pendência P6 (SNR do ADXL345). A vibração não entra nos modelos v0. A análise do `raw.bin` (espectros) fica pendente 🔴.

## 5. Rótulos (supervisão fraca)

Não houve atuação na coleta, então **não existe rótulo verdadeiro**. O rótulo é o que a regra de histerese teria feito sobre a T_in medida, dentro da janela diurna 07–18h (D34):

| t_on (t_off = t_on − 1) | Ligada por dia completo | Início mediano |
|---|---|---|
| 35 °C | 442 min | 10:40 |
| **36 °C (padrão)** | **422 min (~7 h)** | **11:00** |
| 37 °C | 395 min | 11:30 |

Resultados que importam:
- **Todos os episódios terminam às 17:50, cortados pela janela diurna**, não pela temperatura: às 18h a T_in ainda está em ~35,5 °C. A janela de D34 precisa ser revista para o caso de calor (🟡: estender até ~19h, ou desligar pela temperatura).
- A duração de ~7 h/dia é o cenário **sem resfriamento**. Com a nebulização ativa, a T_in deve cair antes e os ciclos ficarão mais curtos. **A dose real só pode ser calibrada com o ensaio da bomba** 🔴 (Fase 2).
- "Por quanto tempo" sai do próprio autômato: liga em t_on (ou pela previsão), desliga em t_off, respeitando os tempos mínimos.

## 6. Modelos e validação

Validação **deixando um dia de fora**: treina com os outros dias e testa no dia que ficou de fora. As EMAs precisam de 60 min para convergir; amostras nesse aquecimento ficam fora do treino e da avaliação. MAE e P95 do erro absoluto, em °C.

### 6.1 Previsão de T_in em +30 min (objetivo A)

Entradas: T_in, tendências de T_in em 10 e 30 min, RH_in, T_ext, tendência de T_ext em 30 min, EMAs de T_ext (60 e 240 min) e hora em seno/cosseno.

| Modelo | MAE | P95 | Máx. | MAE diurno |
|---|---|---|---|---|
| persistência (baseline) | 0,300 | 0,94 | 2,01 | 0,403 |
| tendência 30 min (baseline) | 0,193 | 0,57 | 1,34 | 0,280 |
| linear (Ridge) | 0,128 | 0,34 | 1,14 | 0,170 |
| árvore (prof. 5) | 0,159 | 0,46 | 1,13 | 0,224 |
| **MLP 10-16-8-1 (α = 1)** | **0,115** | **0,32** | 1,27 | **0,150** |

A MLP é ~10 % melhor que o linear no MAE e é o modelo exportado. O ganho sobre o linear é pequeno, e com mais dados a escolha é refeita automaticamente.

### 6.2 Sensor virtual: T_in só com o sensor externo (objetivo B)

Entradas: T_ext, RH_ext, EMAs de T_ext (30/60/120/240 min), EMA de RH_ext (60 min) e hora em seno/cosseno.

| Modelo | MAE | P95 | Máx. | MAE diurno |
|---|---|---|---|---|
| média por hora (baseline) | 0,423 | 0,98 | 1,77 | 0,323 |
| **linear (Ridge)** | **0,196** | **0,52** | 1,34 | 0,236 |
| árvore (prof. 5) | 0,229 | 0,59 | 1,34 | 0,209 |
| MLP 16-8 | 0,457 | 1,38 | 6,84 | 0,595 |

O linear é o modelo exportado. A MLP **sobreajusta**: com tão poucos dias ela extrapola mal nos inícios de segmento. O erro máximo do linear (1,34 °C) ocorre perto das lacunas.

### 6.3 Efeito na decisão da bomba (previsões fora da amostra)

| Condução da bomba | Minutos ligada (5 episódios) | Precisão / revocação vs. ideal | Antecipação |
|---|---|---|---|
| Regra reativa sobre T_in medida | 1990 | — | 0 |
| Ideal antecipada (com a T_in real em +30 min) | 2080 | 1 / 1 | — |
| **max(T_in, previsão MLP)** | **2080** | **1,00 / 1,00** | **30 min em toda subida com o modelo ativo** (média de 18 min; os dois zeros são o 22/11, em que os dados começam já quente, e o 24/11, logo após um reinício) |
| Sensor virtual linear (sem SHT30 interno) | 2000 | 0,995 / 1,00 vs. regra reativa | ~0 |

### 6.4 Embarque no ESP32-S3

`../lib/BeeCoolerML/src/beecooler_tinyml.h` é gerado por `run_all.py` e não deve ser editado à mão. É C99 puro, sem biblioteca, e contém:

- **Estado em RTC RAM** (`bcml_state_t`, < 100 B; D32): 4 EMAs, 1 EMA de RH, as últimas 4 leituras e o estado da bomba. As EMAs usam passo irregular, α = 1 − e^(−Δt/τ), então funcionam com os ciclos noturnos de 30 min (D35). O estado zera num *cold boot*.
- **Modelos**: previsão MLP com 321 parâmetros e sensor virtual linear com 10, em float32 e em INT8 (pesos INT8 com escala por camada).
  - Pesos: ~1,5 kB em float32 ou ~0,6 kB em INT8.
  - Diferença entre INT8 e float: até 0,003 °C.
- **Camada de decisão** `bcml_decide()`: histerese, tempos mínimos e janela diurna. Enquanto as EMAs aquecem (< 60 min após um reset), decide só pela T_in medida.
- **Paridade**: `parity_test.c` compara C e Python nos 665 registros: diferença máxima de 8·10⁻⁶ °C e nenhuma divergência na decisão da bomba (gcc no host) ✅. Ainda não foi rodado no S3 🔴.

O tamanho fica bem abaixo da faixa-alvo de 20–100 mil parâmetros (seção 34 de `energia_revisao_v6.md`). Com tão poucos dados, um modelo maior só sobreajustaria. O custo de inferência é desprezível diante dos 50 ms orçados.

### 6.5 Variante de firmware `sensor_ml`

`pio run -e sensor_ml` (ou `sensor_ml_fast` para bancada) compila o mesmo `src/sensor_prod/main.cpp` com `-DBEE_TINYML=1`. Sem essa flag, o `sensor_prod` não muda.

| Peça | O que faz |
|---|---|
| `lib/BeeCoolerML/` | `BeeCoolerML.h/.cpp` traduz o registro canônico para o modelo e trata os casos que o treino não cobre; `beecooler_tinyml.h` é o cabeçalho gerado |
| Estado | `RTC_DATA_ATTR BeeCoolerML::State gMl` (128 B), zerado no *cold boot* e numa lacuna > 60 min, como os segmentos do treino |
| Momento | Depois de medir T/RH e antes de gravar no *ring*, em todo ciclo. À noite só atualiza as EMAs; a previsão roda na janela 07–18h (D34) |
| Saída | Bit `kPumpRequest` (bit 14) nas flags do registro canônico, que chega à nuvem sem mudar o formato de 24 B, e uma linha `ml seq=… motivo=… bomba=… t_in=… prev30min=… virtual=… h=… us=…` no `events.log` e na serial |
| Atuador | `pumpCommand()` é só o ponto de ligação; o ESP32-C3 com a bomba (ESP-NOW) é da Fase 2 |

Casos de sensor, em `BeeCoolerML::step()`:

| Situação | Comportamento |
|---|---|
| Os dois SHT30 válidos, EMAs prontas | Previsão + histerese sobre max(T_in, T_in prevista) |
| < 60 min após um reset | Decide só pela T_in medida (`aquecendo`) |
| SHT30 externo inválido (RH ≤ 0,5 %, como em 27/11) | Sem modelo; decide pela T_in medida (`ext_invalido`) |
| SHT30 interno inválido | **A T_in passa a ser a do sensor virtual** (`int_virtual`) e a decisão segue com ela, sem previsão |
| Os dois inválidos, ou relógio inválido | Bomba desligada (`sem_sensor`, `sem_relogio`) |

Teste nativo: `pio test -e native -f test_tinyml`. Ele confere a lib contra os vetores do Python (`test/test_tinyml/vectors.h`, gerado) e os casos da tabela acima. Rodou no host com g++ e um substituto mínimo do Unity: 7/7 ✅. Ainda falta rodar pelo PlatformIO e compilar o `sensor_ml` para o S3 🔴.

## 7. Re-treino com mais dados

O pipeline foi feito para ser realimentado: novos dias em `coleta_dados/` → `run_all.py` → QC, validação, escolha do modelo e cabeçalho C refeitos. O que mais melhora os modelos, em ordem:
1. **Dias com outro tempo** (nublado, chuva, frente fria). Hoje todos os dias são quase iguais, e até a média por hora já acerta 0,42 °C.
2. **Ensaio da bomba** (ligar em horários conhecidos), para medir o efeito na T_in e calibrar a dose.
3. Mais colônias ou nós, para avaliar a generalização do sensor virtual entre caixas.

## 8. Limites e pendências

| ID | Item | Estado |
|---|---|---|
| ML-1 | Limiares t_on/t_off sem referência específica para tiúba | 🟡 validar com meliponicultor ou literatura completa |
| ML-2 | Rótulos sem atuação real; duração da dose não calibrada | 🔴 ensaio da bomba (Fase 2) |
| ML-3 | ~4,5 dias de tempo estável: métricas otimistas para outros climas | 🔴 mais coleta |
| ML-4 | Sensor virtual × nebulização: o modelo não viu T_ext e RH_ext sob nebulização. O SHT30 externo pode molhar ou condensar (a falha de 27/11 parece com isso) | 🔴 conferir no ensaio; definir a posição do sensor em relação ao bico |
| ML-5 | Janela diurna de D34 (07–18h) corta a atuação com T_in ainda ~35,5 °C | ✅ mantida 07–18h (equipe, 30/11): depois das 18h a T_in já cai |
| ML-6 | Vibração sem sinal da colônia nos resumos | 🔴 analisar `raw.bin` (P6) |
| ML-7 | Falha do SHT30 externo sem `kShtOutFail`; leituras do SHT30 não independentes | 🔴 firmware |
| ML-8 | A escolha da MLP usou uma varredura de hiperparâmetros na mesma validação: leve otimismo | 🟡 validação aninhada quando houver mais dias |
| ML-9 | Lib e cabeçalho validados só no host; `sensor_ml` ainda não compilado | 🔴 `pio run -e sensor_ml`, `pio test -e native -f test_tinyml`, depois rodar no S3 e medir o tempo de inferência (`us=` no log) |
| ML-10 | Bit 14 das flags (`kPumpRequest`) é novo no registro canônico | 🟡 registrar na Arquitetura; nuvem e dashboard hoje guardam as flags sem interpretar esse bit |

Sobre eliminar o sensor interno: **viável como estudo** (MAE de 0,2 °C e mesma decisão de bomba nestes dias), mas **não recomendado como decisão** antes de ML-3 e ML-4. Na atuação, o sensor externo enxerga a nebulização, o que reduz o risco do laço fechado. Em troca, ele fica exposto a água e sol, e é justamente a falha dele que tira o sistema do ar (27/11).

## 9. Atualização v1 (30/11/2026): dados novos, nebulizações e alerta

### 9.1 O que mudou no escopo

Por falta de tempo, **o acionamento automático do atuador (S3 → ESP32-C3) fica fora desta etapa**. O fluxo agora é:

```text
TinyML prevê T_in ≥ t_on em +60 min  →  alerta (bit 14 das flags)  →  sessão LoRa imediata
  →  central  →  API (DynamoDB)  →  painel mostra "Alerta de calor"  →  a equipe liga a bomba à mão
```

O objetivo imediato é verificar se a nebulização entrega resultado.

### 9.2 Dados

| Fonte | Registros | Observação |
|---|---|---|
| microSD (`coleta1e2`) | 770 | 21/11 23:20 → 27/11 13:30 |
| DynamoDB (`results-2.csv`, nó 1 = N01) | 257 a mais | 24/11 08:30–08:40 (faltavam no SD) e **28/11 16:50 → 30/11 11:00** |
| **Utilizáveis após QC** | **919 em 3 segmentos** | 22/11 11:50 → 30/11 11:00 |

- Os 730 registros presentes nas duas fontes são idênticos. O pipeline lê o campo `raw` (registro canônico em base64) e, onde há duplicata, fica com o microSD.
- **Problema na nuvem:** o nó 1 tem registros de bancada de 05/10 (e dois com data em 2099) nos `seq` 1–40. Como a ingestão é idempotente por `(node_id, seq)`, os 40 primeiros registros de campo (TEST_FAST) foram descartados como duplicata. Não afeta o ML, mas qualquer reinício de `seq` perde dados 🔴. Sugestão: zerar a tabela do nó antes de cada campanha, ou incluir uma época de campanha na chave.
- 27/11 de manhã: falha do SHT30 externo (RH = 0), já excluída pelo QC. Lacuna de ~27 h entre 27/11 13:30 e 28/11 16:50.
- 28/11 16:50: dois registros com o mesmo `ts` (*cold boot* seguido do ciclo normal); fica o último.
- **Temporal (28/11 ~20:20):** a T_ext cai 5,3 °C e a RH_ext sobe 30 pontos em 10 min; a T_in só desce ~0,5 °C por 10 min. Fica no treino, porque é dinâmica natural.
- **29/11 foi mais fresco:** T_ext máx. 39,9 °C (contra 43–47 °C antes) e T_in máx. 36,0 °C (contra ~38 °C). 🔴 Confirmar se o sensor externo foi reinstalado em outro lugar depois da falha de 27/11. Se foi, o sensor virtual precisa ser re-treinado só com os dados novos.

### 9.3 Nebulizações manuais (efeito na T_in) 🟡

O pipeline exclui do treino as nebulizações e os 60 min seguintes. O efeito é medido contra duas referências:
- a **previsão feita no início da nebulização** pelo modelo sem nebulização (validação deixando o dia de fora);
- a **variação da T_in no mesmo horário dos dias sem nebulização** (dias análogos).

Figura `../analysis/ml/out/figs/08_nebulizacoes.png` (com a faixa dos dias sem nebulização); tabela `../analysis/ml/out/nebulizacoes_efeito.csv`.

**Contra a previsão e os dias análogos:**

| Nebulização | T_in no início | Medida − prevista, +30 min | Medida − prevista, +60 min | ΔT_in em 60 min: medida × dias análogos |
|---|---|---|---|---|
| 28/11 18:00–18:30 (30 min, T_in caindo) | 35,6 °C | −0,18 °C (1,1 σ) | −0,54 °C (2,1 σ) | −1,05 × −0,73 ± 0,17 °C |
| 29/11 10:50–11:10 (20 min, subindo 0,52 °C/10 min) | 34,8 °C | −0,36 °C (2,2 σ) | **−1,90 °C** (7,5 σ) | +0,85 × +1,96 ± 0,13 °C |
| 30/11 10:30–10:40 (10 min, subindo) | 33,4 °C | −0,19 °C (1,2 σ) | (dados acabam às 11:00) | 30 min: +0,84 × +1,44 ± 0,09 °C |

σ = RMSE da previsão fora da amostra no mesmo horizonte.

**Freio e estabilidade.** Este é o efeito que a equipe percebeu em campo: a nebulização **segura a subida e deixa a T_in estável**, mais do que abaixa a temperatura. A inclinação é o ajuste linear da T_in, em °C por 10 min. Os dias análogos são os mesmos horários nos dias sem nebulização, só com janelas completas (mínimo–máximo entre eles).

| | 29/11 (20 min, às 10:50) | Dias análogos (n = 4) |
|---|---|---|
| Inclinação nos 30 min **antes** | **+0,52** | +0,48 a +0,57 |
| Inclinação na hora **depois** (11:10–12:10) | **+0,02** | +0,16 a +0,25 |
| Faixa da T_in na hora depois | **0,29 °C** | 0,97 a 1,43 °C |
| Desvio da T_in nas 2 h depois | **0,19 °C** | 0,32 a 0,45 °C |
| T_in média nas 2 h depois | **35,7 °C** | 37,4 a 37,9 °C |

- Em 29/11 a T_in subia **no mesmo ritmo dos outros dias** até o início da nebulização (o dia começou ~1 °C mais fresco, mas a inclinação era a mesma). Logo depois ela **parou de subir** e ficou numa faixa de 0,3 °C por uma hora, cerca de 1,9 °C abaixo do nível dos outros dias. Os outros dias também estabilizam depois do meio-dia, mas em 37–38 °C e só depois de subir mais ~1 °C (figura 08: curva pontilhada).
- 30/11 (10 min, às 10:30): na janela de 20 min que existe depois do fim, a inclinação caiu para +0,22, contra +0,42 a +0,49 nos dias análogos no mesmo intervalo. Mas antes ela já era menor (+0,35 contra +0,46 a +0,64), e os dados acabam às 11:00: sinal fraco.
- 28/11 (18:00, T_in já caindo): nenhuma diferença em relação aos dias análogos. Era esperado, porque à tarde a T_in já desce sozinha.

**Leitura:**
- O melhor indicador do efeito é a **inclinação da T_in e a faixa em que ela fica**, não a queda de temperatura. Em 29/11, com 20 min de nebulização no meio da subida, a T_in estabilizou ~1 h antes e ~1,9 °C abaixo do que nos dias sem nebulização.
- O 29/11 foi mais fresco que os anteriores, mas **a T_ext mais baixa não é só tempo**. A nebulização é externa e encharca o microclima ao redor da caixa, então também segura a T_ext. Pela tendência diária, o pico externo ficaria perto de 41 °C, não de 43 °C (observação da equipe). Como a nebulização age justamente pela T_ext, os dados não permitem separar quanto da T_ext mais baixa foi tempo e quanto foi nebulização. O fato de a T_in subir no mesmo ritmo dos outros dias até as 10:50 favorece a nebulização.
- O sensor externo registra a nebulização: T_ext −1,4 °C e RH_ext +0,7 a +4,2 pontos durante as nebulizações de 28 e 29/11.

**Conclusão:** há um efeito **consistente com o observado em campo** — freio na subida e estabilidade da T_in —, claro em 29/11 e fraco em 30/11. Com um único evento longo no horário de subida, ainda é indicativo (🟡).

**Protocolo sugerido para os próximos dias:**
- Nebulizar quando o alerta disparar, por um tempo fixo (20 min deu resultado em 29/11), e anotar início e fim.
- Alternar dias com e sem nebulização em condições de tempo parecidas.
- Se possível, manter uma segunda caixa sem nebulização como controle.
- O pipeline já calcula as métricas de freio e estabilidade para cada nebulização nova anotada em `config.EVENTS`.

### 9.4 Modelos com os dados novos

| Previsão de T_in (MLP) | Deixando um dia de fora: MAE / P95 | Temporal, treino ≤ 27/11 e teste 28–30/11: MAE / P95 | Persistência no teste temporal |
|---|---|---|---|
| +30 min | 0,115 / 0,30 °C | 0,121 / 0,30 °C | 0,226 °C |
| **+60 min (exportado)** | **0,171 / 0,48 °C** | **0,195 / 0,60 °C** | 0,454 °C |
| +90 min | 0,227 / 0,59 °C | 0,282 / 0,92 °C | 0,701 °C |

- O modelo generaliza para os dias novos sem perder muito: +60 min fica em 0,20 °C, contra 0,45 °C da persistência.
- **Escolha de +60 min:** como a bomba é ligada à mão, o alerta precisa chegar com antecedência. Com +60 min, o alerta sai **60 min antes** da regra nas subidas completas (25 e 26/11).
  - Alertas sem episódio correspondente na regra: 29/11 (a T_in chegou a 35,98 °C, a um centésimo do limiar, e a equipe nebulizou), 23/11 às 09:40 (dura 20 min, falso) e 30/11 às 10:20 (não pode ser julgado, porque os dados acabam às 11:00).
  - O de +30 min dispara 30 min antes e com menos alertas extras.
  - `config.HORIZON_MIN` troca entre os dois.
- **Os alertas coincidem com a decisão da equipe:** o +30 min dispara em 29/11 às 10:50, exatamente quando a nebulização foi feita; o +60 min dispara em 29/11 às 10:10 (40 min antes) e em 30/11 às 10:20 (10 min antes da nebulização manual).
- **Sensor virtual (linear):** MAE de 0,24 °C deixando um dia de fora, mas **0,37 °C no teste temporal**, com erro maior nos dias novos (28/11: 0,71; 30/11: 0,46). É coerente com uma possível mudança de posição do sensor externo (§9.2).
- **Janela do TinyML mantida em 07–18h** (D34). A janela 07–19h foi testada, mas depois das 18h a T_in já está caindo, e a nebulização de 28/11 às 18:00 foi só teste.

### 9.5 Firmware e painel

- **`sensor_ml`**: quando o alerta **liga ou desliga**, o nó abre uma **sessão LoRa imediata**, fora da sessão horária. O registro do ciclo, já com o bit 14, vai junto com o *backlog* pendente.
  - A linha `ml` do `events.log` marca `(LIGOU)` / `(DESLIGOU)`.
  - Sem mudança de alerta, a sessão continua sendo horária.
- **Painel** (`dashboard/js/app.js`): card "Alerta de calor: nebulizar" acima das abas, enquanto a leitura mais recente tiver o bit 14, com o motivo deduzido do registro do disparo (T_in medida ≥ t_on ou previsão de +60 min), o início, o tempo em alerta e a ação de campo. Sem alerta, o card mostra o último alerta (`dashboard/BeeCooler_Dashboard.md`, seção v9).
  - 🔴 Não foi testado no navegador e precisa ser republicado no S3.
- **Teste nativo** (`test_tinyml`, 7/7 no host): agora também confere quando o alerta muda. 🔴 `sensor_ml` ainda não foi compilado para o S3 (ML-9).

### 9.6 Pendências novas

| ID | Item | Estado |
|---|---|---|
| ML-11 | `seq` repetido entre bancada e campo apaga registros na nuvem | 🔴 nuvem |
| ML-12 | Posição do sensor externo depois de 27/11 | 🔴 confirmar com a equipe; re-treinar o sensor virtual se mudou |
| ML-13 | Efeito da nebulização (freio e estabilidade) claro só em 29/11; os outros eventos são curtos ou estão fora da subida | 🔴 protocolo da §9.3 |
| ML-14 | Alerta no painel testado só com `?mock&alerta` (bit 14 simulado) | 🟡 republicar no S3 e conferir com um alerta real |
| ML-15 | Queda da T_in em 30/11 11:50–12:00 sem nebulização anotada | ✅ sombra: a caixa entra na sombra perto do meio-dia (equipe, 30/11) |

### 9.7 Simulação "sem nebulização" até 14h (contrafactual)

Dados até 30/11 12:00 (`coleta_dados/results-3.csv`, que substitui o `results-2.csv`). Código em `../analysis/ml/beeml/counterfactual.py`; figura `../analysis/ml/out/figs/09_contrafactual.png`; tabela `../analysis/ml/out/contrafactual_sem_nebulizacao.csv`.

**Como foi feita:**
- **Corte:** o último registro antes de cada nebulização (29/11 às 10:40; 30/11 às 10:20). A simulação usa só o que foi medido até o corte.
- **Modelo:** uma MLP multi-saída (média de 5 sementes) e uma regressão linear multi-saída preveem de uma vez a T_in de +10 a +200 min.
  - O modelo de +60 min não pode ser encadeado passo a passo: ele exigiria a T_ext futura, que a própria nebulização altera.
  - Modelos separados por horizonte davam trajetórias com saltos de até 1,4 °C entre passos vizinhos; por isso, um modelo só para todos os horizontes.
- **Treino:** todos os dias exceto o simulado, só com amostras cuja janela inteira fica longe de nebulização.
- **Incerteza:** percentis 5–95 % do erro fora da amostra (deixando um dia de fora), com previsões partindo do mesmo horário (±40 min) em dias sem nebulização.
- **Terceira referência:** os dias sem nebulização nos mesmos horários, ancorados na T_in do corte.

**Qual referência pesa mais:** nos primeiros 10–20 min, quando a nebulização ainda não agiu, o **linear acompanha a medida** (viés de −0,03 e −0,02 °C). A **MLP superestima** (+0,13 °C nos dois dias): ela foi treinada em dias mais quentes e extrapola mal para 29 e 30/11. O linear é a referência principal; MLP e dias análogos delimitam o intervalo.

**29/11 (nebulização de 20 min às 10:50; corte às 10:40, T_in = 34,31 °C):**

| Hora | Medida (com nebulização) | Linear (faixa 5–95 %) | MLP | Dias análogos | Medida − referências |
|---|---|---|---|---|---|
| 11:00 | 35,20 | 35,18 (35,08–35,61) | 35,47 | 35,19 | ~0: ainda sem efeito |
| 11:30 | 35,59 | 36,39 (36,17–37,60) | 36,97 | 36,26 | −0,7 a −1,4 |
| 12:00 | 35,54 | 37,27 (36,58–39,13) | 38,05 | 36,81 | **−1,3 a −2,5** |
| 12:30 | 35,91 | 37,80 (36,58–39,87) | 38,47 | 36,48 | −0,6 a −2,6 |
| 13:00 | 35,87 | 38,06 (36,61–39,60) | 38,26 | 36,06 | −0,2 a −2,4 |
| 14:00 | 35,80 | 38,06 (36,57–38,91) | 37,38 | 35,69 | +0,1 a −2,3 |
| Inclinação na hora depois do fim (°C/10 min) | **+0,02** | +0,31 | +0,37 | +0,21 | |
| Máxima até 14h | **35,98** | 38,13 | 38,47 | 36,84 | **−0,9 a −2,5** |

- A medida sai **abaixo da faixa 5–95 % do linear** a partir de 11:30, e assim fica até 14h.
- As três referências preveem que a T_in continuaria subindo depois da nebulização (+0,2 a +0,4 °C a cada 10 min) até um pico de 36,8–38,5 °C entre 12:00 e 12:40. A medida **parou de subir** e ficou entre 35,5 e 36,0 °C.
- Depois das 13h as referências divergem. Os dias análogos descem à tarde e encostam na medida às 14h; os modelos ficam em 37,4–38,1 °C. Ou seja, o efeito certo é **cortar o pico do meio-dia**. Abaixo do nível da tarde, a diferença é incerta.

**30/11 (nebulização de 10 min às 10:30; corte às 10:20, T_in = 33,06 °C; dados até 12:00):**

| Hora | Medida | Linear (faixa 5–95 %) | MLP | Dias análogos |
|---|---|---|---|---|
| 11:00 | 34,22 | 34,50 (34,32–35,46) | 35,19 | 34,99 |
| 11:30 | 35,29 | 35,53 (35,18–37,34) | 36,65 | 36,06 |
| 12:00 | 35,65 | 36,32 (35,28–38,58) | 37,77 | 36,61 |
| Inclinação na hora depois do fim | **+0,30** | +0,35 | +0,50 | +0,37 |

- Com só 10 min de nebulização, a T_in **continuou subindo**, um pouco mais devagar que todas as referências. Às 12:00 ficou 0,7 °C abaixo do linear, mas **dentro da faixa**: efeito pequeno e não distinguível da incerteza.
- A queda de 35,96 para 35,65 °C entre 11:50 e 12:00 (com a T_ext caindo de 41,1 para 39,4 °C) é a **sombra do meio-dia**, não outra nebulização (equipe, 30/11).

**Conclusão (🟡, dois eventos):**
1. O efeito da nebulização é **frear a subida e segurar a T_in num patamar**, não derrubar a temperatura. Em nenhum dos dois casos a T_in medida caiu durante ou logo depois da nebulização; a subida é que parou (29/11) ou desacelerou (30/11).
2. Em 29/11, 20 min de nebulização no meio da subida evitaram um pico de ~37–38,5 °C. A T_in ficou ~2 °C abaixo do previsto por 1–2 h, abaixo da faixa de incerteza do modelo.
3. A **duração importa**: 20 min deram um efeito claro; 10 min, um efeito pequeno e dentro da incerteza.
4. **Sombra do meio-dia:** perto das 12h a caixa entra na sombra, e a T_in para de subir sozinha. A nebulização só precisa segurar a subida entre o começo da subida rápida (~10h, +0,5 °C a cada 10 min) e a sombra. Em 29/11, 20 min às 10:50 bastaram para que a T_in chegasse à sombra ~2 °C abaixo do pico habitual. O alerta de +60 min dispara justamente nessa janela.
5. Para o protocolo: nebulizar **20 min quando o alerta ligar** e anotar os horários. Não é preciso nebulizar depois que a caixa entra na sombra.
