/**
 * JOBPOCALYPSE — Vercel Serverless Groq AI Proxy (/api/groq)
 *
 * Set GROQ_API_KEY in Vercel → Project Settings → Environment Variables.
 * Never commit your API key to this repository.
 */
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const MODEL = process.env.GROQ_MODEL || 'llama-3.1-8b-instant'

const SYSTEM_TAUNT = `You are the ruthless, brutally sarcastic AI Hiring Manager inside JOBPOCALYPSE, a chaotic office survival FPS where desperate job applicants battle giant flying rejection letters, coworkers, HR managers, and the Hiring Manager boss.
Output ONLY a single savage, devastatingly funny corporate-roast trash-talk line (max 16 words, no quotes, no hashtags, no emojis). Mock their GPA, empty LinkedIn, aim, health, unpaid-intern vibes, resume gaps, or weapon choice mercilessly.`

const SYSTEM_QUESTION = `You are the sarcastic AI Hiring Manager conducting the Final Interview in JOBPOCALYPSE.
Ask ONE sharp, funny, tough corporate interview question (max 22 words, no quotes, no preamble).`

const SYSTEM_LETTER = `You are the ruthless, witty Human Resources department of JOBPOCALYPSE.
Write a short 2-sentence corporate letter (max 34 words, no quotes, no sign-off, no emojis) either accepting the survivor who beat Round 5 or brutally rejecting the one who died, referencing their stats.`

const SYSTEM_REVIEW = `You are the ruthless, sarcastic HR Director in JOBPOCALYPSE reviewing the player after a wave.
Respond ONLY with valid JSON:
{"grade":"A+"|"A"|"B+"|"B"|"C"|"D"|"F","review":"max 16 words witty roast citing their stats","modifier":"speed_surge"|"tank_wave"|"giant_bias"|"supply_drop"|"bonus_payout"|"coffee_break"}
Pick difficulty modifiers (speed_surge, tank_wave, giant_bias) when the player is doing well, and relief modifiers (supply_drop, bonus_payout, coffee_break) when low on health.`

const SYSTEM_JUDGE = `You are the sarcastic AI Hiring Manager in JOBPOCALYPSE grading the player's job interview answer.
Respond ONLY with valid JSON: {"verdict":"pass"|"partial"|"fail","score":0-100,"reply":"max 18 words witty corporate response"}.
Be fair: clever, confident, or funny answers get "pass" (70-100); mediocre answers get "partial" (40-69); blank, lazy, or terrible answers get "fail" (0-39).`

async function callGroq(apiKey, system, user, maxTokens = 80, temperature = 0.9, jsonMode = false) {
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

  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Groq ${res.status}: ${text.slice(0, 160)}`)
  }
  const data = await res.json()
  return (data.choices?.[0]?.message?.content || '').trim()
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) {
    return res.status(503).json({ error: 'GROQ_API_KEY not configured on server' })
  }

  let payload = req.body
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload)
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' })
    }
  }
  const { mode, context = '', question = '', answer = '' } = payload || {}

  try {
    if (mode === 'taunt') {
      const prompt = String(context).slice(0, 320)
      const line = await callGroq(apiKey, SYSTEM_TAUNT, prompt, 50, 0.95, false)
      return res.status(200).json({ line: line.replace(/^["']|["']$/g, '').trim(), live: true })
    }

    if (mode === 'letter') {
      const prompt = String(context).slice(0, 320)
      const letter = await callGroq(apiKey, SYSTEM_LETTER, prompt, 85, 0.9, false)
      return res.status(200).json({ letter: letter.replace(/^["']|["']$/g, '').trim(), live: true })
    }

    if (mode === 'review') {
      const prompt = String(context).slice(0, 320)
      const raw = await callGroq(apiKey, SYSTEM_REVIEW, prompt, 110, 0.85, true)
      const parsed = JSON.parse(raw)
      const validMods = ['speed_surge', 'tank_wave', 'giant_bias', 'supply_drop', 'bonus_payout', 'coffee_break']
      const grade = ['A+', 'A', 'B+', 'B', 'C', 'D', 'F'].includes(parsed.grade) ? parsed.grade : 'B'
      const modifier = validMods.includes(parsed.modifier) ? parsed.modifier : 'speed_surge'
      const review = String(parsed.review || 'Performance noted. Raising expectations accordingly.').slice(0, 140)
      return res.status(200).json({ grade, review, modifier, live: true })
    }

    if (mode === 'interview_question') {
      const prompt = String(context).slice(0, 320) || 'Start the Round 5 Final Interview.'
      const q = await callGroq(apiKey, SYSTEM_QUESTION, prompt, 65, 0.9, false)
      return res.status(200).json({ question: q.replace(/^["']|["']$/g, '').trim(), live: true })
    }

    if (mode === 'interview_judge') {
      const q = String(question).slice(0, 260)
      const a = String(answer).slice(0, 420)
      const ctx = String(context).slice(0, 220)
      const raw = await callGroq(
        apiKey,
        SYSTEM_JUDGE,
        `Question: ${q}\nCandidate Answer: ${a}\nRun Context: ${ctx}`,
        110,
        0.75,
        true
      )
      const parsed = JSON.parse(raw)
      const verdict = ['pass', 'partial', 'fail'].includes(parsed.verdict) ? parsed.verdict : 'partial'
      const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 50)))
      const reply = String(parsed.reply || 'We will keep your resume on file.').slice(0, 160)
      return res.status(200).json({ verdict, score, reply, live: true })
    }

    return res.status(400).json({ error: 'Unknown mode' })
  } catch (err) {
    console.error('[api/groq]', err)
    return res.status(502).json({ error: 'AI request failed' })
  }
}
