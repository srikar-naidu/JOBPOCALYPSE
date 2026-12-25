/**
 * JOBPOCALYPSE — Pre-recorded ElevenLabs Voice Clips (7 mHR + 7 fHR + 5 Final Boss)
 *
 * Served directly from ./assets/audio/*.mp3 (zero bloat inside index.html).
 * Uses fixed dramatic cues for key story beats (HR breach, Final Round, Boss Spawn,
 * Boss Phase 2 Rage, Game Over Rejection) and non-repeating randomized pools for
 * in-combat mocking, low health whispers, streaks, and pickups.
 */

export const CLIPS = {
  // ── Male HR (7) ───────────────────────────────────────────────────────────
  mHR1: { file: 'mHR1.mp3', tag: 'HR · MALE', line: "You really thought you'd get hired here? Nobody gets out." },
  mHR2: { file: 'mHR2.mp3', tag: 'HR · MALE', line: 'HAHAHAHA! Two years of experience? WE REQUIRE TEN!' },
  mHR3: { file: 'mHR3.mp3', tag: 'HR · MALE', line: 'Keep running, applicant. Your rejection is inevitable.' },
  mHR4: { file: 'mHR4.mp3', tag: 'HR · MALE', line: 'HA! You want a salary?! How adorable!' },
  mHR5: { file: 'mHR5.mp3', tag: 'HR · MALE', line: 'YOUR RESUME IS USELESS! GET OUT OF MY SIGHT!' },
  mHR6: { file: 'mHR6.mp3', tag: 'HR · MALE', line: "HE'S INSIDE THE HR DEPARTMENT! SOMEBODY STOP HIM!" },
  mHR7: { file: 'mHR7.mp3', tag: 'HR · FINAL ROUND', line: 'Hehehehehe... Welcome to your final round.' },

  // ── Female HR (7) ─────────────────────────────────────────────────────────
  fHR1: { file: 'fHR1.mp3', tag: 'HR · FEMALE', line: "Ohhh, you poor thing! You actually thought we'd hire you?!" },
  fHR2: { file: 'fHR2.mp3', tag: 'HR · FEMALE', line: 'Your application... has been rejected. Forever.' },
  fHR3: { file: 'fHR3.mp3', tag: 'HR · FEMALE', line: "HAHAHAHA! A degree? That's not enough, sweetheart!" },
  fHR4: { file: 'fHR4.mp3', tag: 'HR · FEMALE', line: "Don't turn around... We're right behind you." },
  fHR5: { file: 'fHR5.mp3', tag: 'HR · FEMALE', line: 'WHO APPROVED YOUR APPLICATION?! SECURITY! GET HIM!' },
  fHR6: { file: 'fHR6.mp3', tag: 'HR · ALERT', line: 'APPLICANT BREACH! LOCK DOWN THE FLOOR!' },
  fHR7: { file: 'fHR7.mp3', tag: 'HR · FEMALE', line: 'Hehehe... another rejection! Better luck next lifetime!' },

  // ── Final Boss / Hiring Manager (5) ───────────────────────────────────────
  boss_final:  { file: 'finalinterview.mp3', tag: 'HIRING MANAGER', line: 'FINAL INTERVIEW!' },
  boss_nobody: { file: 'nobodyleavesthisflooralive.mp3', tag: 'HIRING MANAGER', line: 'NOBODY LEAVES THIS FLOOR ALIVE!' },
  boss_enough: { file: 'enough.mp3', tag: 'HIRING MANAGER', line: 'ENOUGH!' },
  boss_getout: { file: 'getoutofmyoffice.mp3', tag: 'HIRING MANAGER', line: 'GET OUT OF MY OFFICE!' },
  boss_reject: { file: 'youarerejected.mp3', tag: 'HIRING MANAGER', line: 'YOU ARE REJECTED!' },
}

// Randomized pools for combat events (avoids repeating the exact same clip back-to-back).
const POOLS = {
  wave:     ['mHR1', 'fHR1', 'mHR2', 'fHR3', 'mHR4', 'fHR7'],
  headshot: ['mHR5', 'fHR2', 'fHR7', 'mHR3'],
  lowhp:    ['mHR3', 'fHR4', 'mHR1', 'fHR2'],
  pickup:   ['mHR4', 'mHR2', 'fHR3', 'fHR1'],
  streak:   ['fHR5', 'mHR5', 'mHR6', 'fHR6'],
  boss_rage:['boss_enough', 'boss_getout'],
  boss_dead:['boss_getout', 'boss_enough'],
}

const lastUsed = {}
let activeAudio = null
let queueTimer = 0

function pickFrom(poolKey) {
  const list = POOLS[poolKey] || POOLS.wave
  if (list.length === 1) return list[0]
  const prev = lastUsed[poolKey]
  const options = list.filter(id => id !== prev)
  const chosen = options[Math.floor(Math.random() * options.length)]
  lastUsed[poolKey] = chosen
  return chosen
}

/**
 * Choose the right clip for each event:
 *  - Round 3 start (HR enters): fixed fHR6 ("APPLICANT BREACH! LOCK DOWN THE FLOOR!")
 *  - Round 4 start: fixed mHR6 ("HE'S INSIDE THE HR DEPARTMENT! SOMEBODY STOP HIM!")
 *  - Round 5 start (Final Boss): fixed sequence -> boss_final, then boss_nobody (or mHR7)
 *  - Defeated / Lose screen: fixed boss_reject ("YOU ARE REJECTED!")
 *  - Boss Phase 2 PIP Rage: boss_enough / boss_getout
 *  - Everything else: non-repeating randomized pool matching the moment
 */
export function selectClip(event, wave = 1) {
  if (event === 'rejected') return { id: 'boss_reject', follow: null }
  if (event === 'boss') return { id: 'boss_final', follow: 'boss_nobody' }
  if (event === 'wave') {
    if (wave === 3) return { id: 'fHR6', follow: null }
    if (wave === 4) return { id: 'mHR6', follow: 'mHR7' }
    if (wave === 5) return { id: 'boss_final', follow: 'boss_nobody' }
    return { id: pickFrom('wave'), follow: null }
  }
  const id = pickFrom(POOLS[event] ? event : 'wave')
  return { id, follow: null }
}

export function stopVoiceClip() {
  clearTimeout(queueTimer)
  if (activeAudio) {
    try {
      activeAudio.pause()
      activeAudio.currentTime = 0
    } catch {}
    activeAudio = null
  }
}

export function playClipById(id, { muted = false, volume = 1.0, onLine } = {}) {
  const clip = CLIPS[id]
  if (!clip) return null
  if (onLine) onLine(clip.line, clip.tag)
  if (muted || volume <= 0 || typeof Audio === 'undefined') return clip
  stopVoiceClip()
  try {
    const audio = new Audio('./assets/audio/' + clip.file)
    audio.volume = Math.max(0.15, Math.min(1.0, volume))
    activeAudio = audio
    audio.play().catch(() => {})
    return audio
  } catch {
    return null
  }
}

export function playEventVoice(event, { wave = 1, muted = false, volume = 1.0, onLine } = {}) {
  const { id, follow } = selectClip(event, wave)
  const audio = playClipById(id, { muted, volume, onLine })
  if (follow && audio && typeof audio.addEventListener === 'function') {
    const playFollow = () => {
      queueTimer = setTimeout(() => {
        playClipById(follow, { muted, volume, onLine })
      }, 280)
    }
    audio.addEventListener('ended', playFollow, { once: true })
  }
  return CLIPS[id]
}
