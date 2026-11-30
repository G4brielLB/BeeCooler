/* Gerado por BeeCooler/analysis/ml/run_all.py — NÃO EDITAR À MÃO.
 * Treino: dados de campo N01 (tiúba, quintal), registros utilizáveis após QC.
 * Limiares 🟡 provisórios (config.LABEL). */
#ifndef BEECOOLER_TINYML_H
#define BEECOOLER_TINYML_H
#include <stdint.h>
#include <string.h>
#include <math.h>

#define BCML_N_TAUS 4
static const float BCML_TAUS_MIN[BCML_N_TAUS] = {30.0f, 60.0f, 120.0f, 240.0f};
#define BCML_IDX_EMA60 1
#define BCML_IDX_EMA240 3
#define BCML_HORIZON_MIN 60
#define BCML_WARMUP_MIN 60.0f
#define BCML_T_ON 36.0f
#define BCML_T_OFF 35.0f
#define BCML_MIN_ON_MIN 20.0f
#define BCML_MIN_OFF_MIN 20.0f
#define BCML_DAY_H0 7.0f
#define BCML_DAY_H1 18.0f

/* FC: mlp 10-16-8-1, ReLU entre camadas, saída linear.
   Entradas (padronizadas com FC_MU/FC_SD): t_in, d_tin_10, d_tin_30, rh_in, t_out, d_tout_30, ema_out_60, ema_out_240, h_sin, h_cos */
