import { Game } from './engine.js'
import { Sound } from './synth-audio.js'
import { arenas, checkpoint, readCheckpoint, perks, fa } from './checkpoints.js'
import {
  getLocalKey,
  setLocalKey,
  generateEndingLetter,
  generatePerformanceReview,
  generateInterviewQuestion,
  judgeInterviewAnswer,
  speakHRLine,
  stopHRSpeech,
} from './ai-hr.js'
import { playEventVoice, playClipById, stopVoiceClip } from './voice-clips.js'
import { IntroCinematic } from './intro.js'

const $ = id => document.getElementById(id)
const audio = new Sound()
const coarse = matchMedia('(pointer:coarse)').matches
const input = {
  keys: new Set(),
  side: 0,
  forward: 0,
  dx: 0,
  dy: 0,
  aim: false,
  fire: false,
  tap: false,
  touch: coarse,
}
const opts = {
  quality: coarse ? 0 : 1,
  sensitivity: 100,
  gain: 70,
  angle: 71,
  finish: 'graphite',
  optic: 'auto',
  shake: true,
  ai: true,
  muted: false,
  best: 0,
  arena: 'office',
  records: {},
}
try {
  Object.assign(opts, JSON.parse(localStorage.getItem('jobpocalypse-v1') || '{}'))
} catch {}
if (!Object.hasOwn(arenas, opts.arena)) opts.arena = 'office'
opts.records.alpine ??= opts.best
opts.records.office ??= 0
const save = () => {
  try {
    localStorage.setItem('jobpocalypse-v1', JSON.stringify(opts))
  } catch {}
}
let state = 'menu',
  game = null,
  panel = '',
  lastTime = 0,
  locked = false,
  zooming = false,
  mouseFallback = false
const titles = {
  pause: 'JOB HUNT PAUSED',
  help: 'Survival Guide',
  settings: 'Settings',
  results: 'APPLICATION REJECTED',
  error: 'Unable to Launch',
  maps: 'Select Location',
  rewards: 'Choose a Career Booster',
  interview: 'FINAL INTERVIEW',
  confirm: 'New Run',
}
function refreshMenu() {
  const saved = readCheckpoint(opts.arena)
  $('start').querySelector('span').textContent = saved ? 'Continue Round ' + fa(saved.wave) : 'Enter the Job Market'
  $('mapSelect').querySelector('span').textContent = arenas[opts.arena]
  $('fresh').hidden = !saved
  $('freshMenu').hidden = !saved
  for (const button of document.querySelectorAll('[data-arena]')) {
    const arena = button.dataset.arena,
      run = readCheckpoint(arena)
    button.setAttribute('aria-pressed', String(opts.arena === arena))
    button.querySelector('small').textContent = run
      ? 'Saved: Round ' + fa(run.wave)
      : opts.records[arena]
        ? 'Best: Round ' + fa(opts.records[arena])
        : arena === 'harbor'
          ? 'Night  /  Rain'
          : arena === 'office'
            ? 'Overcast  /  Abandoned'
            : 'Day  /  Snow'
  }
}
refreshMenu()
const intro = new IntroCinematic(() => {
  lastTime = performance.now()
})
$('replayIntro').onclick = () => {
  dialog('')
  intro.start()
}
// Play the 60s horror opening cinematic once on fresh launch (skip anytime with SKIP INTRO / Esc).
if (!sessionStorage.getItem('jobpocalypse-intro-seen')) {
  sessionStorage.setItem('jobpocalypse-intro-seen', '1')
  intro.start()
}
$('mapSelect').onclick = () => {
  refreshMenu()
  dialog('maps')
}
for (const button of document.querySelectorAll('[data-arena]'))
  button.onclick = () => {
    opts.arena = button.dataset.arena
    save()
    refreshMenu()
    dialog('')
  }
