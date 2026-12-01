# BeeCooler — Dashboard (especificação, v9)

Especificação do painel da equipe. As seções de atualização (v9, v8, v7) vêm primeiro e **prevalecem** sobre o texto original (seções 1 a 14, escritas para os dados de bancada ESP-NOW e LoRa de set. e out./2026).

- **Implementação:** `index.html` + `js/` nesta pasta (painel estático que lê a API em nuvem; ver `README.md`).
- **Protótipo visual:** `beecooler_painel_v7.html` (HTML único com os dados de bancada embutidos, mantido fora do repositório, em `painel/` na pasta da equipe). A implementação segue o visual dele, com as mudanças da v9.
- **Repositório:** https://github.com/G4brielLB/BeeCooler

## Atualização v9: alerta do TinyML e filtros mais simples (prevalece sobre o restante do documento)

Pedido da equipe em 01/12/2026, junto com o firmware `sensor_ml` (branches `feat/tinyml` e `feat/s3-firmware`).

| Mudança | Detalhe |
|---|---|
| **Sem "Origem dos dados"** | Sai o seletor LoRa / ESP-NOW. O painel mostra uma só origem: as leituras da API (LoRa → central → AWS). O modo `?mock` usa o teste LoRa de 05/10/2026 deslocado para agora. |
| **Horário com duas opções** | A linha "Horário" fica com **Dia todo** e **Horário personalizado**. Saem Madrugada, Manhã, Tarde, Noite e Outro. "Horário personalizado" abre "Das" e "Às"; o filtro vale sobre qualquer período e aceita intervalo que atravessa a meia-noite. "Dia todo" e "Limpar filtros" removem o filtro. |
| **Card de alerta do TinyML** | Logo abaixo da marca BeeCooler e antes das abas Telemetria / Sistema, sempre visível. Detalhes abaixo. |
| **Períodos relativos a agora** | Último dia, semana e mês contam a partir do horário atual (dados ao vivo), não do último dado. "Personalizado" mostra as datas e os botões "Dias com dados" (os 14 últimos). |
| **Sem faixa ideal** | Confirmado o item 1 da v7: nenhuma faixa ideal, etiqueta ou valor de referência nos cards e gráficos. |

### Card de alerta do TinyML

Regra do firmware `sensor_ml` a partir do commit `b68d924` (branch `feat/s3-firmware`, `docs/tinyml_guia_uso.md`), que substitui a antiga "liga em 36 °C, desliga em 35 °C":

- A cada ciclo de 10 min, entre 07h e 18h, o nó prevê a T interna de daqui a 60 min.
- O **bit 14 das flags** marca cada registro em que a previsão ficou ≥ limite de conforto (**34 °C**, 🟡 experimental) e acima da T interna atual (aquecimento).
- O **alerta** sai quando isso acontece em **2 registros seguidos**: um por subida, repetido a cada 2 h se a condição continuar. Ele vai num frame `EVENT` (16 B) numa sessão LoRa imediata; a central o leva em `sessions[].events` do `POST /v1/telemetry`, a Lambda grava `NODE#<id>/ALERT#<ts>` e o `GET /v1/nodes/{id}/status` devolve o mais recente em `last_alert` (`ts`, `target_ts`, `horizon_min`, `t_in`, `t_pred`, `comfort_max`, `streak`, `ml_reason`).
- A "T interna elevada" (T medida acima do limite) **não** vem do nó: o painel calcula.

| Estado | Quando | Conteúdo |
|---|---|---|
| **Alerta de calor** (fundo vermelho) | O `last_alert` é do trecho atual com bit 14 (ou mais novo que as leituras), ou a leitura mais recente fecha 2 registros seguidos com o bit 14 | **Motivo**: com `last_alert`, "às hh:mm o modelo previu X °C para hh:mm, acima do limite de conforto de Y °C, com a T interna em Z °C e subindo"; só com o bit 14 (Lambda antiga), "a previsão de +60 min passou do limite em N registros seguidos; o valor previsto não chegou à nuvem". Itens: alerta às, temperatura prevista e "para" (ou "calor previsto para" = alerta + 60 min), registros seguidos, T interna e externa agora. Ação: "ligar a nebulização por 15 a 20 min e anotar início e fim". |
| **Temperatura interna elevada** (fundo âmbar) | Sem alerta e T interna medida mais recente ≥ limite | T medida e limite, "acima do limite desde", T interna e externa agora. Se a previsão também estiver acima do limite, acrescenta a frase do estado abaixo. |
| **Previsão acima do limite** (fundo âmbar) | Sem alerta e só a leitura mais recente tem o bit 14 (falta confirmar) | "A previsão passou de 34 °C às hh:mm; o alerta sai se o próximo registro confirmar." |
| **Sem alerta de calor** (borda verde) | Nenhum dos anteriores | O que o modelo faz (ou "fora da janela do modelo, volta às 07h"), T interna agora, limite de conforto, alertas hoje e último alerta. Os alertas são contados pelos trechos com bit 14 (mesma regra de 2 seguidos e repetição de 2 h) e pelo `last_alert`. |
| Neutro | Sem leituras | "Carregando…" ou "Sem leituras para avaliar o alerta". |

