# What works today, what doesn't, and what we therefore build on
Research summary, Dec 2026. The sources are listed in the README §8. Items marked *(verify)* need a primary-source check before they go on a slide.

## Proven and deployable today
| Technology | Status | How Sadak Kavach uses it |
|---|---|---|
| Roadside forward-scatter visibility sensors | Commercial, calibrated. Used in the NL A16 system and the China fog zones. | Roadside node: highest-confidence visibility input (w 0.9) |
| Variable message signs (VMS) on expressways | Installed on Yamuna Expressway and NH ATMS stretches | Control room drafts VMS text per segment |
| Cell broadcast (C-DOT CBS, NDMA SACHET, CAP) | Live in India for disaster alerts; **authority-operated** | We generate a CAP 1.2 draft only; an authority must send it |
| Smartphone GPS + IMU | Everywhere; pothole detection 80–96% in published studies | Phone pod: speed, map-matching, bump → crowd map |
| On-device object detection (COCO-SSD / MobileNet) | Runs in a browser on mid-range phones | Phone pod: people, cattle, vehicles (daylight) |
| 77 GHz automotive radar | Mature, fog-tolerant, in many new cars | Optional pod upgrade; fixes our night-cow failure in simulation |
| EV regenerative braking / speed limiting | In every EV; EU ISA mandatory since July 2024 | EV limiter mode (regen cap, never blocks emergency braking) |
| OSM road geometry | Good on expressways, patchy on ghat roads | Curve radii and village zones |

## Not working, or not available in India yet
| Technology | Problem | Our stance |
|---|---|---|
| Weather-forecast visibility | Misses local radiation fog: 8.8–9.7 km forecast at Mathura on the crash night | Weight 0.2, never trusted alone |
| Camera / LiDAR in dense fog | Degrade sharply; dark-channel haze index uncalibrated | Camera visibility weight 0.45–0.6, labelled uncalibrated |
| C-V2X | 5.9 GHz allocated, no vehicles or roadside units deployed | Use cellular now; V2X later |
| EU-style ISA from sign reading | Wrong limit about 1 time in 4; ignores weather and hazards | Our limit is hazard-aware, not sign-based |
| Production ADAS in India (e.g., XUV700) | Ignores potholes and speed breakers; stationary-object filtering | We target exactly those hazards |
| Thermal cameras | Work at night and in fog, but cost ₹18k+ | Future upgrade |
| AIS-184 | It is a **drowsiness** standard (DDAWS), not ISA | We claim no AIS compliance |

## Claims we must NOT make
- That it saves N lives. The simulation is comparative, not predictive.
- That it works in dense fog with a cheap camera alone.
- That camera visibility is calibrated.
- That it is integrated with SACHET or cell broadcast (it produces a draft only).
- That it uses C-V2X.
- That it complies with AIS-184 or EU ISA.
- That it is better than Mobileye or OEM ADAS.
- That the pothole accuracy figures are ours (they come from published studies).
- That IRC, NHAI or UPEIDA endorse it.
- That the Mathura replay proves the crash would have been prevented.
