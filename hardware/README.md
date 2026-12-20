# Hardware (prototype design)

| Folder | What | Status |
|---|---|---|
| `esp32-sensor-pod/` | ESP32 + MPU-6050 + BME280 + rain module. Publishes bump/pothole and fog-risk messages to the same relay the phone pod and simulator use. | **Untested on hardware.** Written to the design; compile and flash before claiming it works. |

## Wiring (ESP32 DevKit v1)
| Sensor | Pin |
|---|---|
| MPU-6050 SDA / SCL | GPIO 21 / GPIO 22 (I²C, shared) |
| BME280 SDA / SCL | GPIO 21 / GPIO 22 (address 0x76) |
| Rain module DO | GPIO 34 |
| All VCC / GND | 3V3 / GND |

## Honest limits
- The dew-point spread from the BME280 flags **fog risk**. It does not measure visibility. Calibrated visibility needs a forward-scatter sensor on the roadside node.
- The rain module says "wet". It does not measure friction.
- The IMU detects a pothole only on impact, so it feeds the crowd map for the vehicles behind.

The full bill of materials and the form factors are on the `#/hardware` screen of the app.