- Visual enxuto (revisão de 01/12): sem etiqueta "TinyML", título só "Alerta de calor", sem o item de horizonte da previsão e sem notas de rodapé.
- Se o nó estiver silencioso (regra abaixo), o card avisa que o estado pode estar desatualizado (única nota de rodapé do card).
- O limite vem do `comfort_max` do `last_alert`; sem ele, de `js/config.js` (`ML.COMFORT_MAX`). Os parâmetros (34 °C, 2 registros, 120 min, 60 min, 07–18h, 15 a 20 min) acompanham as flags `BEE_ALERT_*` do env `sensor_ml` no `platformio.ini`.
- Com o `sensor_prod`, que não liga o bit 14 nem envia EVENT, o card só sai de "Sem alerta" pela T interna elevada.
- A lista de alertas do sistema (abaixo dos filtros) não mostra o TinyML; ela continua com API fora do ar, central sem contato, nó silencioso e modo de energia.

### Agenda noturna e nó silencioso

O `sensor_ml` usa a agenda noturna (`BEE_NIGHT_SCHEDULE`): das 18h às 6h, ciclo de 30 min e sessão LoRa só às 18h, 0h e 6h. O aviso de nó silencioso (RF-11) passa a esperar a próxima sessão prevista: de dia, último contato + 60 min; à noite, a próxima entre 18h, 0h e 6h; mais 10 min de folga nos dois casos (`NODE_SILENT_MIN` − 60). A aba Sistema mostra "silencioso se não houver contato até dd/MM hh:mm". `NIGHT: null` volta à regra de hora em hora o dia todo. A linha do gráfico só quebra após 45 min sem dados (`GAP_S`), para não picotar os registros noturnos de 30 em 30 min.

Checklist adicional (v9):

- [x] Não há seletor de origem dos dados.
- [x] "Horário" tem só Dia todo e Horário personalizado; o personalizado mostra Das/Às e o resumo "das ... às ...".
- [x] O card do TinyML fica entre a marca e as abas, nas duas abas.
- [x] `?mock&alerta`: card vermelho com a previsão do `last_alert`, a hora prevista e os registros seguidos.
- [x] `?mock&alerta=bit`: card vermelho só pelo bit 14 (sem `last_alert`).
- [x] `?mock&alerta=obs`: card âmbar "Previsão acima do limite".
- [x] `?mock&calor`: card âmbar "Temperatura interna elevada".
- [x] `?mock&alerta=fim`: card verde com o último alerta e "Alertas hoje: 1".
- [x] Nó silencioso à noite só depois da próxima sessão fixa (18h, 0h, 6h) + 10 min.
- [x] Sem rolagem horizontal em 375 px.
- [ ] Ver um alerta real no painel publicado, com o `sensor_ml` em campo.

---

## Atualização v8: melhorias de usabilidade (prevalece sobre o restante do documento)

Substitui o que a seção v7 diz sobre a ordem da Telemetria (seções empilhadas) e sobre o filtro de horário (caixa de seleção).

| Mudança | Detalhe |
|---|---|
| **Horário em botões** | Em vez de caixa "Filtrar por horário" e atalhos, uma linha de botões: **Dia todo**, **Madrugada** (00:00 a 06:00), **Manhã** (06:00 a 12:00), **Tarde** (12:00 a 18:00), **Noite** (18:00 a 23:59) e **Outro**. "Outro" abre os campos "Das" e "Às" (digitar uma hora marca "Outro" automaticamente). Escolher "Dia todo" remove o filtro. |
| **Abas dentro da Telemetria** | Abaixo dos cards, quatro abas: **Comparação** (padrão), **Interno**, **Externo** e **Vibração**. Mostra só um grupo de gráficos por vez, o que reduz a rolagem. A Comparação continua sendo a primeira. Trocar de origem de dados volta para "Comparação". |
| **Média nos cards** | Os cards Interno e Externo mostram o último valor e, abaixo, a **média do período** de cada medida. |
| **Rótulo da origem** | O seletor LoRa / ESP-NOW ganhou o rótulo "Origem dos dados". |
| **Filtros** | O painel agora tem: datas (só em Personalizado), linha "Horário" e o resumo "Mostrando de ... até ..." com **Limpar filtros**. |

Checklist adicional:

- [ ] Clicar em "Tarde" filtra de 12:00 a 18:00 e o resumo mostra "das 12:00 às 18:00".
- [ ] "Outro" mostra Das/Às; "Dia todo" remove o filtro.
- [ ] As quatro abas da Telemetria alternam os gráficos sem perder período, horário e origem.
- [ ] Os cards mostram a média do período.

---

## Atualização v7: ajustes pedidos pela equipe (prevalece sobre o restante do documento)

Esta seção **substitui** qualquer trecho abaixo que a contradiga (faixa ideal, gráficos de dois eixos, período personalizado por mês, "Dia específico" e legenda clicável).

### Mudanças