$('fresh').onclick = () => dialog('confirm')
$('freshMenu').onclick = () => dialog('confirm')
$('practice').onclick = () => start(false, true)
$('newRun').onclick = () => start(true)
const view = $('view')
const choose = (button, icon, label) => {
  $(button)
    .querySelector('use')
    .setAttribute('href', '#' + icon)
  $(button).setAttribute('aria-label', label)
  $(button).title = label
}
function volume() {
  const off = opts.muted || opts.gain === 0
  audio.volume(off ? 0 : opts.gain / 100)
  choose('volume', off ? 'silent' : 'loud', off ? 'Unmute Audio' : 'Mute Audio')
}
volume()
$('volume').onclick = () => {
  if (!opts.gain) {
    opts.gain = 65
    $('gain').value = 65
    opts.muted = false
  } else opts.muted = !opts.muted
  volume()
  save()
}
if (!document.fullscreenEnabled) $('full').hidden = true
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {}
}
document.addEventListener('fullscreenchange', () =>
  document.fullscreenElement
    ? choose('full', 'shrink', 'Exit Fullscreen')
    : choose('full', 'expand', 'Fullscreen')
)
for (const id of ['finish', 'optic']) {
  $(id).value = opts[id]
  $(id).onchange = () => {
    opts[id] = $(id).value
    save()
  }
}
for (const id of ['sensitivity', 'quality', 'gain', 'angle', 'shake']) {
  const prop = id === 'shake' ? 'checked' : 'value'
  $(id)[prop] = opts[id]
  $(id).oninput = () => {
    opts[id] = id === 'shake' ? $(id).checked : Number($(id).value)
    if (id === 'gain') {
      opts.muted = false
      volume()
    }
    if (id === 'quality' && game?.armed) game.resize()
    save()
  }
}
$('aiEnabled').checked = opts.ai !== false
$('aiEnabled').oninput = () => {
  opts.ai = $('aiEnabled').checked
  save()
}
$('groqKey').value = getLocalKey()
$('groqKey').oninput = () => setLocalKey($('groqKey').value)

let commTimer = 0
function showHRComm(line, tag = 'HR COMMS') {
  if (!line || state !== 'playing') return
  $('hrTag').textContent = tag
  $('hrText').textContent = line
  $('hrComm').hidden = false
  clearTimeout(commTimer)
  commTimer = setTimeout(() => {
    $('hrComm').hidden = true
  }, 5600)
}
function handleTaunt(event, info) {
  if (opts.ai === false) return
  playEventVoice(event, {
    wave: info?.wave || 1,
    muted: opts.muted || opts.gain === 0,
    volume: 1.0,
    onLine: (line, tag) => showHRComm(line, tag),
  })
}
let pendingReview = null
async function handleReview(info) {
  if (opts.ai === false) return
  pendingReview = null
  const pr = $('perfReview')
  if (pr) pr.hidden = true
  try {
    const res = await generatePerformanceReview(info)
    pendingReview = res
    if (game) game.applyModifier(res.modifier)
    if (pr) {
      $('prGrade').textContent = res.grade
      $('prText').textContent = res.review
      $('prMod').textContent = res.label
      pr.hidden = false
    }
    if (state === 'playing') {
      showHRComm('[' + res.grade + '] ' + res.review + ' — ' + res.label, 'HR REVIEW')
    }
  } catch {}
}

