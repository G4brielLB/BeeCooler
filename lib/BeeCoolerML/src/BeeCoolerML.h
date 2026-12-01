#ifndef BEE_COOLER_ML_H
#define BEE_COOLER_ML_H

// TinyML do no sensor (variante sensor_ml): previsao de T_in em +horizonte,
// sensor virtual de T_in e alerta de nebulizacao. Os pesos e a matematica do
// modelo ficam em beecooler_tinyml.h, GERADO por analysis/ml/run_all.py; esta
// camada (escrita a mao) traduz o registro canonico, trata sensor invalido,
// lacuna e relogio, e decide o alerta.
//
// O alerta olha so a PREVISAO: ele avisa o momento de nebulizar para frear a
// subida, antes de a T_in passar do limite de conforto. "Temperatura elevada"
// pela T_in medida e calculada no painel, nao aqui.
//
// Sem Arduino: compila no host (pio test -e native -f test_tinyml).
// Detalhes e limites: docs/tinyml_pipeline_v0.md.

#include <stdint.h>

namespace BeeCoolerML {

// Estado que vive na RTC RAM (RTC_DATA_ATTR) entre um ciclo e outro. `words`
// guarda o bcml_state_t do header gerado (tamanho conferido em BeeCoolerML.cpp).
struct State {
  uint32_t words[32];
  uint32_t last_alert_ts;  // slot do ultimo alerta confirmado (0 = nenhum)
  uint8_t streak;          // registros seguidos com a previsao acima do limite
  uint8_t in_episode;      // 1 = alerta ja emitido para esta subida
};

// Parametros do alerta (experimentais: vem de flags de compilacao no firmware).
struct AlertConfig {
  float comfort_max_c;    // limite superior de conforto termico (C)
  uint8_t confirm_steps;  // registros seguidos acima do limite para confirmar (>= 1)
  uint16_t realert_min;   // repete o alerta se a condicao persistir; 0 = so numa subida nova
};

enum Reason : uint8_t {
  kOk = 0,            // previsao valida
  kWarmup = 1,        // EMAs aquecendo (< 60 min apos reset): sem previsao
  kNight = 2,         // fora da janela diurna: estado atualizado, sem inferencia
  kOutInvalid = 3,    // sensor externo invalido: sem previsao
  kInVirtual = 4,     // sensor interno invalido: T_in substituida pelo sensor virtual, sem previsao
  kNoSensor = 5,      // os dois sensores invalidos
  kNoClock = 6,       // relogio invalido: sem hora local
};

struct Result {
  bool above;         // previsao valida, subindo e >= limite neste registro
  bool alert;         // alerta confirmado AGORA: enviar EVENT pelo LoRa
  uint8_t streak;     // registros seguidos com `above`
  bool model_ok;      // a previsao foi calculada
  uint8_t reason;     // Reason
  float t_in_used;    // T_in medida ou estimada (C)
  float t_pred;       // T_in prevista em +horizonte (C); = t_in_used sem modelo
  float t_virtual;    // T_in do sensor virtual (C); NAN se o externo e invalido
  float hour_local;
};

// Zera o estado (cold boot ou lacuna longa).
void reset(State& state);

// Um passo por registro. Campos no formato do RecordV1
// (0,01 C / 0,01 %, sentinelas 0x8000 / 0xFFFF).
void step(State& state, uint32_t ts_utc, bool rtc_valid, int16_t t_in_c, uint16_t rh_in_c,
          int16_t t_out_c, uint16_t rh_out_c, int utc_offset_h, const AlertConfig& cfg,
          Result& out);

// Mesmo passo a partir de valores ja em C / %, usado pelo teste nativo.
void stepFloat(State& state, uint32_t ts_utc, bool rtc_valid, float t_in, bool in_ok, float rh_in,
               float t_out, float rh_out, bool out_ok, int utc_offset_h, const AlertConfig& cfg,
               Result& out);

// Regra do alerta isolada (stepFloat a chama; exposta para o teste nativo).
// Le model_ok, t_pred e t_in_used de `out`; preenche above, streak e alert.
void applyAlertRule(State& state, uint32_t ts_utc, const AlertConfig& cfg, Result& out);

// Validade usada no QC do treino (config.QC): T em 5..60 C; RH_ext > 0,5 %.
bool insideValid(int16_t t_in_c, uint16_t rh_in_c);
bool outsideValid(int16_t t_out_c, uint16_t rh_out_c);

int horizonMinutes();
const char* reasonName(uint8_t reason);

}  // namespace BeeCoolerML

#endif  // BEE_COOLER_ML_H