| # | Pedido | O que mudou |
|---|---|---|
| 1 | Tirar a faixa ideal | Nenhuma faixa verde, etiqueta "Na faixa ideal"/"Abaixo do ideal" ou rótulo de faixa. As escalas dos gráficos se ajustam só aos dados |
| 2 | Simplificar a UI | Menos texto explicativo; legenda e estatísticas condensadas; textos de ajuda curtos |
| 3 | Filtros mais intuitivos | Barra "Período" com 4 botões e um painel de filtros único (seção "Filtros") |
| 4 | Horário ou período específico no último dia, semana ou mês | Filtro de horário que vale **sobre qualquer período** (ver "Filtros") |
| 5 | Comparação Interno x Externo vem primeiro | Ordem da Telemetria: Interno x Externo, Interno, Externo, Vibração |
| 6 | Fontes dos gráficos muito pequenas | Gráfico desenhado na largura real do cartão (a fonte do eixo fica em 14 px, não encolhe no celular); valores de 16 a 30 px |
| 7 | Valores ao arrastar pela série temporal | Destaque forte (ver "Interação") |
| 8 | Texto começando com minúscula | Todo texto começa com letra maiúscula, inclusive rótulos de eixo, tabelas e textos gerados |
| 9 | "No mesmo card" não é título | Título da seção: **Interno x Externo** |
| 10 | Sem gráfico de dois eixos | Interno e Externo têm **gráficos separados**: Temperatura interna, Umidade interna, Temperatura externa, Umidade externa |

### Ordem da página Telemetria

1. **Interno x Externo:** cards Interno, Externo e Diferença; gráfico "Temperatura" (interna e externa juntas) e gráfico "Umidade" (interna e externa juntas), cada um com um só eixo.
2. **Interno:** "Temperatura interna" e "Umidade interna", gráficos separados.
3. **Externo:** "Temperatura externa" e "Umidade externa", gráficos separados.
4. **Vibração** (ESP-NOW: aceleração média e pico, e intensidade; LoRa: RMS e pico, e as 4 faixas de frequência).

### Filtros

- **Período:** `Último dia`, `Última semana`, `Último mês` (contados a partir do último dado recebido) e `Personalizado` (data inicial e final; "Dias com dados" preenche a data com um toque).
- **Filtrar por horário:** caixa que ativa os campos "Das" e "Às", com atalhos **Madrugada** (00:00 a 06:00), **Manhã** (06:00 a 12:00), **Tarde** (12:00 a 18:00) e **Noite** (18:00 a 23:59). O filtro vale **sobre o período escolhido**: por exemplo, "Último mês" + "Tarde" mostra só as tardes do último mês; "Último dia" + "Das 19:50 às 20:10" mostra só esse trecho. Intervalo que atravessa a meia-noite (22:00 às 04:00) é aceito.
- **Resumo e limpeza:** uma linha informa o que está sendo mostrado ("Mostrando de ... até ..., das ... às ...") e o botão **Limpar filtros** volta para "Último dia" sem filtro de horário.
- Removidos: "Dia específico" (agora é Personalizado com a mesma data nos dois campos), seleção por mês e a opção "Horas do último dia registrado" (o filtro de horário em "Último dia" faz o mesmo).
- Os filtros valem para as duas páginas e para as duas origens de dados. Trocar de origem volta ao "Último dia" sem filtro de horário.

### Gráficos

- **Um eixo só por gráfico.** Gráficos com duas medidas da mesma grandeza (interna e externa) compartilham o eixo; medidas de grandezas diferentes ficam em gráficos separados.
- **Cores por local:** interno laranja `#c2410c`, externo azul `#2563eb`. Linha contínua de 3 px.
- **Valores no próprio gráfico:** gráfico de uma série mostra o último valor e marca o **Máx** e o **Mín** (ponto vazado com o valor); gráfico de duas séries mostra pontos no último valor.
- **Cartões de valor (Último valor):** acima de cada gráfico há um cartão grande por medida, com o nome, o valor (30 px, na cor da série) e a unidade. Eles mostram o **último valor** do período. Servem também de legenda.
- **Estatísticas:** tabela "Mín, Média, Máx" abaixo do gráfico, por medida.
- **Isolar medida (gráficos com duas séries):** tocar no cartão de uma medida deixa só ela no gráfico; tocar de novo volta as duas.
- **Eixo X:** 5 rótulos no PC e 4 no celular, com inicial maiúscula.
- **Tamanho:** o gráfico é desenhado na largura real do cartão e redesenhado ao redimensionar a janela.

### Interação (arrastar pela série temporal)

Ao passar o mouse ou tocar/arrastar o dedo sobre o gráfico:

1. Linha vertical tracejada no horário escolhido.
2. Um ponto **grande** em cada série nesse horário, com o **valor escrito ao lado do ponto** (o maior valor fica acima do ponto e o menor abaixo, para não se sobreporem).
3. Os cartões de valor acima do gráfico passam a mostrar **"Valor selecionado · dd/mm, hh:mm"** com os números novos, com fundo amarelo claro e borda na cor da série (destaque do que mudou).
4. No mouse, ao tirar o cursor, o gráfico volta a mostrar o último valor. **No celular o valor selecionado permanece** até um novo toque.

### Checklist adicional (v7)

- [ ] Nenhuma menção a faixa ideal na tela.
- [ ] Telemetria começa por "Interno x Externo".
- [ ] Nenhum gráfico com dois eixos; interno e externo têm gráficos separados.
- [ ] Fonte do eixo de 14 px ou mais em PC e celular.
- [ ] Arrastar pelo gráfico mostra ponto, valor no gráfico e cartões destacados.
- [ ] Todo texto visível começa com maiúscula (incluindo os rótulos do eixo X).
- [ ] "Último mês" + "Tarde" mostra só as tardes; "Último dia" + "Das 19:50 às 20:10" mostra só esse trecho.
- [ ] Sem rolagem horizontal da página em 390 px.

