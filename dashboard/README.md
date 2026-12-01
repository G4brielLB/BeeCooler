# Dashboard BeeCooler

Painel estático (HTML, CSS e JavaScript puro, sem build) que lê as rotas GET da API em nuvem
(`docs/BeeCooler — Integração em Nuvem (AWS Serverless) v1.1.md`, seção 5.1). Visual, filtros e card do TinyML: `BeeCooler_Dashboard.md` (seção v9 e seguintes).

## Rodar localmente

```bash
cd dashboard
python3 -m http.server 8000
```

- `http://localhost:8000/?mock`: demonstração com os 49 registros do teste LoRa de 05/10/2026, sem API.
- `http://localhost:8000/?mock&alerta`: a mesma demonstração com o alerta do TinyML ligado nas 6 últimas leituras.
- `http://localhost:8000/?mock&alerta=fim`: alerta já encerrado, para ver o card sem alerta com o "último alerta".
- `http://localhost:8000/`: dados reais da API configurada em `js/config.js` (a API precisa liberar CORS para a origem).
- `#sistema` no fim da URL abre direto a aba Sistema.

## Tela

1. **Cabeçalho:** marca, horário do último dado e da última consulta.
2. **Card do alerta de calor (TinyML):** sempre visível, acima das abas. Vermelho enquanto a leitura mais recente tiver o bit 14 das flags (`kPumpRequest`, firmware `sensor_ml`), com o motivo, o início, o tempo em alerta, o horário previsto do calor e a ação de campo. Verde quando não há alerta, com o último alerta registrado.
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

O card usa duas fontes:

- **`last_alert` do `GET /v1/nodes/{id}/status`** (extensão do `POST /v1/telemetry` com o campo `events`, em desenvolvimento numa branch à parte): traz a hora do registro, a T_in, a previsão, a hora prevista (`target_ts`), o limite e quantos registros seguidos. Com ele, o motivo vira "às 10h40 o modelo previu 37,2 °C para 11h40, acima do limite de 36 °C". Os nomes dos campos são lidos de forma tolerante em `js/api.js` (marcados com CONFERIR) até a Lambda ser publicada.
- **Bit 14 das flags** de cada registro. Sem `last_alert`, o card deduz o motivo do registro em que o alerta ligou:

- T interna medida ≥ 36 °C: disparo pela medida.
- T interna abaixo de 36 °C: disparo pela previsão de +60 min (o card mostra o horário previsto, disparo + 60 min).
- T interna ausente: o alerta usou o sensor virtual.

Os parâmetros (`T_ON`, `T_OFF`, `HORIZON_MIN`, `WINDOW_H`, `MIST_MIN`) ficam em `js/config.js` e precisam acompanhar
`analysis/ml/config.py` e `docs/tinyml_guia_uso.md`. Com o firmware `sensor_prod`, que não liga o bit 14, o card fica sempre em "Sem alerta".

## Publicar na AWS (S3)

O painel publicado é um site estático num bucket S3 (`docs/nuvem_estado_2026-10-23.md`, na pasta da equipe). Para atualizar:

Bucket `beecooler-dashboard` (`us-east-2`), painel em `https://beecooler-dashboard.s3.us-east-2.amazonaws.com/index.html`.
Vão `index.html` e a pasta `js/`; os `.md` não vão. `no-cache` faz o navegador conferir a versão a cada abertura, para ninguém ficar com um `app.js` antigo.

```powershell
cd BeeCooler/dashboard
aws s3 cp index.html s3://beecooler-dashboard/index.html --content-type "text/html; charset=utf-8" --cache-control no-cache
aws s3 sync js s3://beecooler-dashboard/js --content-type "application/javascript; charset=utf-8" --cache-control no-cache
```

Pelo console: S3 → `beecooler-dashboard` → Upload, com os mesmos arquivos. Depois, abra o painel com Ctrl+F5 e confira `?mock&alerta` e os dados reais.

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
