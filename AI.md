# JOBPOCALYPSE — AI Integration Guide

**JOBPOCALYPSE** uses **Groq** (`llama-3.1-8b-instant`) and the browser **Web Speech API** to power a live, sarcastic, voice-enabled **AI Hiring Manager** — without ever slowing down the 3D game loop or exposing API keys on the client.

---

## 1. High-Level Architecture

```text
┌────────────────────────┐      POST /api/groq       ┌──────────────────────────┐      HTTPS       ┌──────────────────────────┐
│  Browser (index.html)  │ ────────────────────────► │  Vercel Serverless Proxy │ ───────────────► │  Groq Chat Completions   │
│  src/ai-hr.js          │ ◄──────────────────────── │  api/groq.js             │ ◄─────────────── │  llama-3.1-8b-instant    │
└──────────┬─────────────┘    JSON { line / ... }    └──────────────────────────┘  GROQ_API_KEY    └──────────────────────────┘
           │
           ├──► Optional Local Dev Mode: direct Groq call via localStorage key ('jobpocalypse-groq-key')
           │
           ├──► Offline / Error Fallback: built-in corporate roasts, interview questions & heuristic grader
           │
           └──► Web Speech API (speechSynthesis): reads live taunts & interview questions out loud
```

### Files Involved
- **[api/groq.js](./api/groq.js)** — Vercel Serverless Function (`POST /api/groq`) that holds `process.env.GROQ_API_KEY` securely on the server.
- **[vercel.json](./vercel.json)** — Routes `/api/*` requests to the serverless function and serves `index.html` for everything else.
- **[src/ai-hr.js](./src/ai-hr.js)** — Client-side AI module handling proxy calls, optional local key fallback, offline fallbacks, and smoothed voice synthesis.
- **[src/engine.js](./src/engine.js)** — Fires non-blocking taunt events (`onTaunt`) during combat and triggers the Round 5 Final Interview (`onInterview`) before extraction unlocks.
- **[src/main.js](./src/main.js)** — Manages the **HR AI · LIVE** HUD banner (`#hrComm`), the interactive **Final Interview** modal (`#interview`), voice playback, and Settings controls.
- **[src/shell.html](./src/shell.html)** & **[src/theme.css](./src/theme.css)** — UI markup and styling for `#hrComm`, `#interview`, `#aiEnabled`, and `#groqKey`.

---

## 2. Core AI Features

### A. Live Spoken Trash-Talk (`mode: "taunt"`)
During gameplay, the AI Hiring Manager reacts in real time to your performance via a compact top-center banner (`#hrComm`) **and** speaks the line out loud:

| Trigger Event | When It Fires |
| --- | --- |
| `wave` | Start of Hiring Rounds 1–4 |
| `boss` | Start of Round 5 (**Hiring Manager** boss wave) |
| `headshot` | Occasional reactive roast on lethal headshots (`35%` chance) |
| `lowhp` | When **Confidence** drops below `35%` (re-arms above `70%`) |
| `pickup` | When claiming a weapon from the **Supply Crate** |
| `boss_dead` | When the **Hiring Manager** is defeated |

- **Context sent to Groq:** Current round, active weapon (`PEN PIERCER`, `STAPLER`, `NAILGUN`, `DISK SHOOTER`, `LASER RULER`), kills, headshots, and health/maxHealth.
- **Cooldown:** `14s` between regular taunts (`boss` and `boss_dead` bypass cooldown) so requests stay lightweight and punchy.
- **Non-blocking:** All calls are asynchronous with a `6.5s` `AbortController` timeout, so gameplay never drops frames waiting for the network.

### B. Interactive Round 5 Final Interview (`interview_question` & `interview_judge`)
Clearing **Hiring Round 5** (defeating the Hiring Manager and remaining threats) does **not** immediately summon the rescue helicopter. Instead, the game pauses and opens the **Final Interview** modal:

1. **Question Generation (`mode: "interview_question"`):** Groq generates a tough, sarcastic corporate interview question tailored to your run context (round, kills, headshots, weapon) and reads it out loud.
2. **Answer Grading (`mode: "interview_judge"`):** You type your answer and submit. Groq uses JSON mode (`response_format: { type: "json_object" }`) and returns:
   ```json
   {
     "verdict": "pass" | "partial" | "fail",
     "score": 0,
     "reply": "Short witty corporate response (max 18 words)"
   }
   ```