---

## 1. Meta

**Comparar os dados internos da colmeia com os externos (ambiente)** e acompanhar a saúde da comunicação sensor → central. Tudo na tela deve servir a essa comparação.

## 2. Decisões de escopo (já combinadas)

| Decisão | Detalhe |
|---|---|
| Duas páginas | **Telemetria** (dados coletados) e **Sistema** (comunicação e rede) |
| Interno e externo na mesma página | Nunca separar em páginas diferentes |
| Temperatura e umidade no mesmo card/gráfico | Um para o interno e outro para o externo, com eixo duplo |
| Gráficos com mais de uma variável | Interno × externo no mesmo gráfico, cores diferentes |
| Somente modo claro | Sem tema escuro |
| Uma colmeia só | Sem seletor de colmeia nesta fase |
| Sem emoji | Ícones SVG; o logo é uma abelha desenhada em SVG |
| Vocabulário | "interno" e "externo" |
| Funciona em PC e celular | Layout responsivo, interação por mouse e por toque |

## 3. O que o hardware entrega hoje

Fonte: firmware em `src/` e `lib/` (ESP32, PlatformIO), coletor em `tools/gateway_collector.py`.

- **Sensores:** 2 × SHT30 (temperatura e umidade, interno e externo) e 1 × ADXL345 (aceleração x, y, z).
- **Transporte:** **ESP-NOW** com protocolo próprio v1 (cabeçalho de 20 bytes, CRC-32, fragmentação, ACK, até 5 tentativas). **Não é LoRa.**
- **Lote:** 60 registros, 1 amostra a cada 500 ms (30 s por lote).
- **Central:** imprime na serial; o coletor grava três CSVs em `data/`.

### 3.1 `records.csv` (uma linha por amostra)

| Coluna | Significado |
|---|---|
| `session_id` | Sessão de coleta |
| `received_at` | Hora em que a central **recebeu o lote** (ISO-8601, -03:00) |
| `batch_id`, `sample_index` | Lote e posição (0 a 59) |
| `sensor_ms` | Milissegundos do sensor quando a amostra foi lida |
| `elapsed_ms` | Tempo desde o início do lote |
| `internal_temp_c`, `internal_rh_pct` | SHT30 interno |
| `external_temp_c`, `external_rh_pct` | SHT30 externo |
| `accel_x_g`, `accel_y_g`, `accel_z_g`, `accel_magnitude_g` | ADXL345, em g |

### 3.2 `batches.csv` (uma linha por lote)

`session_id, received_at, batch_id, batch_start_ms, bytes, records, interval_ms, duplicates`

### 3.3 `gateway_stats.csv` (contadores **acumulados por sessão**, a cada ~30 s)

`session_id, received_at, valid_data_packets, unique_fragments, duplicate_fragments, malformed_packets, crc_failures, acks_transmitted, completed_batches, incomplete_batches_replaced, sequence_gaps, receive_queue_drops`

### 3.4 Dados disponíveis para teste

Cerca de 31 mil registros em 5 sessões (03/09 a 16/09/2026), em 4 dias: 03, 04, 09 e 16/09. Sessões de 17 min a 2 h. Temperatura interna entre 24,9 e 38,7 °C. Sem leituras `nan`. Central: 66 lotes completos na última sessão, sem falhas de CRC, lacunas ou perdas de fila.

### 3.5 Ainda NÃO existe nos dados

Bateria (tensão e nível), RSSI e SNR, tentativas de ACK por fragmento (o firmware imprime `ack_attempt_1..5` na serial do sensor, mas o coletor não grava), vibração em bandas de frequência (a 2 amostras por segundo não há como fazer análise espectral útil). Esses itens **não devem aparecer** no dashboard até existirem na coleta; ver seção 11.

## 4. Pré-processamento dos dados (ponto crítico)

**Armadilha:** o `received_at` de um registro é a hora de chegada do **lote inteiro**, não a hora da amostra. Os 60 registros de um lote têm `received_at` quase iguais. Usar esse campo como eixo de tempo comprime 30 s de dados em um único instante.

**Reconstrução do horário de cada amostra:**

```
t_amostra = max(received_at do lote) − (max(sensor_ms do lote) − sensor_ms) / 1000
```

(o lote é identificado por `session_id` + `batch_id`).

Em seguida, agregar em **baldes de 5 s** (média de temperatura e umidade; para a aceleração: média, máximo e desvio-padrão). Isso reduz 31 mil linhas a cerca de 3 mil pontos.

```python
import pandas as pd
E = pd.Timestamp('1970-01-01', tz='UTC')
tt = lambda s: (pd.to_datetime(s, utc=True) - E).dt.total_seconds()
r = pd.read_csv('data/records.csv'); r['rt'] = tt(r.received_at)
g = r.groupby(['session_id', 'batch_id'])
r['t'] = g.rt.transform('max') - (g.sensor_ms.transform('max') - r.sensor_ms) / 1000
r['k'] = (r.t // 5 * 5).astype(int)
a = r.groupby('k').agg(
    ti=('internal_temp_c', 'mean'), ri=('internal_rh_pct', 'mean'),
    to=('external_temp_c', 'mean'), ro=('external_rh_pct', 'mean'),
    am=('accel_magnitude_g', 'mean'), mx=('accel_magnitude_g', 'max'),
    sd=('accel_magnitude_g', 'std')).fillna({'sd': 0}).dropna()
```

