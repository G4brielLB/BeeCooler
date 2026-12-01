// Teste nativo do TinyML: pio test -e native -f test_tinyml
// Confere a lib BeeCoolerML (C) contra as saidas calculadas em Python sobre a
// coleta de campo N01 (vectors.h, gerado por analysis/ml/run_all.py) e os
// caminhos de sensor invalido, lacuna e relogio que o Python nao exercita.
#include <unity.h>

#include <math.h>

#include <BeeCoolerML.h>

#include "vectors.h"

using namespace BeeCoolerML;

static const int kUtcOffset = -3;
// Limite de conforto, confirmacao em 2 registros, novo alerta apos 60 min.
static const AlertConfig kCfg = {35.0f, 2, 60};

void setUp() {}
void tearDown() {}

static void feedValid(State& st, uint32_t ts0, int n, float t_in, float t_out, Result& r) {
  for (int i = 0; i < n; ++i) {
    stepFloat(st, ts0 + 600U * i, true, t_in, true, 60.0f, t_out, 40.0f, true, kUtcOffset, kCfg, r);
  }
}

void test_vectors_match_python() {
  State st;
  reset(st);
  Result r;
  int n_fc = 0, bad_fc = 0, bad_vs = 0;
  for (int i = 0; i < BCML_N_VEC; ++i) {
    const bcml_vec_t& v = BCML_VEC[i];
    stepFloat(st, v.ts, true, v.t_in, true, v.rh_in, v.t_out, v.rh_out, true, kUtcOffset, kCfg, r);
    if (r.reason == kOk) {
      ++n_fc;
      if (fabsf(r.t_pred - v.exp_fc) > 2e-3f) ++bad_fc;
    }
    if (fabsf(r.t_virtual - v.exp_vs) > 2e-3f) ++bad_vs;
  }
  TEST_ASSERT_TRUE(n_fc > BCML_N_VEC / 3);  // a maior parte do dia com o modelo ativo
  TEST_ASSERT_EQUAL_INT(0, bad_fc);
  TEST_ASSERT_EQUAL_INT(0, bad_vs);
}

void test_record_validity() {
  TEST_ASSERT_TRUE(insideValid(3500, 6000));
  TEST_ASSERT_FALSE(insideValid(-32768, 6000));
  TEST_ASSERT_FALSE(insideValid(3500, 0xFFFF));
  TEST_ASSERT_TRUE(outsideValid(3000, 4000));
  TEST_ASSERT_FALSE(outsideValid(2332, 0));   // falha de 27/11: RH_ext = 0 com T plausivel
  TEST_ASSERT_FALSE(outsideValid(9000, 4000));
}

// 2026-11-25 15:00 UTC = 12:00 local
static const uint32_t kNoonUtc = 1795618800U;

// Resultado de um passo com previsao valida (para exercitar so a regra).
static Result forecast(float t_in, float t_pred) {
  Result r = {};
  r.model_ok = true;
  r.t_in_used = t_in;
  r.t_pred = t_pred;
  return r;
}

void test_alert_needs_two_consecutive() {
  State st;
  reset(st);
  Result r = forecast(34.0f, 35.4f);
  applyAlertRule(st, kNoonUtc, kCfg, r);
  TEST_ASSERT_TRUE(r.above);
  TEST_ASSERT_FALSE(r.alert);  // 1o registro acima: so conta
  r = forecast(34.1f, 34.8f);
  applyAlertRule(st, kNoonUtc + 600U, kCfg, r);
  TEST_ASSERT_FALSE(r.above);  // saiu: volta a estaca zero
  TEST_ASSERT_EQUAL_UINT8(0, r.streak);
  r = forecast(34.3f, 35.2f);
  applyAlertRule(st, kNoonUtc + 1200U, kCfg, r);
  TEST_ASSERT_FALSE(r.alert);
  r = forecast(34.5f, 35.6f);
  applyAlertRule(st, kNoonUtc + 1800U, kCfg, r);
  TEST_ASSERT_TRUE(r.alert);   // 2 seguidos: envia
  TEST_ASSERT_EQUAL_UINT8(2, r.streak);
}

void test_alert_once_per_rise_then_repeat() {
  State st;
  reset(st);
  Result r;
  int alerts = 0;
  // 10 registros seguidos acima (100 min): alerta no 2o e de novo 60 min depois
  for (int i = 0; i < 10; ++i) {
    r = forecast(34.5f + 0.1f * i, 35.5f + 0.1f * i);
    applyAlertRule(st, kNoonUtc + 600U * i, kCfg, r);
    if (r.alert) ++alerts;
    if (i == 1 || i == 7) TEST_ASSERT_TRUE(r.alert);
  }
  TEST_ASSERT_EQUAL_INT(2, alerts);
  // sem repeticao: so um alerta por subida
  const AlertConfig once = {35.0f, 2, 0};
  reset(st);
  alerts = 0;
  for (int i = 0; i < 10; ++i) {
    r = forecast(34.5f, 35.5f);
    applyAlertRule(st, kNoonUtc + 600U * i, once, r);
    if (r.alert) ++alerts;
  }
  TEST_ASSERT_EQUAL_INT(1, alerts);
}