#define FC_N_IN 10
#define FC_N_LAYERS 3
static const float FC_MU[10] = {3.37841187e+01f, -2.63282172e-02f, -2.64738295e-02f, 5.95938263e+01f, 3.38035431e+01f, -4.06926423e-02f, 3.40503960e+01f, 3.47509804e+01f, -3.86305563e-02f, 1.12450056e-01f};
static const float FC_SD[10] = {2.47251940e+00f, 1.54696181e-01f, 1.33695602e-01f, 5.13092375e+00f, 4.22659397e+00f, 3.22466046e-01f, 4.07988548e+00f, 3.33060431e+00f, 7.09875643e-01f, 6.94218457e-01f};
static const int FC_DIMS[4] = {10, 16, 8, 1};
static const float FC_W0[160] = {7.35439286e-02f, -7.08189886e-03f, 3.02153498e-01f, -3.00435394e-01f, 7.30826929e-02f, 2.95209922e-02f, 2.27405891e-01f, -6.04848042e-02f, -7.08103180e-02f, -1.28684282e-01f, -2.29831636e-02f, -3.67093326e-17f, -1.27807278e-02f, 1.11332811e-01f, 4.81821457e-03f, -7.69267231e-02f, 1.76070277e-02f, 5.47922067e-02f, 1.38432384e-02f, 1.26442656e-01f, 1.78913429e-01f, 1.41671943e-02f, -2.09117234e-02f, 1.29285946e-01f, -5.54664135e-02f, 1.79785937e-01f, -4.64341044e-02f, 2.07575795e-07f, 6.80878982e-02f, 8.83971993e-03f, 1.08478414e-02f, 5.46660349e-02f, -7.65353739e-02f, -7.45046362e-02f, -1.76339388e-01f, 2.10507974e-01f, 7.13931695e-02f, -7.70363435e-02f, 2.40116090e-01f, 1.46186978e-01f, 3.95078175e-02f, 2.07865462e-01f, 1.41449422e-01f, -7.70327915e-06f, -4.75957505e-02f, 4.21092063e-02f, -7.23292381e-02f, -5.88370534e-03f, 4.51378562e-02f, 6.54186960e-03f, 1.65205806e-01f, 2.57352024e-01f, 2.10394055e-01f, 3.55771370e-02f, -1.79627553e-01f, -8.67576078e-02f, 2.15131462e-01f, 1.02657475e-01f, 9.89964902e-02f, -1.76833126e-07f, -3.70877199e-02f, 8.78917985e-03f, -4.27245069e-03f, -3.08124325e-03f, -2.74632066e-01f, -1.26519829e-01f, 6.90070391e-02f, -6.34697452e-02f, 1.86105110e-02f, -1.26955926e-01f, 1.92668632e-01f, 2.23477520e-02f, 2.32839882e-01f, 7.68330321e-02f, 1.00815870e-01f, -3.34326942e-05f, -1.51557863e-01f, -3.73137668e-02f, -1.72767341e-01f, -8.36549625e-02f, -2.52916783e-01f, -7.38764927e-02f, -1.83981899e-02f, 1.03427455e-01f, -4.25047660e-03f, -9.78389159e-02f, 1.11665063e-01f, -1.33112490e-01f, 1.28676623e-01f, 2.11201385e-01f, 5.33637777e-02f, 2.18330298e-14f, -7.46219084e-02f, -1.62365183e-01f, -1.27785265e-01f, -6.28158823e-03f, -9.38743874e-02f, -7.92461187e-02f, 1.94061637e-01f, -1.88535228e-01f, 3.51314284e-02f, -4.68662456e-02f, 1.55715659e-01f, -8.60581733e-03f, -1.35537479e-02f, -3.69086973e-02f, 2.28465647e-02f, 4.34505085e-16f, -9.99268368e-02f, 4.99494188e-02f, -7.75143579e-02f, 5.53422794e-03f, -1.90145895e-02f, -4.89874184e-02f, 9.96714309e-02f, -2.12033436e-01f, 2.53007635e-02f, -3.45463417e-02f, 9.67407897e-02f, 2.21111462e-03f, 7.95187778e-04f, -8.39248225e-02f, 4.28654114e-03f, -2.60502601e-16f, -6.42064586e-02f, 6.35069832e-02f, -5.22445142e-02f, -3.60161476e-02f, 1.83489081e-02f, 9.21921730e-02f, -1.57373995e-01f, 9.22508985e-02f, 3.15929763e-03f, 3.65065597e-02f, 2.60408111e-02f, -2.37017479e-02f, 4.84440615e-03f, 2.33583096e-02f, -4.36657062e-03f, 9.93533987e-15f, 1.77513629e-01f, -7.58275837e-02f, 2.05861554e-02f, 8.19627196e-02f, 1.28014565e-01f, 5.33033349e-02f, -1.52389780e-01f, -8.62636939e-02f, -1.39405197e-02f, 2.94958539e-02f, -5.19497171e-02f, 6.73855171e-02f, -3.11374217e-01f, -8.56695324e-02f, -1.34886667e-01f, 2.60370925e-05f, 8.18471760e-02f, 2.52348017e-02f, 8.54235366e-02f, -7.07407761e-03f};
static const int8_t FC_W0_Q[160] = {30, -3, 123, -123, 30, 12, 93, -25, -29, -52, -9, 0, -5, 45, 2, -31, 7, 22, 6, 52, 73, 6, -9, 53, -23, 73, -19, 0, 28, 4, 4, 22, -31, -30, -72, 86, 29, -31, 98, 60, 16, 85, 58, 0, -19, 17, -30, -2, 18, 3, 67, 105, 86, 15, -73, -35, 88, 42, 40, 0, -15, 4, -2, -1, -112, -52, 28, -26, 8, -52, 79, 9, 95, 31, 41, 0, -62, -15, -70, -34, -103, -30, -8, 42, -2, -40, 46, -54, 52, 86, 22, 0, -30, -66, -52, -3, -38, -32, 79, -77, 14, -19, 64, -4, -6, -15, 9, 0, -41, 20, -32, 2, -8, -20, 41, -86, 10, -14, 39, 1, 0, -34, 2, 0, -26, 26, -21, -15, 7, 38, -64, 38, 1, 15, 11, -10, 2, 10, -2, 0, 72, -31, 8, 33, 52, 22, -62, -35, -6, 12, -21, 27, -127, -35, -55, 0, 33, 10, 35, -3};
static const float FC_B0[16] = {6.60540819e-01f, 1.28339842e-01f, 2.13801160e-01f, 4.60245609e-01f, 4.24931914e-01f, 3.07056904e-01f, -6.13987386e-01f, -1.04509711e-01f, 4.55577038e-02f, -2.85868615e-01f, 5.95529117e-02f, -5.12446821e-01f, 1.99735519e-02f, -1.74798444e-01f, 5.14003634e-01f, -2.42967561e-01f};
static const float FC_W1[128] = {3.83565493e-04f, 4.45343167e-01f, -1.19578689e-01f, -1.59669503e-06f, 4.42243405e-02f, 1.73731456e-21f, -4.77820821e-02f, -8.02644491e-02f, -9.05524576e-06f, 1.69153765e-01f, -3.09089385e-02f, -9.86817889e-19f, 1.50797470e-02f, -1.02957935e-20f, -1.23710029e-01f, -7.03390315e-02f, 3.29167023e-02f, 2.64774203e-01f, -5.09076566e-03f, 1.35596706e-19f, 1.27397832e-02f, -1.13646489e-18f, -4.12859976e-01f, -1.04760110e-01f, -5.75709203e-03f, 8.79461914e-02f, 2.25050613e-01f, -1.31567676e-13f, -4.05809917e-02f, -4.61634713e-08f, 4.12697524e-01f, 1.95100278e-01f, 2.58700904e-02f, 2.55327344e-01f, 3.20365071e-01f, 2.92573799e-15f, 2.01214105e-02f, 1.76245057e-18f, -1.28760055e-01f, 1.55116960e-01f, -4.16254721e-07f, 1.48841307e-01f, -3.54692228e-02f, -2.93208014e-12f, 1.74499378e-02f, 1.98955602e-10f, -1.24156401e-01f, -5.94955422e-02f, 3.18947770e-02f, 3.01245153e-01f, -7.27184862e-02f, 2.05916754e-16f, 2.88164150e-02f, -1.97440671e-18f, -2.76016027e-01f, -1.12956107e-01f, -1.56139932e-03f, -1.28257021e-01f, 4.23222035e-02f, -7.02740554e-18f, -7.45685119e-03f, 3.71466901e-21f, 1.74852565e-01f, 7.24050105e-02f, 2.79728062e-02f, -3.04141432e-01f, 2.66701251e-01f, 3.92367258e-12f, -3.59399170e-02f, 3.55009036e-21f, 1.39472112e-01f, 9.02179182e-02f, 1.23606361e-02f, 4.91905026e-02f, 8.28856900e-02f, 1.03461076e-07f, -5.88088250e-03f, -3.65721323e-18f, 4.10467178e-01f, 1.22992054e-01f, 2.00842191e-02f, -4.49402034e-02f, 2.02319577e-01f, 3.06108396e-19f, -1.75169297e-02f, -2.01276151e-09f, 3.64893465e-03f, 1.25368446e-01f, 3.22410607e-20f, 1.16185656e-05f, 1.41759249e-16f, -1.80031224e-20f, -6.75279352e-08f, -9.35405751e-06f, 6.85219537e-04f, 1.31207480e-08f, 4.64025698e-06f, 2.28823766e-01f, -5.42970113e-02f, 1.05362794e-07f, 1.88187361e-02f, -3.66562190e-15f, -1.58067271e-01f, -8.20477158e-02f, 3.68422805e-03f, 2.15635836e-01f, -7.23500550e-02f, -1.81652888e-06f, 1.48394946e-02f, 1.49807944e-12f, -1.07846530e-02f, 1.94457383e-03f, -2.69233744e-04f, 2.26054281e-01f, -7.64772668e-02f, -1.77453344e-10f, 2.55178250e-02f, 1.87753704e-15f, -3.52715552e-02f, -8.38601291e-02f, -5.86092028e-06f, 8.66487399e-02f, -2.79798489e-02f, 2.18008310e-07f, 4.48082341e-03f, -2.26880687e-16f, -6.43222854e-02f, -2.93677617e-02f};
static const int8_t FC_W1_Q[128] = {0, 127, -34, 0, 13, 0, -14, -23, 0, 48, -9, 0, 4, 0, -35, -20, 9, 76, -1, 0, 4, 0, -118, -30, -2, 25, 64, 0, -12, 0, 118, 56, 7, 73, 91, 0, 6, 0, -37, 44, 0, 42, -10, 0, 5, 0, -35, -17, 9, 86, -21, 0, 8, 0, -79, -32, 0, -37, 12, 0, -2, 0, 50, 21, 8, -87, 76, 0, -10, 0, 40, 26, 4, 14, 24, 0, -2, 0, 117, 35, 6, -13, 58, 0, -5, 0, 1, 36, 0, 0, 0, 0, 0, 0, 0, 0, 0, 65, -15, 0, 5, 0, -45, -23, 1, 61, -21, 0, 4, 0, -3, 1, 0, 64, -22, 0, 7, 0, -10, -24, 0, 25, -8, 0, 1, 0, -18, -8};
static const float FC_B1[8] = {-1.08196273e-01f, -2.20745549e-01f, -7.96666928e-03f, -3.25794369e-01f, 1.41355976e-01f, -5.16936719e-01f, 4.74067181e-01f, -2.69802719e-01f};
static const float FC_W2[8] = {-4.36092652e-02f, -7.28843153e-01f, 4.19836164e-01f, -6.34989883e-09f, -7.47264847e-02f, -1.73245014e-20f, 7.99485147e-01f, 3.82931441e-01f};
static const int8_t FC_W2_Q[8] = {-7, -116, 67, 0, -12, 0, 127, 61};
static const float FC_B2[1] = {-2.42333740e-01f};
static const float *const FC_W[3] = {FC_W0, FC_W1, FC_W2};
static const int8_t *const FC_WQ[3] = {FC_W0_Q, FC_W1_Q, FC_W2_Q};
static const float FC_WS[3] = {2.45176559e-03f, 3.50663912e-03f, 6.29515879e-03f};
static const float *const FC_B[3] = {FC_B0, FC_B1, FC_B2};