Os contadores da central (`gateway_stats.csv`) usam o `received_at` direto (uma linha a cada ~30 s), sem reconstrução.

Fuso: os dados vêm em -03:00 (Brasília). O dashboard exibe sempre o horário de Brasília, independentemente do fuso do aparelho.

## 5. Estrutura da tela

```
Cabeçalho:  [logo abelha] BeeCooler / "Monitoramento da colmeia"          "Último dado: dd/mm hh:mm"
Barra fixa (sticky):
   Abas:     Telemetria | Sistema
   Período:  [Último dia] [Última semana] [Último mês] [Dia específico] + seletor de data
   Dias:     "Dias com dados:" botões 03/09 04/09 09/09 16/09 (só em Dia específico)
Texto do período: "Período: ... até ..."
Conteúdo da página
Rodapé: fonte dos dados e o que ainda não é coletado
```

- A barra fixa respeita a área segura do celular (`env(safe-area-inset-top)`).
- O período vale para todos os gráficos da página.

## 6. Controle de período

Os dados são históricos (setembro) e a coleta é por sessões curtas, então **os períodos contam a partir do último dado recebido**, não de "agora".

| Opção | Janela | Balde do gráfico | Quebra de linha se lacuna maior que |
|---|---|---|---|
| Último dia | 24 h até o último dado | 30 s | 90 s |
| Última semana | 7 dias até o último dado | 10 min | 30 min |
| Último mês | 30 dias até o último dado | 1 h | 3 h |
| Dia específico | 00:00 a 23:59 do dia escolhido (Brasília) | 30 s | 90 s |
| Personalizado | ver 6.1 | 30 s, 10 min ou 1 h conforme o tamanho | 3 × o balde |

Regras:

- O **eixo X cobre só o intervalo com dados** dentro da janela (do primeiro ao último ponto), não a janela inteira. Sem isso, uma sessão de 30 minutos ficaria espremida em um eixo de 24 h.
- **Lacunas** (sem dados entre sessões) aparecem como **quebra na linha**, nunca como linha ligando pontos distantes nem como zero. Segmento de um único ponto vira um círculo.
- O seletor de data aceita só datas entre o primeiro e o último dia com dados. Os botões "Dias com dados" levam direto aos dias úteis.
- Período sem dados: cartão "Sem dados neste período", com o intervalo disponível e um botão "Ver o último dia com dados".
- Rótulos do eixo X (5, igualmente espaçados): `HH:mm` se o intervalo for até 36 h; `dd/MM HH:mm` até 10 dias; `dd/MM` acima disso.

### 6.1 Período personalizado

Quinto botão do controle de período. Abre um cartão com:

| Controle | Opções |
|---|---|
| Granularidade | **Por dia** (campos de data) ou **Por mês** (campos de mês) |
| De / Até | data inicial e final (por dia) ou mês inicial e final (por mês: do dia 1 do primeiro mês ao último dia do segundo) |
| Horário | **Dia inteiro**; **Horas do último dia registrado**; **Mesmas horas em cada dia do período** |
| Das / Às | horas inicial e final (só quando há filtro de horário) |

Regras:

- Se a data final for anterior à inicial, trocar as duas.
- Datas e meses só aceitam o intervalo que tem dados.
- **Horas do último dia registrado:** ignora as datas e mostra apenas o intervalo de horas escolhido no último dia com dados.
- **Mesmas horas em cada dia do período:** mantém só as amostras cuja hora do dia (em Brasília) está entre "das" e "às", em todos os dias do intervalo. Se "das" for maior que "às", o intervalo atravessa a meia-noite (ex.: 22:00 às 04:00).
- O filtro de horário vale para as duas páginas (telemetria e contadores da central).
- Balde do gráfico: 30 s se o intervalo tiver até 1,5 dia; 10 min até 10 dias; 1 h acima disso. Dias sem amostras no horário escolhido aparecem como lacunas.
- O texto do período descreve a seleção, por exemplo: "Período: 03/09 00:00 até 16/09 23:59, das 06:00 às 18:00 em cada dia do período".

## 7. Página Telemetria

### 7.1 Cards de resumo (último valor do período)

| Card | Conteúdo | Campos |
|---|---|---|
| Interno | Temperatura (°C) e Umidade (%), com etiqueta "Na faixa ideal" / "Acima do ideal" / "Abaixo do ideal" | `internal_temp_c`, `internal_rh_pct` |
| Externo | Temperatura (°C) e Umidade (%) | `external_temp_c`, `external_rh_pct` |
| Diferença (interno − externo) | Temperatura (°C, com sinal) e Umidade (p.p., com sinal), mais a frase "Interno X °C mais quente e Y p.p. mais úmido que o externo" | diferenças dos campos acima |

O título da seção mostra o horário do valor usado. Barra superior colorida: laranja no Interno, azul no Externo, cinza na Diferença.

