# JOBPOCALYPSE — AI & Voice Integration Guide

**JOBPOCALYPSE** combines **Groq AI** (`llama-3.1-8b-instant` via a Vercel serverless proxy) with **27 pre-recorded ElevenLabs voice clips** (`11 mHR` + `11 fHR` + `5 Final Boss`) so every run feels genuinely reactive, theatrical, and unpredictable — without ever stalling the 3D loop or exposing API keys.

---

## 1. High-Level Architecture

```text
┌────────────────────────┐      POST /api/groq       ┌──────────────────────────┐      HTTPS       ┌──────────────────────────┐
│  Browser (index.html)  │ ────────────────────────► │  Vercel Serverless Proxy │ ───────────────► │  Groq Chat Completions   │
│  src/ai-hr.js          │ ◄──────────────────────── │  api/groq.js             │ ◄─────────────── │  llama-3.1-8b-instant    │
└──────────┬─────────────┘  JSON { grade / verdict } └──────────────────────────┘  GROQ_API_KEY    └──────────────────────────┘
           │
           ├──► Pre-recorded ElevenLabs Audio (src/voice-clips.js → assets/audio/*.mp3)
           │      27 clips · Fixed story cues + 5-clip global no-repeat cooldown · 6.5s interval
           │
           ├──► Optional Local Dev Mode: direct Groq call via localStorage ('jobpocalypse-groq-key')
           │
           └──► Offline / Error Fallback: stat-aware review, 18 interview questions & heuristic grader
```

### Files Involved
- **[api/groq.js](./api/groq.js)** — Vercel Serverless Function (`POST /api/groq`) holding `process.env.GROQ_API_KEY`.
- **[vercel.json](./vercel.json)** — Routes `/api/*` to serverless functions and `/assets/*` directly to static files (including `.mp3` clips).
- **[src/ai-hr.js](./src/ai-hr.js)** — Client AI module: Final Interview generation (18 topics), JSON grading, Post-Round Performance Review & Adaptive Wave Modifiers, and Ending Letter generation.
- **[src/voice-clips.js](./src/voice-clips.js)** — Registry and playback manager for all **27 ElevenLabs clips** with exact transcripts and a global 5-clip no-repeat ring buffer.
- **[src/engine.js](./src/engine.js)** — Fires taunt cues (`6.5s` cooldown), applies AI wave modifiers, calls `onReview` after each wave, and gates Round 5 helicopter extraction on `onInterview`.
- **[src/main.js](./src/main.js)** — Coordinates `#hrComm` subtitles, `#perfReview` card on Career Booster picker, `#interview` modal, and `#resultLetter` on `FORM HR-404`.

---

## 2. Groq AI Features (Live & Dynamic)

### A. AI Post-Round Performance Review & Adaptive Wave Modifiers (`mode: "review"`)
After clearing Rounds 1–4, Groq evaluates `{ wave, kills, heads, health, maxHealth, weapon }` and returns structured JSON:
```json
{
  "grade": "A+" | "A" | "B+" | "B" | "C" | "D" | "F",
  "review": "Short savage 1-line HR review citing your stats",
  "modifier": "speed_surge" | "tank_wave" | "giant_bias" | "supply_drop" | "bonus_payout" | "coffee_break"
}
```

| Modifier | Effect on Next Wave / Player |
| --- | --- |
| `speed_surge` | **DEADLINE RUSH** — Enemies move `+12%` faster |
| `tank_wave` | **HEAVY WORKLOAD** — Enemies have `+16%` HP |
| `giant_bias` | **EXTRA PAPERWORK** — Higher chance of giant application letters |
| `supply_drop` | **SUPPLY DROP** — `+1` free Paper Weight (max 4) |
| `bonus_payout` | **BONUS PAYOUT** — `+200` Score & full ammo restock |
| `coffee_break` | **COFFEE BREAK** — `+25` Confidence restored |

The review card renders on the **Career Booster** screen (`#perfReview`) on odd rounds and flashes inside `#hrComm` on every cleared wave.

### B. Interactive Round 5 Final Interview (`interview_question` & `interview_judge`)
Clearing Round 5 does **not** summon the helicopter until you pass the **Final Interview**:
1. **18+ Rotated Question Archetypes:** Each question picks a random topic angle (`salary negotiation`, `toxic teamwork`, `unexplained resume gaps`, `AI replacing your job`, `unpaid weekend overtime`, `five-year career plan`, `culture fit`, `office politics`, `firing your best friend`, `3 AM Slack messages`, `missed deadlines`, `leaving last job`, `angry micromanager`, `startup hustle`, `broken printer crisis`, `overqualification`, `LinkedIn buzzwords`, `CEO automation pitch`) so runs stay fresh.
2. **Structured JSON Grading:** Returns `{ verdict: "pass"|"partial"|"fail", score: 0-100, reply }`.
3. **Helicopter Extraction Gate:**
   - **`ACCEPTED` (`pass`):** Full Confidence, `+1` Weapon Power, `+500` Score, `+2` Paper Weights, and unlocks `game.exitOpen = true` to call the helicopter.
   - **`WAITLISTED` / `REJECTED`:** Keeps the helicopter locked until you retry and earn a passing answer.

### C. Personalized Ending Letter (`mode: "letter"`)
On **`FORM HR-404`** (win or lose), Groq generates a unique 2-sentence corporate acceptance/rejection letter referencing your actual round, kills, headshots, and arena right beneath the slamming **`ACCEPTED`** / **`REJECTED`** rubber stamp.

---

## 3. ElevenLabs Voice Clip System (`src/voice-clips.js`)

- **27 Total `.mp3` Clips** in `assets/audio/`:
  - **11 Male HR** (`mHR1`–`mHR10`, `mHR12`)
  - **11 Female HR** (`fHR1`–`fHR7`, `fHR9`–`fHR12`)
  - **5 Final Boss** (`finalinterview`, `nobodyleavesthisflooralive`, `enough`, `getoutofmyoffice`, `youarerejected`)
- **5-Clip Global No-Repeat Queue:** Tracks the last 5 played clip IDs across all pools — no clip repeats until at least 5 other clips have played.
- **Fast Dialogue Interval:** `6.5s` cooldown between regular combat taunts (boss cues bypass cooldown).
- **Fixed Story Cues:** Round 3 HR breach (`fHR6`), Round 4 escalation (`mHR6 → mHR7`), Round 5 boss spawn (`finalinterview → nobodyleavesthisflooralive`), Boss Phase 2 PIP rage (`enough` / `getoutofmyoffice`), and Game Over rejection (`youarerejected`).

---

## 4. API Proxy Contract (`POST /api/groq`)

- **Model:** `process.env.GROQ_MODEL || "llama-3.1-8b-instant"`
- **Env Var:** `GROQ_API_KEY` (set in Vercel → Project Settings → Environment Variables)
- **Modes:** `taunt`, `review`, `letter`, `interview_question`, `interview_judge`
- **Security:** `.env` and `.env.*` are gitignored; zero API keys are bundled in `src/` or `index.html`.