/* VS: linear 9-1, ReLU entre camadas, saída linear.
   Entradas (padronizadas com VS_MU/VS_SD): t_out, rh_out, ema_out_30, ema_out_60, ema_out_120, ema_out_240, ema_rh_out_60, h_sin, h_cos */
#define VS_N_IN 9
#define VS_N_LAYERS 1
static const float VS_MU[9] = {3.37327003e+01f, 4.87046204e+01f, 3.38393517e+01f, 3.39779778e+01f, 3.42463989e+01f, 3.46917953e+01f, 4.82027931e+01f, -2.51194760e-02f, 1.11445501e-01f};
static const float VS_SD[9] = {4.23923635e+00f, 1.18145380e+01f, 4.19201136e+00f, 4.09674358e+00f, 3.84257865e+00f, 3.34471583e+00f, 1.12113562e+01f, 7.13990510e-01f, 6.90772355e-01f};
static const int VS_DIMS[2] = {9, 1};
static const float VS_W0[9] = {-4.44368482e-01f, -7.75695592e-02f, 8.08392882e-01f, 1.85754812e+00f, 1.20225298e+00f, -2.10618734e-01f, 6.38160169e-01f, 8.47859085e-02f, 4.07474965e-01f};
static const int8_t VS_W0_Q[9] = {-30, -5, 55, 127, 82, -14, 44, 6, 28};
static const float VS_B0[1] = {3.37388229e+01f};
static const float *const VS_W[1] = {VS_W0};
static const int8_t *const VS_WQ[1] = {VS_W0_Q};
static const float VS_WS[1] = {1.46263634e-02f};
static const float *const VS_B[1] = {VS_B0};