### 7.2 Gráficos

| # | Título | Séries | Eixos | Faixa de referência (verde) |
|---|---|---|---|---|
| 1 | Interno: temperatura e umidade | temp. interna (contínua), umidade interna (tracejada) | esq. °C, dir. % | 32 a 36 °C |
| 2 | Externo: temperatura e umidade | temp. externa (contínua), umidade externa (tracejada) | esq. °C, dir. % | — |
| 3 | Temperatura: interna × externa | interna (laranja), externa (azul) | °C | 32 a 36 °C |
| 4 | Umidade: interna × externa | interna (laranja, tracejada), externa (azul, tracejada) | % | 50 a 75 % |
| 5 | Aceleração: média e pico | `accel_magnitude_g` média e máximo do balde | g | — |
| 6 | Intensidade da vibração | desvio-padrão de `accel_magnitude_g` no balde | g | — |

Sobre a vibração: em repouso a magnitude fica perto de **1 g** (gravidade). A informação útil é a **variação** em torno disso, por isso a intensidade é o desvio-padrão dentro de cada balde. Ao re-agregar para baldes maiores: média das médias, máximo dos máximos e raiz da média dos quadrados dos desvios.

## 8. Página Sistema

### 8.1 Cards (acumulado das sessões que tocam o período)

Para cada sessão no período, usar a **última linha** de `gateway_stats` dentro da janela (os contadores já são acumulados) e somar entre sessões.

| Card | Campo |
|---|---|
| Lotes completos | `completed_batches` |
| Pacotes válidos | `valid_data_packets` |
| ACKs transmitidos | `acks_transmitted` |
| Duplicados | `duplicate_fragments` |
| Falhas de CRC e malformados | `crc_failures` + `malformed_packets` |
| Lacunas e perdas de fila | `sequence_gaps` + `receive_queue_drops` |

O último card mostra "Comunicação sem falhas no período" (verde) quando CRC, malformados, lacunas e perdas somam zero; caso contrário, "Houve falhas: veja as sessões".

### 8.2 Gráficos

| # | Título | Cálculo | Unidade |
|---|---|---|---|
| 1 | Pacotes por minuto (válidos e ACKs) | diferença entre linhas consecutivas **da mesma sessão** dividida pelo tempo em minutos; a primeira linha de cada sessão é ignorada | pct/min |
| 2 | Lotes completos (acumulado na sessão) | `completed_batches` direto; volta a zero em nova sessão | lotes |

### 8.3 Tabela "Sessões de coleta"

Colunas: início, duração (min), registros, lotes, pacotes válidos, duplicados (duplicados do lote + fragmentos duplicados), falhas (CRC + malformados + lacunas + perdas). Linhas das sessões dentro do período ficam destacadas. A tabela rola na horizontal no celular.

## 9. Padrão de todos os gráficos

- **Cartão:** título com ícone, linha de dica, SVG, legenda abaixo.
- **Cor por local:** interno = laranja `#c2410c`, externo = azul `#2563eb`. **Estilo por variável:** temperatura = linha contínua, umidade = tracejada, em todos os gráficos.
- **Eixo duplo** quando há duas unidades (°C e %), com a unidade escrita no topo de cada eixo. O eixo esquerdo é da primeira série.
- **Faixa ideal por medida:** cada medida interna tem seu intervalo ideal (temperatura interna 32 a 36 °C; umidade interna 50 a 75 %, ambos a validar). O gráfico desenha a faixa de cada medida **visível**, no eixo dessa medida e com o texto "Faixa ideal X–Y unid." dentro dela. A primeira faixa é verde preenchida; a segunda (ex.: umidade no gráfico com eixo duplo) é um retângulo tracejado na cor da série. Medidas externas não têm faixa. A faixa sempre entra na escala do eixo.
- **Legenda clicável (isolar medida):** um botão por série, com amostra da linha, nome, valor atual e `mín · méd · máx`. Clicar em uma medida **deixa só ela** no gráfico (as outras somem e a escala se ajusta); clicar de novo nela **traz todas de volta**. Clicar em outra medida enquanto uma está isolada isola a nova. Ao isolar uma medida que estava no eixo direito, ela passa para o eixo esquerdo. O botão da medida isolada fica destacado e há uma dica sob a legenda.
- **Interação:** mouse ou dedo mostra uma linha vertical e, na dica acima do gráfico, o horário e o valor de todas as séries visíveis no ponto mais próximo. Tratar `pointermove` **e** `pointerdown`, para o toque funcionar. O SVG usa `touch-action: pan-y` para a rolagem vertical da página continuar funcionando sobre o gráfico.
- **Escalas:** automáticas, com 10 % de folga; a faixa de referência sempre entra na escala.

## 10. Design e responsividade

