# 2-minute video script (20 s problem / 70 s demo / 30 s impact)

> **Recorded version (20 Dec, 6 PM):** `project/video/out/*.mp4` was made automatically from the live app by `project/video/{sk,ghr}_video.py`. The exact narration lines are in that script. This file is the original plan.

Every shot is screen-recorded from the running app (`npm run dev`). Voice-over in English, with Hindi voice alerts from the app itself.

| Time | Shot (from the app) | Voice-over |
|---|---|---|
| 0:00–0:20 | `#/replay`: the chart animates. The dashed forecast line sits at 10 km; the Lucknow line falls to 50 m inside the red crash window. | "On 16 December 2025, buses piled up in fog on the Yamuna Expressway. 13 people died. The sign said 75. The forecast said 9.7 kilometres of visibility. Fog killed about 14,600 Indians in 2023." |
| 0:20–0:45 | `#/drive?sc=yamuna-fog&at=2600&assist=off`: the car enters fog, the "Stopping distance is longer than you can see" banner appears, and the car hits the bus at 66 km/h. | "This is the real geometry of that stretch. A typical driver at the posted speed in 40 metre fog cannot stop in time." |
| 0:45–1:05 | Same scenario with Voice advice. The cluster drops to 35, the Hindi voice speaks, the queue warning comes from 3 km, and the car stops about 4 m short of the stopped traffic. | "Sadak Kavach fuses roadside, camera and crowd visibility, and ignores the wrong forecast. It speaks one number: the speed you can survive. Then it warns everyone behind the stopped bus." |
| 1:05–1:20 | `#/drive?sc=kalhatty-rain` with the EV limiter on hairpins, then `#/drive?sc=village-night` with the roadside node spotting people crossing. | "The same engine handles hairpins on the Kalhatty ghat, rain, potholes, and people crossing in unlit villages. On an EV it can cap speed through regen." |
| 1:20–1:30 | `#/device` on a phone: camera detects a person or cow, a bump registers, and the alert appears in `#/ops`. | "Any phone becomes the sensor pod, with on-device AI. Every alert reaches the control room." |
| 1:30–1:50 | `#/lab`: two lanes, today vs Sadak Kavach, then the bar chart. | "In 100 simulated fog incidents at 50 metres, vehicles caught in each pile-up fall from 10 to under 1. At 100 metres and above, advice alone doesn't help. We show that too." |
| 1:50–2:00 | `#/ops`: the CAP alert draft modal, then the title card. | "Ready to pilot with the expressway authority this winter. Sadak Kavach: because the sign doesn't know it's foggy." |
