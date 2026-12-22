# <img src="./assets/brand/icon.svg" width="48" alt="" align="middle"> JOBPOCALYPSE — Job Market Survival

**JOBPOCALYPSE** is a standalone, offline-ready 3D first-person job-market survival shooter built with Three.js and Web Audio. Everything—3D geometry, shaders, textures, synthesized sound effects, and UI—compiles into a single portable `index.html` file that runs directly in Chrome or Edge with zero network access.

You are an unemployed job seeker fighting through a dystopian corporate world overrun by Job Applications, Corporate Employees, HR Managers, and the terrifying **Hiring Manager** boss. Survive long enough to receive your **OFFER**.

---

## Quick Start

1. Build or open `index.html` in a WebGL 2–capable browser (Chrome or Edge recommended).
2. Pick **Alpine Base**, **Stormy Harbor**, or **Quarantine Sector** from the location menu, or jump into the **Target Range** to test weapons.
3. Click **Enter the Job Market** to deploy.

---

## Job Market Survival Loop

- **Hiring Rounds:** Each round sends waves of corporate threats. Round 1 is pure **Job Applications** (fast, flying paper documents). **Corporate Employees** join from Round 2. **HR Managers** (ranged document projectiles) appear from Round 4.
- **Career Boosters:** Clearing odd-numbered rounds unlocks a choice of 3 from **9 unique Career Boosters** (use mouse or keys `1`–`3` to pick).
- **Final Interview (Boss):** Every 5th round summons the **Hiring Manager** — a towering corporate executive in a power suit. Watch for the expanding red ring — sprint outside the radius or jump before the slam. Defeating the Hiring Manager awards **1,000 points**.
- **OFFER RECEIVED:** After Round 5, an extraction beacon opens on the radar. Hold position inside the cyan ring for **12 cumulative seconds** to receive your offer and escape. Progress is saved if you step out, or ignore extraction to push for a higher round record.

---

## Checkpoints & Saves

- Starting on Round 2, progress is automatically checkpointed to `localStorage` at the start of every round (tracked separately per location).
- Closing the tab mid-round lets you resume from the start of that round next time.
- Dying, escaping, or starting a fresh run clears that location's active checkpoint while preserving your **Best Round** record.

---

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move |
| `Shift` + Forward | Sprint |
| `Space` | Jump |
| Mouse | Aim / Look |
| Left Click | Fire (hold for automatic weapons) |
| Right Click | Aim down sights (zooms into VANDAL optic) |
| `R` | Reload |
| `Q` or Mouse Wheel | Switch weapon |
| `1`–`8` | Select weapon slot |
| `F` | Inspect weapon |
| `V` | Melee strike |
| `G` | Throw impact grenade |
| `E` | Use supply station or Supply Crate |
| `Esc` or `P` | Pause and release cursor |

**Touch Devices:** Use the left virtual thumbstick to move, drag the right side of the screen to aim, and use the on-screen action buttons (landscape mode recommended).

---

## Arsenal & Supply Crate

You deploy with the **DEAGLE** pistol and combat knife (you receive 2 grenades per round starting on Round 2, max 4).

- **Supply Stations (Radar Squares):**
  - **Cyan** — Restock reserve ammo (`350 pts`)
  - **Purple** — Acquire **SHAWTY** shotgun (`1,050 pts`)
  - **Green** — Boost confidence (max health) to 150 (`1,200 pts`)
  - **Orange** — Upgrade firepower up to 3 tiers (`1,600+ pts`)
- **Supply Crate (Gold `?` on Radar):** Spend **950 points** near the crate to requisition a random weapon you aren't currently carrying (**VANDAL**, **SHAWTY**, **UMP**, **NEBULA**, **LOCUS**, **SHERIFF**, or the rare **AURA** plasma rifle). Claim it within **10 seconds** before the offer expires. When both weapon slots are full, the new weapon replaces the one currently in your hands.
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
| **Resume Blast** | Grenade radius and damage +30% |

---

## Target Range & Graphics Settings

- **Target Range:** All 8 weapons are unlocked immediately with unlimited reserve ammo. Steel targets fold on hit and reset after 1.5 seconds (100 pts bullseye, 50 pts outer ring) with live accuracy tracking.
- **Optics & Quality:** Customize the **VANDAL** finish (**Graphite** or **Rose Gold**) and optic (**Match Finish**, **Magnified Scope**, or **Reflex · Red Dot**) in Settings. At **High** quality, the magnified scope renders a dedicated picture-in-picture lens view and dynamic shadows are enabled.

---

## Project Architecture (`src/`)

All source modules live in [src](./src) and bundle via [build.mjs](./build.mjs):

- **Core & Entry:** [main.js](./src/main.js), [engine.js](./src/engine.js), [checkpoints.js](./src/checkpoints.js), [shell.html](./src/shell.html), [theme.css](./src/theme.css)
- **Weapons & Combat:** [weapons.js](./src/weapons.js), [viewmodel.js](./src/viewmodel.js), [ballistics.js](./src/ballistics.js), [scope-pip.js](./src/scope-pip.js), [muzzle-fx.js](./src/muzzle-fx.js), [shockwave-fx.js](./src/shockwave-fx.js)
- **Arenas & Navigation:** [outpost.js](./src/outpost.js), [dockyard.js](./src/dockyard.js), [quarantine.js](./src/quarantine.js), [shooting-gallery.js](./src/shooting-gallery.js), [foliage.js](./src/foliage.js), [colliders.js](./src/colliders.js), [pathfinding.js](./src/pathfinding.js)
- **Entities & Systems:** [infected.js](./src/infected.js), [juggernaut.js](./src/juggernaut.js), [evac-chopper.js](./src/evac-chopper.js), [loot-box.js](./src/loot-box.js), [supply-crate.js](./src/supply-crate.js), [synth-audio.js](./src/synth-audio.js)

### Build Commands

```sh
npm ci
npm run build
```

`npm run build` bundles everything—code, textures, 3D character meshes in [assets](./assets), fonts, and open-source licenses—into `index.html`.

---

## Branding & Licenses

- Brand icons and vector logos live in [assets/brand](./assets/brand) (`icon.svg`, `icon.png`, `outbreak.svg`, `outbreak.ico`).
- Character mesh attributions are documented in [undead-LICENSE.txt](./assets/undead-LICENSE.txt), and third-party licenses (Three.js, Barlow Condensed) are embedded at the bottom of `index.html`.