| Item | Valor |
|---|---|
| Tema | somente claro (`color-scheme: light`) |
| Fundo | `#f6f5f1`; card `#ffffff`, borda `#e4e1d8`, raio 12 px |
| Texto / secundário | `#1f2328` / `#6b7280` |
| Destaque (aba ativa, marca) | `#c98a00` |
| Interno / Externo | `#c2410c` / `#2563eb` |
| Positivo / alerta | `#15803d` / `#92400e` sobre `#fef3c7` |
| Fonte | do sistema (`system-ui`) |
| Números dos cards | 32 px (28 px em telas pequenas) |
| Ícones | SVG, traço de 2 px, 20 px: abelha (logo), hexágono, termômetro, gota, vibração, sinal, servidor, check, fila, comparação |
| Grade | cards de resumo a partir de 210 px; gráficos a partir de 420 px (1 coluna no celular, 2 no PC) |
| Largura máxima | 1100 px, centralizado |
| Celular (até 600 px) | abas ocupam a largura toda; botões de período rolam na horizontal; toque mínimo de 44 px |
| Área segura | `viewport-fit=cover` e `env(safe-area-inset-*)` |

## 11. Evolução prevista (quando o hardware e a coleta crescerem)

Itens que só entram no dashboard quando existirem nos dados; a estrutura já comporta:

1. **Bateria** (tensão e nível): gráfico com eixo duplo V e %, na página Sistema.
2. **RSSI e SNR**: gráfico de sinal, também no Sistema.
3. **Tentativas de ACK (1 a 5):** o firmware já as imprime (`ack_attempt_1..5`); falta o coletor gravá-las. Entrará como quadro de barras no Sistema.
4. **Vibração em bandas de frequência:** exige amostragem bem acima de 2 Hz.
5. **Dados ao vivo:** hoje o dashboard lê dados embutidos. A opção mais simples é servir os CSVs (ou um JSON equivalente) a partir do coletor (`gateway_collector.py` já tem um servidor HTTP local de teste). Uma API em nuvem só faz sentido depois que o protocolo definitivo estiver fechado.

O desenho em nuvem (Lambda, DynamoDB, rotas `/v1/...`) do `BeeCooler_API.md` parte de **outro formato de registro** e **não corresponde** ao que o repositório entrega hoje. Não implementar essa API antes de alinhar o formato.

## 12. Pendências e decisões em aberto

1. **Faixas de referência** (32 a 36 °C e 50 a 75 %) são propostas, sem validação de apicultor. Os dados reais chegam a 38,7 °C.
2. **Origem dos dados ao vivo** (item 5 da seção 11): CSV servido pelo coletor, arquivo estático ou API.
3. **Gravar as tentativas de ACK** no coletor, para a página Sistema ficar completa.
4. **Fuso horário:** o painel fixa Brasília. Confirmar se é o desejado.
5. **Período relativo ao último dado:** quando a coleta for contínua, trocar para relativo a "agora".
6. **Diário de campo** (existiu no primeiro protótipo): decidir se volta como terceira página.
7. **Nome/identificação da colmeia:** hoje há uma só, sem identificação na tela.

## 13. Checklist de aceitação

- [ ] Duas páginas (Telemetria e Sistema), com barra fixa e controle de período funcionando nas duas.
- [ ] Interno e externo juntos na mesma página; temperatura e umidade no mesmo card, com eixos separados.
- [ ] Gráficos de comparação: interno em laranja, externo em azul.
- [ ] Horário das amostras reconstruído a partir de `sensor_ms` (seção 4); nenhuma sessão aparece comprimida em um instante.
- [ ] Períodos: último dia, semana, mês e dia específico (seletor de data e botões dos dias com dados), contados a partir do último dado.
- [ ] Lacunas aparecem como quebras na linha, nunca como zero.
- [ ] Período sem dados mostra a mensagem e o botão para o último dia com dados.
- [ ] Clicar em uma medida isola só ela; clicar de novo restaura todas; a escala e o eixo se ajustam.
- [ ] A área verde mostra a faixa ideal da medida visível, com rótulo "Faixa ideal X–Y"; a umidade usa faixa tracejada quando as duas medidas aparecem.
- [ ] Período personalizado: por dia, por mês, e filtro de horário (último dia registrado ou mesmas horas em cada dia), inclusive intervalos que atravessam a meia-noite.
- [ ] Mouse e toque mostram horário e valores; a rolagem vertical continua funcionando sobre os gráficos.
- [ ] Sistema: totais corretos (última linha de cada sessão) e taxas calculadas só dentro da mesma sessão.
- [ ] Somente modo claro, sem emoji, ícones em SVG.
- [ ] Funciona em 360 px de largura e em tela larga de PC.
- [ ] O rodapé informa o que ainda não é coletado (bateria, RSSI/SNR, tentativas de ACK).

## 14. Segunda fonte de dados: teste LoRa de 40 min (05/10/2026)

O dashboard passou a ter um **seletor de origem dos dados** no cabeçalho: `LoRa · 05/10/2026` e `ESP-NOW · set/2026`. Cada origem tem seu próprio conjunto de campos, período disponível e texto de rodapé. Ao trocar de origem, o período volta para "Último dia" e as seleções de série são zeradas.

**Esclarecimento importante:** os dois logs enviados (`40min_gateway.md` e `40min_sensor_node.md`) mostram um firmware **diferente** do que está no repositório (ESP-NOW). Ele usa **LoRa** (módulo a 915 MHz, 9600 baud, UART), bateria, vibração RMS/pico e 4 bandas de frequência. Isso corresponde ao desenho do documento "Integração em Nuvem v1.1" e ao `BeeCooler_API.md`, que portanto **voltam a ser relevantes** para a fase LoRa.

### 14.1 Fontes e o que cada log traz

