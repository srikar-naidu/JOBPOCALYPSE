# <img src="./assets/brand/icon.svg" width="48" alt="" align="middle"> JOBPOCALYPSE — Job Market Survival

**JOBPOCALYPSE** is a 3D first-person job-market survival shooter built with Three.js, Web Audio, Web Speech API, and **Groq AI** (`llama-3.1-8b-instant`). Fight through an abandoned open-plan office overrun by flying Job Applications, Corporate Employees, HR Managers, and the **Hiring Manager** boss — then pass a **live AI Final Interview** to call the rescue helicopter and claim **`OFFER RECEIVED`**.

- **Play Live:** [https://jobpocalypse.live](https://jobpocalypse.live)
- **Source Code:** [https://github.com/srikar-naidu/JOBPOCALYPSE](https://github.com/srikar-naidu/JOBPOCALYPSE)

---

## Quick Start

1. Play live at [jobpocalypse.live](https://jobpocalypse.live), or build locally and open `index.html` in Chrome or Edge (WebGL 2 required).
2. Pick **Abandoned Office**, **Hiring Freeze**, or **Night Shift** from the location menu — or jump into the **Target Range (Resume Accuracy Drill)** to test all 5 weapons.
3. Click **Enter the Job Market** (or **Continue Round X** / **Start Fresh** if you have a saved run).

---

## Job Market Survival Loop

- **Hiring Rounds (Win at Round 5):**
  - **Round 1:** 10 **Job Applications** + 2 **Corporate Employees**
  - **Round 2:** 14 **Job Applications** + 3 **Corporate Employees**
  - **Round 3:** 18 **Job Applications** + 4 **Corporate Employees** + 1 **HR Manager** *(ranged document projectiles)*
  - **Round 4:** 22 **Job Applications** + 5 **Corporate Employees** + 2 **HR Managers**
  - **Round 5 *(Final Interview)*:** **Hiring Manager** boss (`2,600` HP) + 26 giant **Job Applications** (`~2.2×` scale) + 6 **Corporate Employees** + 2 **HR Managers**
  - Flying **Job Applications** grow larger, faster, and deadlier each round.
- **Career Boosters:** Clearing odd-numbered rounds unlocks a choice of 3 from **9 unique Career Boosters** (click or press `1`–`3`).
- **Voice & AI Hiring Manager:**
  - **27 Pre-recorded ElevenLabs Voice Clips** (`11` Male HR, `11` Female HR, `5` Final Boss) served from `assets/audio/` with fixed dramatic cues (Round 3 HR breach, Round 4 warning, Round 5 boss intro, Phase 2 rage, game over rejection) and randomized combat pools with a **5-clip global no-repeat cooldown** and fast `6.5s` dialogue interval.
  - **AI Post-Round Performance Review & Adaptive Wave Modifiers (Groq `llama-3.1-8b-instant`):** After clearing each wave, Groq grades your combat performance (`A+`–`F`), writes a sarcastic 1-line review (shown on the Career Booster screen and HUD), and dynamically applies a twist for the next wave (`DEADLINE RUSH`, `HEAVY WORKLOAD`, `EXTRA PAPERWORK`, `SUPPLY DROP`, `BONUS PAYOUT`, or `COFFEE BREAK`).
  - **Interactive Final Interview (18+ Question Archetypes):** Defeating Round 5 triggers the **Final Interview** **before** the helicopter arrives. Groq rotates across 18 distinct corporate interview topics and grades your typed answer in structured JSON mode:
    - **`ACCEPTED!` (`pass`):** Full Confidence, `+1` Weapon Power, `+500` Score, `+2` Paper Weights, and **unlocks the rescue helicopter**.
    - **Hold the evac ring for 12 cumulative seconds** to escape and win **`OFFER RECEIVED`**.
    - If your answer isn't convincing enough (`partial` / `fail`), the helicopter stays locked until you try another question and pass.
  - **AI Ending Letter on `FORM HR-404`:** Beneath the slamming **`ACCEPTED`** / **`REJECTED`** rubber stamp, Groq generates a personalized 2-sentence corporate letter citing your actual run stats.

---

## Checkpoints & Saves

- Starting on Round 2, progress is automatically saved to `localStorage` (`jobpocalypse-run-v1-*`) per map.
- When a save exists, the main menu offers both **Continue Round X** and **Start Fresh**.
- Dying, escaping, or starting fresh clears that location's active checkpoint while preserving your **Best Round** record.

---

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move |
| `Shift` + Forward | Sprint |
| `Space` | Jump |
| Mouse | Aim / Look |
| Left Click | Fire (hold for automatic weapons) |
| Right Click | Aim down sights |
| `R` | Reload |
| `Q` or Mouse Wheel | Switch weapon |
| `1`–`5` | Select weapon slot |
| `F` | Inspect weapon |
| `V` | Melee strike |
| `G` | Throw **Paper Weight** |
| `E` | Use supply station or Supply Crate |
| `Esc` or `P` | Pause and release cursor |

**Touch Devices:** Use the left virtual thumbstick to move, drag the right side of the screen to aim, and use the on-screen action buttons (landscape mode recommended).

---

## Office Arsenal & Supply Crate

You deploy with the **Pen Piercer** and combat knife, and receive 2 **Paper Weights** per round starting on Round 2 (max 4).

| Weapon | ID | Mag / Reserve | Damage | Fire Delay | Description |
| --- | --- | --- | --- | --- | --- |
| **Pen Piercer** *(Starter)* | `pen` | 10 / 40 | 62 | 0.22s | Dark gunmetal dart pen with gold collar, emerald safety catch, and crisp precision fire |
| **Stapler** *(Shotgun)* | `stapler` | 2 / 16 | 38 × 8 pellets | 0.36s | Double-barrel SWINGLINE coach gun (wide spread, short range `12.5m`, reloads after 2 shots) with perforated steel heat shields, exposed chrome staple trays, brass hinges, and walnut stock |
| **Nailgun** *(Wall Buy / Box)* | `nailgun` | 32 / 96 | 22 | 0.072s | 6-barrel spinning rotary pneumatic minigun nailer with transparent coil-nail drum, belt feed, analog brass pressure gauge, and braided air hoses |
| **Disk Shooter** | `laptop` | 6 / 18 | 145 × 3 burst | 0.56s | Ruggedized olive-drab cyber-deck laptop that launches spinning glowing amber optical data disks |
| **Laser Ruler** *(Sniper)* | `ruler` | 4 / 16 | 320 | 0.92s | Etched aluminum architect's ruler rail sniper with brass protractor, telescopic optic, and crimson laser beam |
| **Paper Weight** *(Grenade)* | — | 2 / round (max 4) | Blast | — | Heavy cast-iron and brass desk paperweight thrown with `G` |

- **Supply Stations (Radar Squares):**
  - **Cyan** — Restock reserve ammo (`350 pts`)
  - **Purple** — Acquire **Nailgun** (`1,050 pts`)
  - **Green** — Boost confidence (max health) to 150 (`1,200 pts`)
  - **Orange** — Upgrade firepower up to 3 tiers (`1,600+ pts`)
- **Supply Crate (Gold `?` on Radar):** Spend **950 points** to roll a random weapon you aren't carrying (**Stapler**, **Nailgun**, **Disk Shooter**, or **Laser Ruler**). Claim it within **10 seconds**; if both slots are full, it replaces the weapon currently in your hands.
- **Power-Ups:** Every 9th elimination drops either **Ammo Restock** or 15 seconds of **Instant Rejection** mode (does not apply to the Hiring Manager).

---

## Career Boosters

Unlock one of 9 Career Boosters at the end of odd-numbered rounds:

| Booster | Effect |
| --- | --- |
| **LinkedIn Surge** | Every 4th hit chains rejection to 2 nearby applicants |
| **Networking Drain** | Each elimination restores 6 confidence |
| **Fast-Track** | Reload and swap 35% faster |
| **Corporate Armour** | Incoming damage reduced 25% |
| **Sharpshooter** | Lethal headshots refund 2 rounds to magazine |
| **Power Walk** | Movement +18%, jump height +25% |
| **Hiring Freeze** | Bullets slow regular applicants for 2s |
| **Second Interview** | Once per run, survive a lethal blow at full confidence |
| **Resume Blast** | Paper Weight blast radius and damage +30% |

---

## Target Range (Resume Accuracy Drill)

- All 5 office weapons (**Pen Piercer**, **Stapler**, **Nailgun**, **Disk Shooter**, and **Laser Ruler**) are unlocked immediately with unlimited reserve ammo.
- Shoot clipped **Job Application**, **Curriculum Vitae**, and **Cover Letter** targets stamped **`REJECTED`**, **`GHOSTED`**, and **`DENIED`** — aim for the diagonal red stamp for bullseye bonus points.

---

## Project Architecture

All source modules live in [src](./src) and bundle via [build.mjs](./build.mjs):

- **Core & Entry:** [main.js](./src/main.js), [engine.js](./src/engine.js), [checkpoints.js](./src/checkpoints.js), [shell.html](./src/shell.html), [theme.css](./src/theme.css)
- **AI & Serverless:** [ai-hr.js](./src/ai-hr.js), [api/groq.js](./api/groq.js), [vercel.json](./vercel.json)
- **Weapons & Combat:** [weapons.js](./src/weapons.js), [office-weapons.js](./src/office-weapons.js), [viewmodel.js](./src/viewmodel.js), [ballistics.js](./src/ballistics.js), [scope-pip.js](./src/scope-pip.js), [muzzle-fx.js](./src/muzzle-fx.js), [shockwave-fx.js](./src/shockwave-fx.js)
- **Arenas & Navigation:** [office.js](./src/office.js), [outpost.js](./src/outpost.js), [dockyard.js](./src/dockyard.js), [shooting-gallery.js](./src/shooting-gallery.js), [foliage.js](./src/foliage.js), [colliders.js](./src/colliders.js), [pathfinding.js](./src/pathfinding.js)
- **Entities & Systems:** [infected.js](./src/infected.js), [juggernaut.js](./src/juggernaut.js), [evac-chopper.js](./src/evac-chopper.js), [loot-box.js](./src/loot-box.js), [supply-crate.js](./src/supply-crate.js), [synth-audio.js](./src/synth-audio.js)

### Build & Deploy

```sh
npm ci
npm run build
```

For Vercel deployment, add `GROQ_API_KEY` in **Project Settings → Environment Variables**. For local testing on a static server, paste a key in **Settings → Groq Key (local test)** (never commit `.env` or API keys).

---

## Branding & Licenses

- Brand icons and vector logos live in [assets/brand](./assets/brand) (`icon.svg`, `icon.png`, `jobpocalypse.svg`, `jobpocalypse.ico`).
- Character mesh attributions are documented in [undead-LICENSE.txt](./assets/undead-LICENSE.txt), and third-party licenses (Three.js, Barlow Condensed) are embedded at the bottom of `index.html`.