/* ------------------------------------------------------------------ inferência */
#define BCML_MAX_W 32
static float bcml_mlp(const float *x, const float *mu, const float *sd, int n_layers, const int *dims,
                      const float *const *W, const int8_t *const *WQ, const float *WS, const float *const *B,
                      int use_int8) {
  float a[BCML_MAX_W], o[BCML_MAX_W];
  int l, i, j;
  for (i = 0; i < dims[0]; ++i) a[i] = (x[i] - mu[i]) / sd[i];
  for (l = 0; l < n_layers; ++l) {
    int n_in = dims[l], n_out = dims[l + 1];
    for (j = 0; j < n_out; ++j) {
      float acc = 0.0f;
      for (i = 0; i < n_in; ++i)
        acc += a[i] * (use_int8 ? (float)WQ[l][i * n_out + j] * WS[l] : W[l][i * n_out + j]);
      acc += B[l][j];
      o[j] = (l < n_layers - 1 && acc < 0.0f) ? 0.0f : acc;
    }
    for (j = 0; j < n_out; ++j) a[j] = o[j];
  }
  return a[0];
}

/* ------------------------------------------------------------------ estado (RTC RAM) */
typedef struct {
  uint32_t ts;          /* 0 = sem estado (reset/cold boot) */
  float ema_out[BCML_N_TAUS];
  float ema_rh;
  float tin[4], tout[4];
  uint32_t tsh[4];
  uint8_t n;            /* amostras no histórico (até 4) */
  uint32_t age_s;
  /* camada de decisão */
  uint8_t pump_on;
  uint32_t pump_since;
} bcml_state_t;

static void bcml_reset(bcml_state_t *s) { memset(s, 0, sizeof(*s)); }

static float bcml_slope(const bcml_state_t *s, const float *h, int k) {
  int last = s->n - 1, j;
  float dt;
  if (s->n < 2) return 0.0f;
  j = last - k; if (j < 0) j = 0;
  dt = (float)(s->tsh[last] - s->tsh[j]);
  return dt > 0.0f ? (h[last] - h[j]) / (dt / 600.0f) : 0.0f;
}

static void bcml_push(float *h, float v, uint8_t n) {
  int i;
  if (n < 4) { h[n] = v; return; }
  for (i = 0; i < 3; ++i) h[i] = h[i + 1];
  h[3] = v;
}