| Log | Conteúdo útil |
|---|---|
| `40min_gateway.md` | 49 linhas `BEEREC {json}` (um registro cada), linhas `[LoRa RX]` com `boot`, `quadro` e `tentativa`, e 224 linhas `[stats]` com contadores |
| `40min_sensor_node.md` | 40 ciclos com `[rec]`, diagnóstico (bateria, carga, SHT30, ADXL345, SD, RTC), `rtt` do ACK em µs e `[cycle] ativo por X ms` |

Os dois logs se cruzam pelo número de sequência (`seq 1–40`) da execução `boot 234`. O gateway também recebeu 9 registros de uma execução anterior (`boot 78`, `seq 8–16`) que não estão no log do nó.

### 14.2 Decodificação do registro (campos do `BEEREC`)

| Campo | Conversão | Exemplo |
|---|---|---|
| `t_in`, `t_out` | ÷ 100 → °C | 2819 → 28,19 °C |
| `rh_in`, `rh_out` | ÷ 100 → % | 4423 → 44,23 % |
| `vbat_mv` | ÷ 1000 → V | 810 → 0,810 V |
| `vib_rms`, `vib_peak` | ÷ 10 → mg | 343 → 34,3 mg |
| `bands[0..3]` | (valor − 200) ÷ 2 → dB | 239 → 19,5 dB |
| `attempt` | tentativa em que o ACK chegou (1 a 4) | 1 |
| `flags`, `seq`, `ts`, `node` | direto | `flags=0` |

A fórmula das bandas foi deduzida comparando o `BEEREC` com as linhas "bandas dB" que o próprio gateway imprime (239, 245, 248, 251 viram 19,50, 22,50, 24,00 e 25,50 dB). Conferir com quem escreveu o firmware.

### 14.3 Horário dos registros (ponto crítico)

- O `ts` vem do RTC do nó, que **não estava ajustado** no começo: 11 dos 49 registros têm `ts` em 2099 (epoch na casa de 4,07 bilhões).
- O RTC foi ajustado manualmente (UTC) entre o `seq 2` e o `seq 3` da execução `boot 234`; do `seq 3` em diante o `ts` é válido (22:49:25 UTC = 19:49:25 em Brasília).
- Para os 11 registros sem hora válida, o painel **estima** o horário: `seq 1` e `seq 2` ficam 120 s e 60 s antes do `seq 3` (ciclo de 60 s); a execução `boot 78` é posicionada pela diferença de `ts` em relação ao `seq 1` (o RTC de 2099 continuava contando entre as execuções). O rodapé da página informa quantos registros têm hora estimada.
- Janela resultante: 05/10/2026, de 19:38 às 20:26 (Brasília).
- Hora "precisa" depende do ajuste manual do RTC. Recomendação: sincronizar o RTC por NTP/gateway antes de testes longos.

### 14.4 Página Telemetria (LoRa)

- Cards Interno, Externo e Diferença; quatro gráficos de temperatura e umidade (iguais aos da outra origem).
- **Vibração: RMS e pico** (mg).
- **Energia por faixa de frequência:** 4 séries em dB (50–100, 100–200, 200–350 e 350–600 Hz), com a legenda que isola cada faixa.

### 14.5 Página Sistema (LoRa)

Cards (totais do teste inteiro, não filtrados pelo período): quadros válidos (49), ACKs transmitidos (49, 0 falhas), falhas de CRC (0), entrega na 1ª tentativa (100 %), tempo médio até o ACK (725 ms) e bateria.

Gráficos (filtrados pelo período): tensão da bateria; tempo até o ACK (ms); duração do ciclo ativo do nó (ms). Quadro "Tentativas até o ACK" (1ª a 4ª) e tabela "Execuções do nó".

### 14.6 Alertas sobre os dados do teste

1. **Bateria suspeita:** a leitura fica em ~0,8 V o teste todo (0,79 a 0,82 V). O próprio log diz "conferir com multímetro; ADC sozinho não confirma". O pino de carga (GPIO15) ficou em HIGH (pode indicar bateria desconectada). O painel mostra a leitura com a etiqueta "Leitura suspeita" e **não** desenha faixa ideal de tensão.
2. **RSSI/SNR indisponíveis:** o módulo foi consultado com `AT+DRSSI=0`, ou seja, o RSSI por pacote está **desligado**. Para ter gráfico de sinal, habilitar o RSSI no módulo e gravá-lo no registro.
3. **Hora do RTC** (ver 14.3).
4. **Amostra pequena:** 49 registros em 48 min (um por minuto). Os resultados de comunicação (100 % na 1ª tentativa, sem CRC) são de uma bancada curta, não de campo.
5. **1 byte descartado** no gateway no início da recepção (contador `bytes_descartados=1`), sem impacto nos quadros.

### 14.7 Checklist adicional

- [ ] O seletor de origem alterna entre LoRa e ESP-NOW e reinicia período e legendas.
- [ ] LoRa: gráficos de RMS/pico e das 4 bandas funcionam, com o botão que isola cada faixa.
- [ ] LoRa: o rodapé informa os registros com hora estimada e os dois alertas (bateria e RSSI).
- [ ] Os valores seguem as conversões da seção 14.2.
- [ ] Período personalizado e filtro de horário funcionam nas duas origens.
