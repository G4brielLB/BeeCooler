// Configuração do painel. As rotas de leitura (GET) são públicas (doc. de nuvem, seção 5),
// então nada aqui é segredo.
window.BEE_CONFIG = {
  // URL do stage do API Gateway, sem o /v1 no final.
  // Ex.: 'https://abc123.execute-api.us-east-1.amazonaws.com'
  API_BASE: 'https://t8n9fc4egf.execute-api.us-east-2.amazonaws.com',
  NODE_ID: 1,             // nó exibido; se GET /v1/nodes ainda não o listar, as leituras são buscadas mesmo assim
  GATEWAY_ID: 'GW01',     // usado se GET /v1/nodes não informar o gateway do nó
  REFRESH_S: 60,          // consulta a GET /v1/nodes (D61)
  INITIAL_DAYS: 30,       // histórico carregado ao abrir; períodos mais antigos são buscados sob demanda
  GAP_S: 2700,            // intervalo sem dados acima do qual a linha do gráfico é quebrada (ciclo noturno de 30 min × 1,5)
  NODE_SILENT_MIN: 70,    // RF-11: nó silencioso (sessão de hora em hora + 10 min de folga)
  // Agenda noturna do sensor_ml (BEE_NIGHT_SCHEDULE): das 18h às 6h locais, ciclo de 30 min e sessão LoRa
  // só às 18h, 0h e 6h; o aviso de nó silencioso espera a próxima dessas sessões. null para o sensor_prod.
  NIGHT: { FROM_H: 18, TO_H: 6, SESSIONS_H: [0, 6, 18] },
  GW_SILENT_MIN: 30,      // RF-11: central sem contato (2 heartbeats perdidos)
  // Alerta de calor do TinyML (firmware sensor_ml, flags BEE_ALERT_* do platformio.ini, 🟡 experimentais):
  // a previsão de +60 min passa do limite de conforto, acima da T_in atual, em CONFIRM registros seguidos.
  // O last_alert do STATUS traz o limite usado pelo nó; COMFORT_MAX vale só quando ele não vem.
  ML: {
    COMFORT_MAX: 34,    // BEE_ALERT_COMFORT_MAX_C (°C); também o limite da "T interna elevada", calculada aqui
    CONFIRM: 2,         // BEE_ALERT_CONFIRM_STEPS: registros seguidos para confirmar
    REALERT_MIN: 120,   // BEE_ALERT_REALERT_MIN: repetição se a condição continuar
    HORIZON_MIN: 60,    // antecedência da previsão
    WINDOW_H: [7, 18],  // horário local em que o modelo prevê
    MIST_MIN: [15, 20], // nebulização recomendada na rotina de campo (docs/tinyml_guia_uso.md)
  },
};