let activeQuestion = ''
function loadInterviewQuestion(g) {
  $('ivResult').hidden = true
  $('ivAnswer').value = ''
  $('ivAnswer').disabled = false
  $('ivSubmit').hidden = false
  $('ivSubmit').disabled = false
  $('ivSkip').hidden = true
  $('ivContinue').hidden = true
  $('ivSource').textContent = 'CONNECTING TO HIRING MANAGER…'
  $('ivQuestion').textContent = 'Reviewing your resume before approving extraction…'
  const info = {
    wave: g.wave,
    kills: g.kills,
    heads: g.heads,
    weapon: g.gun,
  }
  generateInterviewQuestion(info).then(({ question, live }) => {
    activeQuestion = question
    $('ivSource').textContent = live ? 'LIVE · GROQ AI — PASS TO CALL HELICOPTER' : 'FINAL INTERVIEW — PASS TO CALL HELICOPTER'
    $('ivQuestion').textContent = question
    speakHRLine(question, {
      muted: opts.muted || opts.gain === 0,
      volume: (opts.gain || 70) / 100,
      boss: true,
    })
    $('ivAnswer').focus()
  })
}
function openInterview(g) {
  if (state !== 'playing') return
  state = 'interview'
  release()
  audio.pause(true)
  $('hrComm').hidden = true
  dialog('interview')
  loadInterviewQuestion(g)
}
function closeInterview() {
  if (state !== 'interview') return
  stopHRSpeech()
  state = 'playing'
  audio.start()
  dialog('')
  capture()
  lastTime = performance.now()
}
$('ivSkip').onclick = () => {
  if (game) loadInterviewQuestion(game)
}
$('ivContinue').onclick = closeInterview
$('ivSubmit').onclick = async () => {
  const answer = $('ivAnswer').value.trim()
  if (!answer) {
    $('ivAnswer').focus()
    return
  }
  $('ivSubmit').disabled = true
  $('ivAnswer').disabled = true
  $('ivSkip').hidden = true
  $('ivSource').textContent = 'EVALUATING ANSWER…'
  const info = game
    ? { wave: game.wave, kills: game.kills, heads: game.heads, weapon: game.gun }
    : {}
  const res = await judgeInterviewAnswer(activeQuestion, answer, info)
  $('ivSource').textContent = res.live ? 'LIVE · GROQ AI' : 'HR INTERVIEW'
  $('ivResult').hidden = false
  let effectText = ''
  if (res.verdict === 'pass') {
    $('ivVerdict').className = 'stampMini'
    $('ivVerdict').textContent = 'ACCEPTED  ·  ' + res.score + '/100'
    $('ivVerdict').style.color = '#1fd66b'
    if (game) {
      game.health = game.maxHealth
      game.power = Math.min(3, game.power + 1)
      game.points += 500
      game.grenades = Math.min(4, game.grenades + 2)
      game.exitOpen = true
      audio.play('rescue')
    }
    effectText = 'HELICOPTER INBOUND! Board the evac ring to claim your offer.'
    $('ivContinue').textContent = 'Board Helicopter'
    $('ivContinue').hidden = false
    $('ivSubmit').hidden = true
    $('ivSkip').hidden = true
    $('ivContinue').focus()
  } else {
    $('ivVerdict').className = 'stampMini'
    $('ivVerdict').textContent = (res.verdict === 'partial' ? 'WAITLISTED  ·  ' : 'REJECTED  ·  ') + res.score + '/100'
    $('ivVerdict').style.color = res.verdict === 'partial' ? '#ffd36b' : '#ff3d2e'
    effectText = 'You must pass the interview to unlock the rescue helicopter. Try another question!'
    $('ivSkip').textContent = 'Try Another Question'
    $('ivSkip').hidden = false
    $('ivSubmit').hidden = true
    $('ivContinue').hidden = true
    $('ivSkip').focus()
  }
  $('ivReply').textContent = res.reply
  speakHRLine(res.reply, {
    muted: opts.muted || opts.gain === 0,
    volume: (opts.gain || 70) / 100,
    boss: true,
  })
  $('ivEffect').textContent = effectText
}
function dialog(id) {
  panel = id
  for (const key in titles) $(key).hidden = key !== id
  $('overlay').hidden = !id
  $('back').hidden = ['results', 'error', 'rewards', 'interview'].includes(id)
  $('front').inert = !!id
  $('heading').textContent = titles[id] || ''
  if (id) $(id).querySelector('button,input,select')?.focus({ preventScroll: true })
  else document.activeElement?.blur()
  document.querySelector('.panel').scrollTop = 0
}
function close() {
  if (!panel || panel === 'results' || panel === 'rewards' || panel === 'interview') return
  if (panel === 'pause') resume()
  else if (panel === 'error') quit()
  else if (panel === 'confirm') dialog('maps')
  else dialog(state === 'paused' ? 'pause' : '')
}
for (const button of document.querySelectorAll('[data-panel]'))
  button.onclick = () => dialog(button.dataset.panel)