3. **Extraction Gate:**
   - **`ACCEPTED!` (`pass`):** Restores full **Confidence**, grants `+1` Weapon Power, `+500` Score, `+2` Paper Weights, and sets `game.exitOpen = true` to **launch the rescue helicopter**.
   - **`NOT CONVINCING ENOUGH` (`partial`) / `REJECTED` (`fail`):** Keeps the helicopter locked and prompts **`Try Another Question`** until you earn a passing answer.

### C. Smoothed Browser Voice Synthesis (`speakHRLine`)
- Uses `window.speechSynthesis` so you **hear** both live taunts and the Final Interview question/verdict.
- Prefers clean `Natural` / `Neural` / `Google` / Microsoft voices.
- Applies fixes for Chrome/Edge Windows audio clipping:
  - Keeps pitch near natural (`0.94` for boss, `1.0` for HR) to eliminate digital static.
  - Waits `120ms` after `synth.cancel()` before speaking a new utterance so audio buffers flush cleanly.
  - Never interrupts active speech with lower-priority taunts.
  - Retains a module-level `activeUtter` reference so garbage collection never cuts sentences off mid-word.
- Volume scales up clearly (`Math.min(1.0, volume * 1.35)`) and respects the game's mute/volume control.

---

## 3. API Proxy Contract (`POST /api/groq`)

- **Model:** `process.env.GROQ_MODEL || "llama-3.1-8b-instant"`
- **Environment Variable:** `GROQ_API_KEY` (set in Vercel → Project Settings → Environment Variables)
- **Cache Header:** `Cache-Control: no-store`
- **Input Limits:** Prompts/questions/answers are truncated server-side (`220`–`420` chars) before forwarding to Groq.

### Request / Response Modes

| Mode | Request Fields | Response (`200 OK`) |
| --- | --- | --- |
| `taunt` | `{ mode: "taunt", context }` | `{ line, live: true }` |
| `interview_question` | `{ mode: "interview_question", context }` | `{ question, live: true }` |
| `interview_judge` | `{ mode: "interview_judge", question, answer, context }` | `{ verdict, score, reply, live: true }` |

### Error Handling
- `405` — Non-`POST` request
- `400` — Invalid JSON or unknown `mode`
- `503` — `GROQ_API_KEY` not configured on the server (triggers instant client fallback)
- `502` — Upstream Groq failure (triggers instant client fallback)

---

## 4. Fallback Chain & Privacy

`src/ai-hr.js` resolves every request in order:

1. **Production (Vercel):** Calls `POST /api/groq` — your key stays strictly on the server.
2. **Local Static Server (`127.0.0.1:5500`):** If `/api/groq` returns `404`/`405` or is unreachable, uses an optional key pasted into **Settings → Groq Key (local test)**, stored only in your browser's `localStorage` under `jobpocalypse-groq-key`.
3. **Offline / Rate-Limit Fallback:** Immediately returns built-in corporate roasts, interview questions, or length-based heuristic grading (`pass` ≥ 28 chars, `partial` ≥ 10 chars, `fail` < 10 chars).

### Security Notes
- `.env` and `.env.*` are gitignored (never committed).
- Never hardcode `GROQ_API_KEY` inside `src/` or `index.html`.
- On Vercel, leave **Settings → Groq Key (local test)** blank — `/api/groq` handles authentication automatically.

---

## 5. Configuration & Local Testing

### Production (Vercel)
1. Import the repository into Vercel (`buildCommand: "npm run build"`, `outputDirectory: "."`).
2. Add Environment Variable:
   - `GROQ_API_KEY` = your Groq key
   - *(Optional)* `GROQ_MODEL` = `llama-3.1-8b-instant`
3. Deploy — the game and `/api/groq` run on the same domain automatically (e.g. `https://jobpocalypse.live`).

### Local Testing
- **With `.env` and serverless proxy:** run `npx vercel dev` and open the printed localhost URL.
- **With static Live Server (`index.html`):** open **Settings**, ensure **AI Hiring Manager** is checked, and paste a key into **Groq Key (local test)**.
- **Toggle Off:** Uncheck **Settings → AI Hiring Manager** to disable all taunts, voice lines, and AI requests.