void test_alert_only_from_rising_forecast() {
  State st;
  reset(st);
  // T_in medida ja acima do limite, mas a previsao e de queda: sem alerta
  for (int i = 0; i < 4; ++i) {
    Result r = forecast(36.5f, 36.0f);
    applyAlertRule(st, kNoonUtc + 600U * i, kCfg, r);
    TEST_ASSERT_FALSE(r.above);
    TEST_ASSERT_FALSE(r.alert);
  }
  // sem previsao (aquecimento, sensor invalido): nunca alerta, mesmo quente
  for (int i = 0; i < 4; ++i) {
    Result r = forecast(37.0f, 38.0f);
    r.model_ok = false;
    applyAlertRule(st, kNoonUtc + 3000U + 600U * i, kCfg, r);
    TEST_ASSERT_FALSE(r.alert);
  }
}

void test_warmup_has_no_forecast() {
  State st;
  reset(st);
  Result r;
  feedValid(st, kNoonUtc, 1, 37.0f, 40.0f, r);
  TEST_ASSERT_EQUAL_UINT8(kWarmup, r.reason);
  TEST_ASSERT_FALSE(r.model_ok);
  TEST_ASSERT_FALSE(r.alert);  // a regra antiga (T_in >= 36) nao existe mais
  feedValid(st, kNoonUtc + 600U, 7, 37.0f, 40.0f, r);
  TEST_ASSERT_EQUAL_UINT8(kOk, r.reason);
  TEST_ASSERT_TRUE(r.model_ok);
}

void test_inside_invalid_uses_virtual() {
  State st;
  reset(st);
  Result r;
  feedValid(st, kNoonUtc, 10, 37.0f, 40.0f, r);
  stepFloat(st, kNoonUtc + 6000U, true, NAN, false, NAN, 40.0f, 40.0f, true, kUtcOffset, kCfg, r);
  TEST_ASSERT_EQUAL_UINT8(kInVirtual, r.reason);
  TEST_ASSERT_FALSE(r.model_ok);
  TEST_ASSERT_FALSE(r.alert);
  TEST_ASSERT_FALSE(isnan(r.t_virtual));
  TEST_ASSERT_FLOAT_WITHIN(1e-6f, r.t_virtual, r.t_in_used);
}

void test_outside_invalid_has_no_forecast() {
  State st;
  reset(st);
  Result r;
  feedValid(st, kNoonUtc, 10, 30.0f, 40.0f, r);
  stepFloat(st, kNoonUtc + 6000U, true, 37.0f, true, 60.0f, 23.0f, 0.0f, false, kUtcOffset, kCfg, r);
  TEST_ASSERT_EQUAL_UINT8(kOutInvalid, r.reason);
  TEST_ASSERT_FALSE(r.model_ok);
  TEST_ASSERT_FALSE(r.alert);
}

void test_no_sensor_and_no_clock() {
  State st;
  reset(st);
  Result r;
  feedValid(st, kNoonUtc, 10, 37.0f, 40.0f, r);
  stepFloat(st, kNoonUtc + 6000U, true, NAN, false, NAN, NAN, NAN, false, kUtcOffset, kCfg, r);
  TEST_ASSERT_EQUAL_UINT8(kNoSensor, r.reason);
  TEST_ASSERT_FALSE(r.above);
  stepFloat(st, kNoonUtc + 6600U, false, 37.0f, true, 60.0f, 40.0f, 40.0f, true, kUtcOffset, kCfg, r);
  TEST_ASSERT_EQUAL_UINT8(kNoClock, r.reason);
  TEST_ASSERT_FALSE(r.above);
}

void test_night_and_gap() {
  State st;
  reset(st);
  Result r;
  feedValid(st, kNoonUtc, 10, 37.0f, 40.0f, r);
  // 21:00 local (00:00 UTC do dia seguinte), lacuna de ~7 h: reinicia, sem previsao
  stepFloat(st, kNoonUtc + 9U * 3600U, true, 37.0f, true, 60.0f, 33.0f, 50.0f, true, kUtcOffset, kCfg, r);
  TEST_ASSERT_EQUAL_UINT8(kNight, r.reason);
  TEST_ASSERT_FALSE(r.model_ok);
  TEST_ASSERT_EQUAL_UINT8(0, st.streak);
  TEST_ASSERT_FLOAT_WITHIN(1e-3f, 21.0f, r.hour_local);
}

void test_night_cadence_keeps_state() {
  // Ciclo noturno de 30 min (< lacuna de 60 min): o estado nao reinicia
  State st;
  reset(st);
  Result r;
  const uint32_t t0 = kNoonUtc + 10U * 3600U;  // 22:00 local
  for (int i = 0; i < 6; ++i) {
    stepFloat(st, t0 + 1800U * i, true, 30.0f, true, 60.0f, 28.0f, 70.0f, true, kUtcOffset, kCfg, r);
  }
  TEST_ASSERT_EQUAL_UINT8(kNight, r.reason);
  TEST_ASSERT_FALSE(isnan(r.t_virtual));
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_vectors_match_python);
  RUN_TEST(test_record_validity);
  RUN_TEST(test_alert_needs_two_consecutive);
  RUN_TEST(test_alert_once_per_rise_then_repeat);
  RUN_TEST(test_alert_only_from_rising_forecast);
  RUN_TEST(test_warmup_has_no_forecast);
  RUN_TEST(test_inside_invalid_uses_virtual);
  RUN_TEST(test_outside_invalid_has_no_forecast);
  RUN_TEST(test_no_sensor_and_no_clock);
  RUN_TEST(test_night_and_gap);
  RUN_TEST(test_night_cadence_keeps_state);
  return UNITY_END();
}
