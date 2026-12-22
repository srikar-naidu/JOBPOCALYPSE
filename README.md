# <img src="./assets/brand/icon.svg" width="48" alt="" align="middle"> OUTBREAK — Zombie Survival

**OUTBREAK** is a standalone, offline-ready 3D first-person zombie survival shooter built with Three.js and Web Audio. Everything—3D geometry, shaders, textures, synthesized sound effects, and UI—compiles into a single portable `index.html` file that runs directly in Chrome or Edge with zero network access.

---

## Quick Start

1. Build or open `index.html` in a WebGL 2–capable browser (Chrome or Edge recommended).
2. Pick **Alpine Base** (daylight snow outpost), **Stormy Harbor** (rain-slicked night dockyard), or **Quarantine Sector** (amber-dusk ash checkpoint) from the map menu, or jump into **Practice Range** to test weapons.
3. Click **Start Game** to deploy.

---

## Survival Loop & Bosses

- **Escalating Waves:** Start Wave 1 against Shamblers. **Runners** join from Wave 2 onward, and armored **Brutes** enter on Wave 3. Between waves, a short intermission lets you reposition and visit buy stations.
- **Perks:** Clearing odd-numbered waves unlocks a choice of 3 from **9 unique perks** (use the mouse or keys `1`–`3` to pick).
- **Armored Warden:** Every 5th wave spawns the **Armored Warden** boss. Watch for its expanding red shockwave ring—sprint outside the radius or jump before impact. Defeating the Warden awards **1,000 points**.
- **Helicopter Extraction:** After Wave 5, an `H` extraction beacon opens on the radar. Hold position inside the cyan evac ring for **12 cumulative seconds** to escape. Progress is saved if you step out, or you can ignore extraction to chase a higher wave record.

---

## Checkpoints & Saves

- Starting on Wave 2, progress is automatically checkpointed to `localStorage` at the beginning of every wave (tracked separately per map).
- Closing the tab mid-wave lets you resume from the start of that wave next time.
- Dying, extracting, or starting a fresh run clears that map's active checkpoint while preserving your **Best Wave** record.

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
| `V` | Knife melee attack |
| `G` | Throw impact grenade |
| `E` | Use buy station or Mystery Box |
| `Esc` or `P` | Pause and release cursor |

**Touch Devices:** Use the left virtual thumbstick to move, drag the right side of the screen to aim, and use the on-screen action buttons (landscape mode recommended).

---

## Arsenal & Mystery Box

You deploy with the **DEAGLE** pistol and combat knife (you receive 2 grenades per wave starting on Wave 2, max 4).

- **Buy Stations (Radar Squares):**
  - **Cyan** — Refill reserve ammo (`350 pts`)
  - **Purple** — Buy **SHAWTY** shotgun (`1,050 pts`)
  - **Green** — Boost max health to 150 (`1,200 pts`)
  - **Orange** — Upgrade weapon damage up to 3 tiers (`1,600+ pts`)
- **Mystery Box (Gold `?` on Radar):** Spend **950 points** near the crate to roll a random weapon you aren't currently carrying (**VANDAL**, **SHAWTY**, **UMP**, **NEBULA**, **LOCUS**, **SHERIFF**, or the rare **AURA** plasma rifle). Claim it within **10 seconds** before the offer expires. When both weapon slots are full, the new weapon replaces the one currently in your hands.
- **Power-Ups:** Every 9th kill drops either **Max Ammo** or 15 seconds of **Insta-Kill** (does not apply to the Warden).

---

## Practice Range & Graphics Settings

- **Practice Range:** All 8 weapons are unlocked immediately with unlimited reserve ammo. Steel targets drop on hit and reset after 1.5 seconds (100 pts bullseye, 50 pts outer ring) with live accuracy tracking.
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

`npm run build` bundles everything—code, textures, 3D zombie meshes in [assets](./assets), fonts, and open-source licenses—into `index.html`.

---

## Branding & Licenses

- Brand icons and vector logos live in [assets/brand](./assets/brand) (`icon.svg`, `icon.png`, `outbreak.svg`, `outbreak.ico`).
- Zombie character mesh attributions are documented in [undead-LICENSE.txt](./assets/undead-LICENSE.txt), and third-party licenses (Three.js, Barlow Condensed) are embedded at the bottom of `index.html`.