for (const button of document.querySelectorAll('.return,#back')) button.onclick = close
for (const button of document.querySelectorAll('.quit')) button.onclick = quit
$('overlay').onclick = e => {
  if (e.target === $('overlay') && panel !== 'pause') close()
}

function release() {
  input.keys.clear()
  input.fire = input.aim = input.tap = zooming = false
  input.dx = input.dy = input.forward = input.side = 0
  $('stick').firstElementChild.style.transform = ''
  $('zoom').style.background = ''
  if (document.pointerLockElement) document.exitPointerLock()
  view.style.cursor = 'auto'
}
function capture() {
  if (coarse) return
  mouseFallback = false
  view.style.cursor = 'none'
  try {
    if (!view.requestPointerLock) {
      mouseFallback = true
      return
    }
    const request = view.requestPointerLock()
    request?.catch(() => {
      mouseFallback = true
    })
  } catch {
    mouseFallback = true
  }
}
document.addEventListener('pointerlockerror', () => {
  mouseFallback = true
})
document.addEventListener('pointerlockchange', () => {
  const was = locked
  locked = document.pointerLockElement === view
  if (locked) mouseFallback = false
  else if (was && state === 'playing') pause()
  if (locked && state !== 'playing' && state !== 'loading') document.exitPointerLock()
})
function pause() {
  if (state !== 'playing' || game.escaped) return
  $('runInfo').textContent = game.world.range
    ? 'Target Range  ·  ' + fa(game.rangeHits) + ' hits'
    : arenas[game.arena] + '  ·  Hiring Round ' + fa(game.wave) + (game.saved ? '  ·  Progress saved' : '')
  $('owned').replaceChildren()
  for (const key of game.perks) {
    const item = document.createElement('span')
    item.style.color = perks[key][3]
    item.textContent = perks[key][0]
    if (key === 'revive' && game.usedRevive) item.style.textDecoration = 'line-through'
    $('owned').append(item)
  }
  state = 'paused'
  release()
  audio.pause(true)
  dialog('pause')
}
function resume() {
  if (state !== 'paused') return
  state = 'playing'
  audio.start()
  dialog('')
  capture()
  lastTime = performance.now()
}
function reward(keys) {
  state = 'reward'
  release()
  audio.pause(true)
  $('rewardLead').textContent =
    'You survived Hiring Round ' + fa(game.wave) + '. Pick a Career Booster to continue.'
  const pr = $('perfReview')
  if (pr && pendingReview) {
    $('prGrade').textContent = pendingReview.grade
    $('prText').textContent = pendingReview.review
    $('prMod').textContent = pendingReview.label
    pr.hidden = false
  }
  $('options').replaceChildren()
  for (const [i, key] of keys.entries()) {
    const [label, body, icon, color] = perks[key]
    const button = document.createElement('button')
    button.style.setProperty('--tone', color)
    button.innerHTML =
      '<svg><use href="#' +
      icon +
      '"/></svg><b>' +
      label +
      '</b><small>' +
      body +
      '</small><kbd>' +
      (i + 1) +
      '</kbd>'
    button.onclick = () => {
      if (state !== 'reward') return
      state = 'paused'
      resume()
      game.pick(key)
    }
    $('options').append(button)
  }
  dialog('rewards')
}
function finish({ wave, kills, heads, arena, escaped, time }) {
  state = 'dead'
  release()
  stopVoiceClip()
  stopHRSpeech()
  audio.rotor(0)
  if (!escaped) {
    audio.play('end')
    playClipById('boss_reject', {
      muted: opts.muted || opts.gain === 0,
      volume: 1.0,
    })
  }
  titles.results = escaped ? 'OFFER RECEIVED' : 'APPLICATION REJECTED'
  $('dossierCard').className = 'dossier ' + (escaped ? 'win' : 'lose')
  const stamp = $('resultStamp')
  stamp.textContent = escaped ? 'ACCEPTED' : 'REJECTED'
  stamp.className = escaped ? 'accepted' : 'rejected'
  // Retrigger stamp slam animation cleanly on every run finish
  stamp.style.animation = 'none'
  void stamp.offsetWidth
  stamp.style.animation = ''
  $('restart').textContent = escaped ? 'New Application' : 'Reapply'
  $('resultLetter').textContent = 'Drafting official HR correspondence…'
  generateEndingLetter({ wave, kills, heads, arena: arenas[arena], escaped }).then(letter => {
    if (state === 'dead') $('resultLetter').textContent = letter
  })
  $('summary').textContent =
    arenas[arena] + '  ·  ' + fa(Math.floor(time / 60)) + 'm ' + fa(Math.floor(time % 60)) + 's'
  opts.best = Math.max(wave, opts.best)
  opts.records[arena] = Math.max(wave, opts.records[arena] || 0)
  save()
  checkpoint(arena, null)
  for (const [id, value] of Object.entries({ last: wave, total: kills, heads, best: opts.records[arena] }))
    $(id).textContent = value
  dialog('results')
}
function quit() {
  state = 'menu'
  release()
  stopVoiceClip()
  stopHRSpeech()
  audio.rotor(0)
  audio.pause(true)
  dialog('')
  refreshMenu()
  $('front').hidden = false
  $('hud').hidden = true
}
async function start(fresh = false, practice = false) {
  if (state === 'loading') return
  const saved = fresh || practice ? null : readCheckpoint(opts.arena)
  $('loading').textContent = 'Entering ' + (practice ? 'Target Range' : arenas[opts.arena]) + '…'
  state = 'loading'
  dialog('')
  $('hud').hidden = true
  $('loading').hidden = false
  capture()
  try {
    audio.start()
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    if (!game?.armed) {
      game = new Game(audio, opts, input, finish, reward, {
        onTaunt: handleTaunt,
        onReview: handleReview,
        onInterview: openInterview,
      })
      await game.prepare()
    }
    await game.selectArena(practice ? 'range' : opts.arena)
    game.reset(saved)
    game.tick(0)
    if (fresh) checkpoint(opts.arena, null)
    $('front').hidden = true
    $('hud').hidden = false
    state = 'playing'
    lastTime = performance.now()
    if (document.hidden || !document.hasFocus() || (!coarse && !locked && !mouseFallback)) pause()
  } catch (error) {
    console.error(error)
    quit()
    dialog('error')
  } finally {
    $('loading').hidden = true
  }
}
$('start').onclick = () => start()
$('restart').onclick = () => start(true)
$('resume').onclick = resume
$('paws').onclick = pause
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
window.addEventListener('contextmenu', e => e.preventDefault())
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  if (state === 'interview') return
  if (state === 'reward' && /^Digit[123]$/.test(e.code) && !e.repeat) {
    $('options').children[Number(e.code[5]) - 1]?.click()
    return
  }
  if (e.code === 'Escape') {
    if (e.repeat) return
    if (state === 'playing') pause()
    else if (panel !== 'pause') close()
    return
  }
  if (e.code === 'KeyP' && !e.repeat) {
    if (state === 'playing') pause()
    else if (panel === 'pause') resume()
    return
  }
  if (state !== 'playing') {
    if (state === 'menu' && !panel && e.code === 'Enter' && document.activeElement === document.body) start()
    return
  }
  if (game.escaped) return
  e.preventDefault()
  input.keys.add(e.code)
  if (!e.repeat) game.action(e.code)
})
window.addEventListener('keyup', e => input.keys.delete(e.code))
window.addEventListener('mousemove', e => {
  if (state === 'playing' && (locked || mouseFallback) && !coarse) {
    input.dx += e.movementX
    input.dy += e.movementY
  }
})
view.addEventListener('mousedown', e => {
  if (state !== 'playing' || coarse) return
  if (!locked) capture()
  if (e.button === 0) input.fire = input.tap = true
  if (e.button === 2) input.aim = true
})
window.addEventListener('mouseup', e => {
  if (e.button === 0) input.fire = false
  if (e.button === 2) input.aim = false
})
view.addEventListener('wheel', e => {
  if (state === 'playing') game.action('KeyQ')
})
// Track separate touch pointer IDs so moving, aiming, and shooting work simultaneously.
function pointerZone(element, begin, move, end) {
  let active = null,
    x,
    y
  element.onpointerdown = e => {
    if (!coarse || state !== 'playing' || active !== null) return
    active = e.pointerId
    element.setPointerCapture(active)
    x = e.clientX
    y = e.clientY
    begin(e)
  }
  element.onpointermove = e => {
    if (e.pointerId !== active) return
    move(e, e.clientX - x, e.clientY - y)
    x = e.clientX
    y = e.clientY
  }
  element.onlostpointercapture = e => {
    if (e.pointerId === active) {
      active = null
      end()
    }
  }
}
const turn = (_, x, y) => {
  input.dx += x * 2
  input.dy += y * 2
}
pointerZone(
  view,
  () => {},
  turn,
  () => {}
)
pointerZone(
  $('fire'),
  () => (input.tap = input.fire = true),
  turn,
  () => (input.fire = false)
)
function stick(e) {
  const r = $('stick').getBoundingClientRect()
  const x = e.clientX - r.left - r.width / 2,
    y = e.clientY - r.top - r.height / 2
  const length = Math.max(r.width * 0.32, Math.hypot(x, y))
  input.side = x / length
  input.forward = -y / length
  $('stick').firstElementChild.style.transform =
    'translate(' + input.side * 70 + '%,' + -input.forward * 70 + '%)'
}
pointerZone($('stick'), stick, stick, () => {
  input.side = input.forward = 0
  $('stick').firstElementChild.style.transform = ''
})
$('zoom').onclick = () => {
  zooming = !zooming
  input.aim = zooming
  $('zoom').style.background = zooming ? '#d82c20ac' : ''
}
$('load').onclick = () => game.action('KeyR')
$('throw').onclick = () => game.action('KeyG')
$('knife').onclick = () => game.action('KeyV')
$('use').onclick = () => game.action('KeyE')
$('change').onclick = () => game.action('KeyQ')
$('inspect').onclick = () => game.action('KeyF')

