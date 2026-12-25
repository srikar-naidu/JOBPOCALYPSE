/**
 * JOBPOCALYPSE — Client AI Hiring Manager (Groq)
 *
 * 1. Tries Vercel serverless proxy POST /api/groq (zero key exposed in browser).
 * 2. If unavailable locally (e.g. 127.0.0.1:5500) AND user saved a local test key
 *    in Settings (localStorage 'jobpocalypse-groq-key'), calls Groq directly.
 * 3. Always falls back gracefully to built-in corporate lines if offline / rate-limited.
 */
const KEY_STORAGE = 'jobpocalypse-groq-key'
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const MODEL = 'llama-3.1-8b-instant'

const SYSTEM_TAUNT = `You are the ruthless, brutally sarcastic AI Hiring Manager inside JOBPOCALYPSE, a chaotic office survival FPS where desperate job applicants battle giant flying rejection letters, coworkers, HR managers, and the Hiring Manager boss.
Output ONLY a single savage, devastatingly funny corporate-roast trash-talk line (max 16 words, no quotes, no hashtags, no emojis). Mock their GPA, empty LinkedIn, aim, health, unpaid-intern vibes, resume gaps, or weapon choice mercilessly.`

const SYSTEM_QUESTION = `You are the sarcastic AI Hiring Manager conducting the Final Interview in JOBPOCALYPSE.
Ask ONE sharp, funny, tough corporate interview question (max 22 words, no quotes, no preamble).`

const SYSTEM_LETTER = `You are the ruthless, witty Human Resources department of JOBPOCALYPSE.
Write a short 2-sentence corporate letter (max 34 words, no quotes, no sign-off, no emojis) either accepting or brutally rejecting the candidate based on their run stats.`

const SYSTEM_JUDGE = `You are the sarcastic AI Hiring Manager in JOBPOCALYPSE grading the player's job interview answer.
Respond ONLY with valid JSON: {"verdict":"pass"|"partial"|"fail","score":0-100,"reply":"max 18 words witty corporate response"}.`

const FALLBACK_TAUNTS = {
  wave: [
    'We reviewed your application and immediately laughed in the conference room.',
    'Another hiring round? Even your unpaid internship just blocked your number.',
    'Per my last email, please stop embarrassing yourself and log off.',
    'We are going with a candidate who actually survives entry-level roles.',
    'Your resume has more gaps than your defensive strategy.',
  ],
  headshot: [
    'Cute headshot. Still rejected for lacking twelve years of entry-level experience.',
    'Sharp aim, tragic LinkedIn profile. Do not follow up.',
    'Impressive shot — still going with the CEO nephew instead.',
  ],
  lowhp: [
    'Your health bar is collapsing faster than your career prospects.',
    'One more hit and we archive your resume straight into the shredder.',
    'Pathetic stamina. You would never survive a 9-to-5 with us.',
  ],
  pickup: [
    'Stealing office supplies already? Classic probationary-period desperation.',
    'Bold weapon choice for someone begging for minimum wage.',
    'Expense report denied. That gadget costs more than your signing bonus.',
  ],
  boss: [
    'Final Interview starts now. Smile — I am rejecting you in person.',
    'Welcome to my office. Your confidence ends on this carpet.',
  ],
  boss_dead: [
    'Fine, you beat me. Pass my interview or you never leave this building.',
    'Cute tantrum. Now convince me why you deserve that helicopter.',
  ],
  streak: [
    'Slow down, HR cannot shred applications this fast.',
    'Look at you conducting unauthorized mass layoffs.',
    'Impressive killstreak — still no dental coverage.',
  ],
  boss_rage: [
    'Enough games. Putting you on a Performance Improvement Plan immediately.',
    'Phase two starts now. Overtime is mandatory and unpaid.',
  ],
}

const FALLBACK_QUESTIONS = [
  'Why should we hire you when you just stapled half the HR department?',
  'Explain this 5-round gap in your resume without mentioning flying rejection letters.',
  'Where do you see yourself in five minutes? Be honest.',
  'Describe your greatest weakness, besides dodging giant A4 paper.',
]

const pick = arr => arr[Math.floor(Math.random() * arr.length)]

export function getLocalKey() {
  try {
    return (localStorage.getItem(KEY_STORAGE) || '').trim()
  } catch {
    return ''
  }
}

export function setLocalKey(val) {
  try {
    const clean = (val || '').trim()
    if (clean) localStorage.setItem(KEY_STORAGE, clean)
    else localStorage.removeItem(KEY_STORAGE)
  } catch {}
}

let proxyFailed = false

async function fetchWithTimeout(url, opts, ms = 6500) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function callBackend(payload) {
  if (proxyFailed && location.hostname === '127.0.0.1') return null
  try {
    const res = await fetchWithTimeout('/api/groq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (res.status === 404 || res.status === 405) {
      proxyFailed = true
      return null
    }
    if (!res.ok) return null
    return await res.json()
  } catch {
    if (location.hostname === '127.0.0.1') proxyFailed = true
    return null
  }
}

async function callDirect(system, user, maxTokens = 70, temperature = 0.9, jsonMode = false) {
  const key = getLocalKey()
  if (!key) return null
  try {
    const body = {
      model: MODEL,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: maxTokens,
      temperature,
    }
    if (jsonMode) body.response_format = { type: 'json_object' }
    const res = await fetchWithTimeout(GROQ_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) return null
    const data = await res.json()
    return (data.choices?.[0]?.message?.content || '').trim()
  } catch {
    return null
  }
}

let activeUtter = null
let speakTimer = 0

