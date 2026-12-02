# Dashboard BeeCooler

Painel estático (HTML, CSS e JavaScript puro, sem build) que lê as rotas GET da API em nuvem
(`docs/BeeCooler — Integração em Nuvem (AWS Serverless) v1.1.md`, seção 5.1). Visual, filtros e card do TinyML: `BeeCooler_Dashboard.md` (seção v9 e seguintes).

## Rodar localmente

```bash
cd dashboard
python3 -m http.server 8000
```

- `http://localhost:8000/?mock`: demonstração com os 49 registros do teste LoRa de 05/10/2026, sem API.
- `http://localhost:8000/?mock&alerta`: a mesma demonstração com o alerta do TinyML (bit 14 nas 6 últimas leituras e `last_alert`).
- `?mock&alerta=bit`: alerta só pelo bit 14, como na Lambda antiga, sem o valor previsto.
- `?mock&alerta=obs`: previsão acima do limite em 1 registro, ainda sem confirmar (card âmbar).
- `?mock&calor`: T interna medida acima de 34 °C (card âmbar "Temperatura interna elevada").
- `?mock&alerta=fim`: alerta já encerrado, para ver o card sem alerta com o "último alerta".
- `http://localhost:8000/`: dados reais da API configurada em `js/config.js` (a API precisa liberar CORS para a origem).
- `#sistema` no fim da URL abre direto a aba Sistema.

## Tela

1. **Cabeçalho:** marca, horário do último dado e da última consulta.
2. **Card do alerta de calor (TinyML):** sempre visível, acima das abas. Vermelho com alerta (motivo, previsão, hora prevista e ação de campo); âmbar com T interna medida acima do limite ou previsão acima do limite ainda sem confirmar; verde sem alerta, com o último alerta registrado.
3. **Abas** Telemetria e Sistema, **período** (Último dia, Última semana, Último mês, Personalizado) e **horário** (Dia todo ou Horário personalizado, com "Das" e "Às").
4. **Telemetria:** cards Interno, Externo e Diferença (último valor e média do período) e as abas Comparação, Interno, Externo e Vibração.
5. **Sistema:** enlace LoRa, energia, saúde do nó (flags) e central.

## Arquivos

| Arquivo | Função |
|---|---|
| `index.html` | Marcação e CSS (visual do protótipo `beecooler_painel_v7`) |
| `js/config.js` | URL da API, nó, intervalos de alerta e parâmetros do alerta do TinyML (`ML`) |
| `js/api.js` | Chamadas GET, paginação e normalização das respostas |
| `js/app.js` | Períodos, filtro de horário, agregação, gráficos, card do TinyML, alertas e atualização a cada 60 s |
| `js/mock.js` | Respostas simuladas para `?mock` (e `&alerta`) |
| `BeeCooler_Dashboard.md` | Especificação do painel |

## Alerta do TinyML

Regra do firmware `sensor_ml` (commit `b68d924`, branch `feat/s3-firmware`): a previsão da T interna de +60 min passa do limite de conforto (34 °C) e fica acima da T interna atual em 2 registros seguidos. Um alerta por subida, repetido a cada 2 h se a condição continuar. O card usa duas fontes:

- **`last_alert` do `GET /v1/nodes/{id}/status`**: o frame `EVENT` do nó, levado em `sessions[].events` do `POST /v1/telemetry` e gravado pela Lambda de ingestão (`cloud/ingest/record.py`, `decode_heat_alert`). Campos: `ts`, `target_ts`, `horizon_min`, `t_in`, `t_pred`, `comfort_max`, `streak`, `ml_reason`. Com ele, o motivo vira "às 10:40 o modelo previu 35,6 °C para 11:40, acima do limite de conforto de 34 °C".
- **Bit 14 das flags** de cada registro: marca a previsão acima do limite, mesmo sem confirmar. Sem `last_alert` (Lambdas ainda não atualizadas na AWS), o card mostra o alerta quando 2 registros seguidos têm o bit, sem o valor previsto.

A "T interna elevada" (medida acima do limite) é calculada pelo painel. Os parâmetros ficam em `js/config.js` (`ML`) e acompanham as flags `BEE_ALERT_*` do env `sensor_ml` no `platformio.ini`; o limite do `last_alert` (`comfort_max`) tem prioridade sobre o da configuração.

A agenda noturna do `sensor_ml` (sessões LoRa só às 18h, 0h e 6h) está em `NIGHT`, em `js/config.js`: o aviso de nó silencioso espera a próxima sessão prevista em vez de 70 min fixos.

## Publicar na AWS (S3)

O painel publicado é um site estático num bucket S3 (`docs/nuvem_estado_2026-10-23.md`, na pasta da equipe). Para atualizar:

Bucket `beecooler-dashboard` (`us-east-2`), painel em **`https://beecooler-dashboard.s3.us-east-2.amazonaws.com/index.html`**.
Não use o endereço `http://beecooler-dashboard.s3-website...`: ele só existe em HTTP e o navegador falha ao tentar HTTPS. O HTTPS definitivo é pelo CloudFront, ainda pendente de verificação da conta AWS: estado, passo a passo e cuidados (invalidação de cache, CORS, custo) em [`HOSPEDAGEM.md`](HOSPEDAGEM.md); configurações em `aws/`.
Vão `index.html` e a pasta `js/`; os `.md` e a pasta `aws/` não vão. `no-cache` faz o navegador conferir a versão a cada abertura, para ninguém ficar com um `app.js` antigo.

```powershell
cd BeeCooler/dashboard
aws s3 cp index.html s3://beecooler-dashboard/index.html --content-type "text/html; charset=utf-8" --cache-control no-cache
aws s3 sync js s3://beecooler-dashboard/js --content-type "application/javascript; charset=utf-8" --cache-control no-cache
```

Pelo console: S3 → `beecooler-dashboard` → Upload, com os mesmos arquivos. Depois, abra o painel com Ctrl+F5 e confira `?mock&alerta` e os dados reais.

Quando o CloudFront estiver no ar, acrescente a invalidação do cache depois do upload (`HOSPEDAGEM.md`, seção 5):

```powershell
aws cloudfront create-invalidation --distribution-id <DISTRIBUICAO> --paths "/*"
```

## O que a API precisa ter

| Rota | Usada para |
|---|---|
| `GET /v1/nodes` | Lista de nós com `node_id`, `max_seq`, `last_contact`, `gateway_id` (consultada a cada 60 s) |
| `GET /v1/nodes/{id}/readings?from=&to=&next=` | Leituras por intervalo de `ts` (epoch s), em `{ items, next }` |
| `GET /v1/nodes/{id}/status` | Último STATUS: `last_contact`, `rssi`, `snr`, `backlog`, `power_level`, `attempt_hist`, `sd_free_mb`, `sd_errors`, `reset_reason`, `failed_sessions`, `vbat_load`, `fw_version` |
| `GET /v1/gateways/{id}/status` | Último heartbeat: `received_at`, `uptime_s`, `free_heap`, `wifi_rssi`, `queue`, `quarantine`, `ntp_ok`, `fw_version` |

As leituras usam os nomes do DynamoDB (`t_in`, `rh_in`, `t_out`, `rh_out`, `vib_rms`, `vib_peak`, `band_db`, `vbat`, `seq`, `flags`).
Campos ausentes viram lacunas nos gráficos. Se a Lambda usar outros nomes, ajuste só `js/api.js`.

O API Gateway precisa liberar CORS (`GET`) para a origem onde o painel for publicado.
