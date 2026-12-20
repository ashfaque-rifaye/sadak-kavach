# Sadak Kavach — Idea document
**IIT Madras CoERS Road Safety Hackathon 2027 · Theme 1: Safer Speeds on Rural Roads and Highways**

## Theme and road users
- **Theme 1.**
- **Who it protects:** car, bus and truck occupants on expressways and national highways (fog pile-ups, rain, curves, ghat roads), and pedestrians, cyclists and two-wheeler riders where highways pass through villages.
- **Where and when:** north Indian expressways in winter fog (15 Dec–15 Feb, 2–8 am), hill and ghat roads in the monsoon, and unlit village stretches at night.

## Problem (2–3 sentences)
India manages speed with static signs, but the survivable speed changes minute by minute with fog, rain, curves, potholes, people on the road and stopped traffic hidden ahead. Fog and mist crashes alone killed 14,617 people in 2023 (MoRTH, Road Accidents in India 2023, Table 3.8). On 16 Dec 2025, 13 people died in a fog pile-up near Mathura under a fixed 75 km/h fog sign, on a night when the weather forecast for the site never dropped below 8.8 km visibility.

## Proposed solution
Sadak Kavach computes **one live number for every driver: the speed they can survive here, right now**.

**How it works:**
- It takes the minimum over independent physics constraints, each with a spoken reason in Hindi or English:
  - stop within the distance you can see
  - curve-speed formula from map geometry
  - headlight range in unlit villages
  - pothole, person or animal ahead
  - stopped traffic ahead
- **Sensing is layered and conservative.** It uses whatever is available: phone sensors, a ₹12k dash pod (design only, not yet built), EV sensors, roadside visibility nodes and connected reports. Forecasts get little weight, because they miss local fog.
- **Outputs:**
  - voice advice
  - an EV speed limiter through regenerative braking
  - **stopped-traffic warnings to vehicles up to 3 km behind**
  - a control room with per-km safe speeds, road-sign (VMS) messages and a CAP alert draft for the national cell broadcast system

**AI and voice (live in the prototype):**
- **Gemini 3 Flash on Google Vertex AI** words the reason for the driver in English or Hindi, drafts the cell-broadcast alert for the control room, and answers questions through the in-app guide, Asha.
- **The safe-speed number always comes from the deterministic engine.** The server rejects any AI text that changes it.
- **Google Chirp 3 HD voices** speak the advice.
- **Every AI call has a timeout and a rules-based fallback.** Full design: `docs/ARCHITECTURE.md`.

## What is new
- India has only fixed seasonal fog caps, and the weather department has stated it has no plan for road fog warnings.
- China (fog guidance lights) and the Netherlands (A16 fog-triggered limits) prove the concept, but they rely on costly roadside hardware only.
- EU Intelligent Speed Assistance reads signs and maps, but ignores weather, curves and hazards.
- Sadak Kavach combines the following, and runs on phones Indians already own:
  - hazard-aware safe speed
  - conservative multi-source fusion
  - queue warnings
  - an Indian-language voice interface
  - a CAP/cell-broadcast path

## Evidence from our prototype
- **Real data replay.** On the crash night, the archived forecast for Mathura stayed between 8,800 and 9,740 m all night, while Lucknow airport observed 50 m fog. A forecast-only system would have stayed silent.
- **Pile-up simulation** (IDM car-following, visibility-limited perception, 1.8 s surprise reaction, 100 runs per setting):
  - at 50 m fog, the average number of vehicles involved per simulated incident falls from **10.2 to 0.7** (runs with no crash count as zero) with 60% compliance and 40% of vehicles warned
  - pile-ups fall from 96/100 to 8/100 runs
  - honest caveat: at 100–200 m visibility the advisory alone gives no benefit
- **Drive scenarios on real road geometry:**
  - Yamuna fog: a typical driver hits the stalled bus at 66 km/h. With Sadak Kavach the car stops about 4 m short of the stopped traffic (a car waiting 9 m behind the bus). Simulated.
  - Kalhatty ghat: the EV limiter keeps the car within the design curve speed on every hairpin. The typical driver exceeds it by up to 13 km/h.
- **Failure we show:** a cow on an unlit open road at night is still hit at 20–28 km/h without radar. With the radar upgrade, the car stops.

## Feasibility and pilot
- **Pilot owner:** UPEIDA / NHAI on 30 km of the Yamuna Expressway around Mathura for one winter.
- **Pilot setup:**
  - 10 roadside visibility nodes driving existing VMS signs
  - the phone app for bus and truck fleets
  - CAP alerts for authority-approved cell broadcast
- **Metrics:** speed by visibility bin, alert latency, false-alert rate, and crashes per million vehicle-km in fog months against 3 prior winters.
- **Cost:** the software is free for phones; the dash pod is estimated at about ₹12k (design only, not yet built or tested).

## Links
- Prototype code: ZIP / Google Drive link (to add)
- Video: Google Drive link (to add)
