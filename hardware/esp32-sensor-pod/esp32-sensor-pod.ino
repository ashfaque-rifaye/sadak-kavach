// Sadak Kavach — ESP32 sensor board for the dash pod / roadside node.
// STATUS: written for the prototype design, NOT yet tested on hardware.
// Reads MPU-6050 (bumps/potholes), BME280 (humidity, temperature, dew-point spread = fog risk),
// a rain sensor (digital out) and publishes JSON to the Sadak Kavach relay (ws://<laptop-ip>:5173/relay)
// as {"type":"device", ...} messages — the same format the phone pod uses.
// Libraries: Adafruit MPU6050, Adafruit BME280, ArduinoWebsockets (gilmaimon), ArduinoJson.
#include <WiFi.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_BME280.h>
#include <ArduinoWebsockets.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "YOUR_WIFI";          // set locally, never commit real credentials
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char* RELAY_URL = "ws://192.168.1.10:5173/relay";
const int RAIN_PIN = 34;                     // rain module DO (LOW = wet)
const float BUMP_G = 0.55;                   // |a| deviation from 1 g that counts as a pothole/breaker

Adafruit_MPU6050 mpu;
Adafruit_BME280 bme;
websockets::WebsocketsClient ws;
unsigned long lastSend = 0, lastBump = 0;

float dewPoint(float tC, float rh) {           // Magnus formula
  const float a = 17.62, b = 243.12;
  float g = log(rh / 100.0) + a * tC / (b + tC);
  return b * g / (a - g);
}

void setup() {
  Serial.begin(115200);
  Wire.begin();
  if (!mpu.begin()) Serial.println("MPU6050 not found");
  mpu.setAccelerometerRange(MPU6050_RANGE_4_G);
  if (!bme.begin(0x76)) Serial.println("BME280 not found");
  pinMode(RAIN_PIN, INPUT);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print("."); }
  ws.connect(RELAY_URL);
}

void loop() {
  ws.poll();
  sensors_event_t a, g, t;
  mpu.getEvent(&a, &g, &t);
  float gmag = sqrt(a.acceleration.x * a.acceleration.x + a.acceleration.y * a.acceleration.y + a.acceleration.z * a.acceleration.z) / 9.81;
  unsigned long now = millis();

  if (fabs(gmag - 1.0) > BUMP_G && now - lastBump > 1500) {
    lastBump = now;
    JsonDocument d;
    d["type"] = "hazard"; d["from"] = "esp32 pod"; d["kind"] = "pothole"; d["lat"] = 0; d["lon"] = 0;
    d["detail"] = String("Pothole/breaker felt (") + String(gmag, 2) + " g)"; d["t"] = now;
    String out; serializeJson(d, out); ws.send(out);
  }

  if (now - lastSend > 1000) {
    lastSend = now;
    float tc = bme.readTemperature(), rh = bme.readHumidity();
    float spread = tc - dewPoint(tc, rh);      // < ~1 °C with high RH → fog likely (risk flag, not a visibility measurement)
    bool wet = digitalRead(RAIN_PIN) == LOW;
    JsonDocument d;
    d["type"] = "device"; d["from"] = "esp32 pod";
    d["peakG"] = gmag;
    d["en"] = spread < 1.0 && rh > 95 ? "Fog risk: dew-point spread below 1 °C" : (wet ? "Wet road" : "Sensors nominal");
    d["level"] = spread < 1.0 && rh > 95 ? "caution" : (wet ? "advisory" : "clear");
    String out; serializeJson(d, out); ws.send(out);
  }
  delay(10);
}