export function speakHRLine(text, { muted = false, volume = 0.8, boss = false } = {}) {
  if (muted || volume <= 0 || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    const synth = window.speechSynthesis
    // Never interrupt an already-playing taunt with a lower-priority one.
    if (!boss && synth.speaking) return
    clearTimeout(speakTimer)
    const startSpeech = () => {
      try {
        const utter = new SpeechSynthesisUtterance(text)
        activeUtter = utter // Prevent Chrome GC from clipping speech mid-sentence
        const voices = synth.getVoices() || []
        const preferred =
          voices.find(v => /en/i.test(v.lang) && /natural|neural|online/i.test(v.name)) ||
          voices.find(v => /en/i.test(v.lang) && /google|microsoft (guy|david|mark|aria|jenny)/i.test(v.name)) ||
          voices.find(v => /en/i.test(v.lang))
        if (preferred) utter.voice = preferred
        // Keep pitch near 1.0 to avoid Windows SAPI/Edge digital static distortion.
        utter.rate = boss ? 0.96 : 1.02
        utter.pitch = boss ? 0.94 : 1.0
        // Full clear volume so HR/boss mocking cuts cleanly through gunfire.
        utter.volume = Math.max(0.2, Math.min(1.0, volume * 1.35))
        utter.onend = utter.onerror = () => {
          if (activeUtter === utter) activeUtter = null
        }
        synth.speak(utter)
      } catch {}
    }
    if (synth.speaking || synth.pending) {
      synth.cancel()
      // Wait briefly after cancel() so Chrome/Edge flushes its audio buffer cleanly.
      speakTimer = setTimeout(startSpeech, 120)
    } else {
      startSpeech()
    }
  } catch {}
}

export function stopHRSpeech() {
  try {
    clearTimeout(speakTimer)
    activeUtter = null
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  } catch {}
}

export async function generateEndingLetter(info = {}) {
  const outcome = info.escaped ? 'ACCEPTED (escaped Round 5 and passed Final Interview)' : 'REJECTED (died in combat)'
  const context = `Outcome: ${outcome}. Round: ${info.wave || 1}. Eliminations: ${info.kills || 0}. Headshots: ${info.heads || 0}. Arena: ${info.arena || 'Abandoned Office'}.`
  const viaProxy = await callBackend({ mode: 'letter', context })
  if (viaProxy?.letter) return viaProxy.letter
  const direct = await callDirect(SYSTEM_LETTER, context, 85, 0.9, false)
  if (direct) return direct.replace(/^["']|["']$/g, '').trim()
  return info.escaped
    ? `Congratulations on surviving ${info.kills || 0} rejections with ${info.heads || 0} headshots. Welcome aboard — your unpaid overtime starts Monday.`
    : `After reviewing your performance across Round ${info.wave || 1} (${info.kills || 0} eliminations), we have decided to move forward with candidates who survived.`
}

export async function generateTaunt(event, info = {}) {
  const context = `Event: ${event}. Round: ${info.wave || 1}. Weapon: ${info.weapon || 'PEN PIERCER'}. Kills: ${info.kills || 0}. Headshots: ${info.heads || 0}. Health: ${Math.round(info.health || 100)}/${info.maxHealth || 100}.`
  const viaProxy = await callBackend({ mode: 'taunt', context })
  if (viaProxy?.line) return { line: viaProxy.line, live: true }
  const direct = await callDirect(SYSTEM_TAUNT, context, 48, 0.95, false)
  if (direct) return { line: direct.replace(/^["']|["']$/g, '').trim(), live: true }
  return { line: pick(FALLBACK_TAUNTS[event] || FALLBACK_TAUNTS.wave), live: false }
}

export async function generateInterviewQuestion(info = {}) {
  const context = `Round 5 Final Interview. Kills: ${info.kills || 0}. Headshots: ${info.heads || 0}. Weapon: ${info.weapon || 'PEN PIERCER'}.`
  const viaProxy = await callBackend({ mode: 'interview_question', context })
  if (viaProxy?.question) return { question: viaProxy.question, live: true }
  const direct = await callDirect(SYSTEM_QUESTION, context, 65, 0.9, false)
  if (direct) return { question: direct.replace(/^["']|["']$/g, '').trim(), live: true }
  return { question: pick(FALLBACK_QUESTIONS), live: false }
}

export async function judgeInterviewAnswer(question, answer, info = {}) {
  const cleanAnswer = String(answer || '').trim()
  const context = `Round ${info.wave || 5}, Kills: ${info.kills || 0}, Weapon: ${info.weapon || 'PEN PIERCER'}.`
  const viaProxy = await callBackend({ mode: 'interview_judge', question, answer: cleanAnswer, context })
  if (viaProxy?.verdict && viaProxy?.reply) return { ...viaProxy, live: true }
  const raw = await callDirect(
    SYSTEM_JUDGE,
    `Question: ${question}\nCandidate Answer: ${cleanAnswer}\nRun Context: ${context}`,
    110,
    0.75,
    true
  )
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      return {
        verdict: ['pass', 'partial', 'fail'].includes(parsed.verdict) ? parsed.verdict : 'partial',
        score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 50))),
        reply: String(parsed.reply || 'Interesting answer. Noted in your file.').slice(0, 160),
        live: true,
      }
    } catch {}
  }
  // Offline heuristic grading fallback
  const len = cleanAnswer.length
  if (len >= 28) {
    return {
      verdict: 'pass',
      score: 84,
      reply: 'Impressive spin. Approved for combat synergy bonus.',
      live: false,
    }
  }
  if (len >= 10) {
    return {
      verdict: 'partial',
      score: 58,
      reply: 'Acceptable corporate buzzwords. Minor stipend granted.',
      live: false,
    }
  }
  return {
    verdict: 'fail',
    score: 22,
    reply: 'Too brief. Confidence docked pending review.',
    live: false,
  }
}
