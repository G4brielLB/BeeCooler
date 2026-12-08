#include "BeeCoolerLora.h"

namespace {
constexpr uint32_t kModeSettleMs = 2U;  // M0/M1 are sampled by the module
// Upper bound for one flushInput(): far above the 256-byte default RX buffer.
constexpr uint16_t kMaxFlushBytes = 1024U;

// HardwareSerial (core 2.0.x) does not expose its IDF port number.
uart_port_t portOf(HardwareSerial& uart) {
  if (&uart == &Serial1) return UART_NUM_1;
#if SOC_UART_NUM > 2
  if (&uart == &Serial2) return UART_NUM_2;
#endif
  return UART_NUM_0;
}
}

bool BeeCoolerLora::begin(HardwareSerial& uart, const Pins& pins,
                          uint32_t baud, bool drive_mode_pins) {
  if (pins.rx < 0 || pins.tx < 0 || pins.m0 < 0 || pins.m1 < 0 ||
      pins.aux < 0) {
    return false;
  }
  uart_ = &uart;
  uart_num_ = portOf(uart);
  pins_ = pins;
  drive_mode_pins_ = drive_mode_pins;
  pinMode(pins_.m0, drive_mode_pins_ ? OUTPUT : INPUT);
  pinMode(pins_.m1, drive_mode_pins_ ? OUTPUT : INPUT);
  pinMode(pins_.aux, INPUT);
  if (drive_mode_pins_) {
    // Only SWITCH=1 accepts mode control on these pins.
    digitalWrite(pins_.m0, HIGH);
    digitalWrite(pins_.m1, HIGH);
    mode_ = Mode::kSleep;
  } else {
    // SWITCH=0: M0/M1 are outputs of the module. Do not drive them.
    // The caller must confirm SLEEP=2/transparent mode with AT readback.
    mode_ = Mode::kNormal;
  }
  uart_->begin(baud, SERIAL_8N1, pins_.rx, pins_.tx);
  return true;
}

bool BeeCoolerLora::auxBusy() const {
  return pins_.aux >= 0 && digitalRead(pins_.aux) == HIGH;
}

bool BeeCoolerLora::setMode(Mode mode, uint32_t timeout_ms) {
  if (uart_ == nullptr) return false;
  if (!drive_mode_pins_ && mode != Mode::kNormal) return false;
  if (drive_mode_pins_) {
    const uint8_t level = (mode == Mode::kSleep) ? HIGH : LOW;
    digitalWrite(pins_.m0, level);
    digitalWrite(pins_.m1, level);
  }
  mode_ = mode;
  delay(kModeSettleMs);
  const uint32_t start = millis();
  while (auxBusy()) {
    if (millis() - start > timeout_ms) return false;
    delay(1);
  }
  return true;
}

void BeeCoolerLora::flushInput() {
  if (uart_ == nullptr) return;
  for (uint16_t i = 0; i < kMaxFlushBytes && uart_->available() > 0; ++i) {
    if (uart_->read() < 0) {  // available() > 0 but nothing to read
      resetRx();
      return;
    }
  }
}

void BeeCoolerLora::resetRx() {
  if (uart_ != nullptr) uart_flush_input(uart_num_);
}

bool BeeCoolerLora::send(const uint8_t* data, size_t length,
                         uint32_t& tx_end_us, uint32_t timeout_ms,
                         void (*on_tx_active)(void*), void* context) {
  if (uart_ == nullptr || data == nullptr || length == 0U ||
      mode_ != Mode::kNormal) {
    return false;
  }
  const uint32_t start = millis();
  // Never write into a busy module.
  while (auxBusy()) {
    if (millis() - start > timeout_ms) return false;
    delay(1);
  }
  uart_->write(data, length);
  // Bytes have left the ESP UART. Not HardwareSerial::flush(): in core 2.0.x it
  // busy-waits for TX idle with no timeout and would starve the task watchdog.
  const uint32_t elapsed = millis() - start;
  const uint32_t remaining = elapsed < timeout_ms ? timeout_ms - elapsed : 1U;
  if (uart_wait_tx_done(uart_num_, pdMS_TO_TICKS(remaining)) != ESP_OK) return false;

  // AUX rises when the module starts the radio TX and falls at its end.
  // Allow a short window for the rise; if it never rises the module took the
  // data without raising AUX, which we treat as a failure to transmit.
  const uint32_t rise_deadline = millis() + 100U;
  while (!auxBusy()) {
    if (static_cast<int32_t>(millis() - rise_deadline) > 0) return false;
  }
  if (on_tx_active != nullptr) on_tx_active(context);
  while (auxBusy()) {
    if (millis() - start > timeout_ms) return false;
  }
  tx_end_us = micros();
  return true;
}