const wind = $('wind'),
  ctx = wind.getContext('2d')
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches
const dust = Array.from({ length: 104 }, (_, n) => ({
  x: Math.random(),
  y: Math.random(),
  s: Math.random(),
  ember: n % 6 === 0,
}))
function resize() {
  wind.width = innerWidth
  wind.height = innerHeight
  if (game?.armed) game.resize()
}
window.addEventListener('resize', resize)
resize()
function atmosphere(dt) {
  const w = wind.width,
    h = wind.height
  ctx.clearRect(0, 0, w, h)
  for (const p of dust) {
    const l = 1 + p.s * 2
    p.x = (p.x + dt * l * 0.035) % 1
    p.y = (1 + p.y + dt * l * (p.ember ? -0.036 : 0.048)) % 1
    const x = p.x * w,
      y = p.y * h
    ctx.strokeStyle = p.ember ? '#ff602b' : '#daedf7'
    ctx.lineWidth = p.ember ? 1.8 : 1.04
    ctx.globalAlpha = (p.ember ? 0.7 : 0.33) * p.s
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + l * (p.ember ? 1.2 : 1.8), y + l * (p.ember ? -1 : 1.8))
    ctx.stroke()
  }
}
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.max(0, Math.min(0.083, (now - lastTime) / 1000))
  lastTime = now
  if (state === 'playing') game.tick(dt)
  else if (state === 'menu' && !reducedMotion && !panel) atmosphere(dt)
}
requestAnimationFrame(frame)