/* Atualiza o estado com um registro novo e preenche as features nomeadas. */
typedef struct { float t_in, rh_in, t_out, rh_out, ema_rh_out_60, d_tin_10, d_tin_30, d_tout_30, h_sin, h_cos, age_min;
                 float ema_out[BCML_N_TAUS]; } bcml_feat_t;

static void bcml_update(bcml_state_t *s, uint32_t ts, float t_in, float rh_in, float t_out, float rh_out,
                        float hour_local, bcml_feat_t *f) {
  int k;
  if (s->ts == 0) {
    for (k = 0; k < BCML_N_TAUS; ++k) s->ema_out[k] = t_out;
    s->ema_rh = rh_out;
  } else {
    float dt = (float)(ts - s->ts);
    s->age_s += (uint32_t)dt;
    for (k = 0; k < BCML_N_TAUS; ++k) s->ema_out[k] += (1.0f - expf(-dt / (BCML_TAUS_MIN[k] * 60.0f))) * (t_out - s->ema_out[k]);
    s->ema_rh += (1.0f - expf(-dt / 3600.0f)) * (rh_out - s->ema_rh);
  }
  s->ts = ts;
  bcml_push(s->tin, t_in, s->n); bcml_push(s->tout, t_out, s->n);
  { uint32_t *h = s->tsh; if (s->n < 4) h[s->n] = ts; else { h[0] = h[1]; h[1] = h[2]; h[2] = h[3]; h[3] = ts; } }
  if (s->n < 4) s->n++;
  f->t_in = t_in; f->rh_in = rh_in; f->t_out = t_out; f->rh_out = rh_out; f->ema_rh_out_60 = s->ema_rh;
  for (k = 0; k < BCML_N_TAUS; ++k) f->ema_out[k] = s->ema_out[k];
  f->d_tin_10 = bcml_slope(s, s->tin, 1); f->d_tin_30 = bcml_slope(s, s->tin, 3); f->d_tout_30 = bcml_slope(s, s->tout, 3);
  f->h_sin = sinf(2.0f * 3.14159265f * hour_local / 24.0f); f->h_cos = cosf(2.0f * 3.14159265f * hour_local / 24.0f);
  f->age_min = s->age_s / 60.0f;
}

/* Previsão de T_in em +BCML_HORIZON_MIN (°C). */
static float bcml_forecast(const bcml_feat_t *f, int use_int8) {
  float x[FC_N_IN] = {f->t_in, f->d_tin_10, f->d_tin_30, f->rh_in, f->t_out, f->d_tout_30,
                      f->ema_out[BCML_IDX_EMA60], f->ema_out[BCML_IDX_EMA240], f->h_sin, f->h_cos};
  return f->t_in + bcml_mlp(x, FC_MU, FC_SD, FC_N_LAYERS, FC_DIMS, FC_W, FC_WQ, FC_WS, FC_B, use_int8);
}

/* Sensor virtual: T_in estimada só com o sensor externo (°C). */
static float bcml_virtual_tin(const bcml_feat_t *f, int use_int8) {
  float x[VS_N_IN] = {f->t_out, f->rh_out, f->ema_out[0], f->ema_out[1], f->ema_out[2], f->ema_out[3], f->ema_rh_out_60,
                      f->h_sin, f->h_cos};
  return bcml_mlp(x, VS_MU, VS_SD, VS_N_LAYERS, VS_DIMS, VS_W, VS_WQ, VS_WS, VS_B, use_int8);
}

/* Camada de decisão (regras de segurança). Devolve 1 = nebulizar.
   Sem modelo confiável (aquecimento das EMAs), usa só a T_in medida. */
static uint8_t bcml_decide(bcml_state_t *s, uint32_t ts, float hour_local, float t_in, float t_pred, int model_ok) {
  float drive = (model_ok && t_pred > t_in) ? t_pred : t_in;
  float held = s->pump_since ? (float)(ts - s->pump_since) / 60.0f : 1e9f;
  if (hour_local < BCML_DAY_H0 || hour_local >= BCML_DAY_H1) {
    if (s->pump_on) { s->pump_on = 0; s->pump_since = ts; }
  } else if (!s->pump_on && drive >= BCML_T_ON && held >= BCML_MIN_OFF_MIN) {
    s->pump_on = 1; s->pump_since = ts;
  } else if (s->pump_on && drive <= BCML_T_OFF && held >= BCML_MIN_ON_MIN) {
    s->pump_on = 0; s->pump_since = ts;
  }
  return s->pump_on;
}

#endif /* BEECOOLER_TINYML_H */
