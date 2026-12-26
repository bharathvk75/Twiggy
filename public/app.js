import { $, node, button, group, money, allergenName, mountFields, profileInput, receipt } from './ui.js'
import { initSplash, initSmoothCursor, fireConfetti, initSnow, initInteractiveFx, popElement } from './fx.js'

const app = { profile: null, cart: null, signup: false, busy: false, confirmationId: null, speakReplies: false, celebrated: new Set() }
initSplash()
initSnow()
initSmoothCursor()
initInteractiveFx()
const savedTheme = (() => { try { return localStorage.getItem('twiggy-theme') } catch { return null } })()
function setThemeState(next) {
  document.documentElement.dataset.theme = next
  const label = next === 'dark' ? '☀ Light' : '☾ Dark'
  for (const btn of [$('#theme-toggle'), $('#theme-toggle-welcome')]) {
    if (!btn) continue
    btn.textContent = label
    btn.setAttribute('aria-pressed', String(next === 'light'))
  }
  const meta = document.querySelector('meta[name=theme-color]')
  if (meta) meta.setAttribute('content', next === 'dark' ? '#111214' : '#F4F6F9')
  try { localStorage.setItem('twiggy-theme', next) } catch {}
}
function applyTheme(theme, animate = false) {
  const next = theme === 'light' ? 'light' : 'dark'
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setThemeState(next)
    return
  }
  const wipe = $('#theme-wipe')
  if (wipe) {
    wipe.dataset.to = next
    wipe.classList.remove('is-wiping')
    void wipe.offsetWidth
    wipe.classList.add('is-wiping')
    setTimeout(() => setThemeState(next), 180)
    setTimeout(() => wipe.classList.remove('is-wiping'), 560)
  } else {
    setThemeState(next)
  }
}
applyTheme(savedTheme || 'dark', false)
const modal = $('#profile-modal')
const messageInput = $('#message')
// Older browsers may expose getRandomValues without the UUID convenience API.
function randomId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-')
}
const chatId = randomId()
const mobile = matchMedia('(max-width: 880px)')
let events
const dietNames = { veg: 'Vegetarian', jain: 'Jain', eggetarian: 'Eggetarian', nonveg: 'Non-vegetarian' }

async function api(path, body, method = body ? 'POST' : 'GET', onProgress) {
  const headers = body ? { 'Content-Type': 'application/json' } : {}
  if (path === '/chat') headers['X-Genie-Chat'] = chatId
  if (onProgress) headers.Accept = 'application/x-ndjson'
  const res = await fetch('/api' + path, {
    method, headers, credentials: 'same-origin', signal: AbortSignal.timeout(30000),
    body: body ? JSON.stringify(body) : undefined
  })
  if (res.ok && onProgress && res.headers.get('content-type')?.includes('application/x-ndjson')) {
    return readReply(res.body, onProgress)
  }
  const payload = res.status === 204 ? {} : await res.json()
  if (res.ok) return payload
  if (res.status === 401 && app.profile) signOut()
  const err = new Error(payload.error?.message || 'Please try again.')
  err.status = res.status
  throw err
}
const tool = (name, args = {}) => api('/tools/' + name, args)

// TCP chunks may split both NDJSON records and UTF-8 characters. A partial
// response never grants consent or enables checkout controls.
async function readReply(body, onProgress) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    while (true) {
      const {value, done} = await reader.read()
      pending += done ? '\n' : value
      const records = pending.split('\n')
      pending = records.pop()
      for (const line of records) {
        if (!line.trim()) continue
        const event = JSON.parse(line)
        if (event.type === 'done') return event.reply
        if (event.type === 'error') {
          const err = new Error(event.message || 'Could not complete this turn.')
          err.status = 502
          throw err
        }
        onProgress(event)
      }
      if (done) throw new Error('Incomplete chat response')
    }
  } finally {
    reader.cancel().catch(() => {})
  }
}

// Serialize mutations and never retry a checkout after an unknown result.
async function perform(label, action) {
  if (app.busy) return
  app.busy = true
  $('#notice').textContent = ''
  $('#settings-error').textContent = ''
  $('#loading').textContent = label
  $('main').setAttribute('aria-busy', 'true')
  try {
    await action()
  } catch (error) {
    const target = $(modal.open ? '#settings-error' : '#notice')
    target.textContent = error.status ? error.message : 'Connection interrupted. Check your cart and orders before trying again.'
  } finally {
    app.busy = false
    $('#loading').textContent = ''
    $('main').removeAttribute('aria-busy')
  }
}
const bind = (selector, fn) => { $(selector).onclick = fn }
function submit(selector, fn) {
  $(selector).onsubmit = event => {
    event.preventDefault()
    if (!app.busy) fn(event.currentTarget)
  }
}
bind('#notice', () => { $('#notice').textContent = '' })
const toggleTheme = () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', true)
bind('#theme-toggle', toggleTheme)
if ($('#theme-toggle-welcome')) bind('#theme-toggle-welcome', toggleTheme)

function switchAuth(signup) {
  app.signup = signup
  $('#auth-title').textContent = $('#login').textContent = signup ? 'Create account' : 'Sign in'
  $('#auth-note').textContent = signup ? 'Use at least 10 characters for your password.' : 'Pick up where you left off.'
  $('#switch').textContent = signup ? 'Have an account? Sign in' : 'New here? Create an account'
  $('#credentials').elements.password.autocomplete = signup ? 'new-password' : 'current-password'
  $('#signup-fields').replaceChildren()
  if (signup) mountFields($('#signup-fields'))
}
function signOut() {
  events?.close()
  modal.close()
  clearConfirmation()
  resetRescue()
  app.profile = app.cart = null
  $('#desk').hidden = $('nav').hidden = $('#account').hidden = true
  $('#welcome').hidden = $('#sandbox').hidden = false
  for (const id of ['messages','cart','history','results','preferences','profile-fields','prompts']) {
    $('#' + id).replaceChildren()
  }
  $('#intro').hidden = false
  for (const form of document.forms) form.reset()
  switchAuth(false)
}
async function enter(profile) {
  app.profile = profile
  resetRescue()
  $('#rescue-budget').max = $('#rescue-budget').placeholder = String(profile.budget)
  $('#credentials').reset()
  $('#desk').hidden = $('nav').hidden = $('#account').hidden = false
  $('#welcome').hidden = $('#sandbox').hidden = true
  $('#account').textContent = profile.city + ' · Profile'
  $('#scope').textContent = 'Open restaurants with matching dishes in ' + profile.city + '.'
  $('#location').textContent = 'Genie · ' + profile.city
  $('#preferences').replaceChildren(
    group('pref-row', node('span', 'Location', 'pref-k'), node('strong', profile.address + ', ' + profile.city, 'pref-v')),
    group('pref-row', node('span', 'Diet & cap', 'pref-k'), node('strong', dietNames[profile.diet] + ' · ' + money(profile.budget), 'pref-v')),
    group('pref-row', node('span', 'Allergens', 'pref-k'),
      node('span', profile.allergens.length ? 'Avoid ' + profile.allergens.map(allergenName).join(', ') : 'None selected',
        profile.allergens.length ? 'pref-pill warn' : 'pref-pill'))
  )
  const defaultPrompts = ['Something spicy under 300', 'A dessert under 150', 'My usual']
  if (profile.city === 'Bengaluru') defaultPrompts.unshift('Add D0001')
  else defaultPrompts.unshift('Show options for lunch')
  $('#prompts').replaceChildren(...defaultPrompts.map(prompt => button(prompt, () => send(prompt))))
  api('/suggestions').then(({slot, prompts}) => {
    if (!app.profile || !Array.isArray(prompts) || !prompts.length) return
    $('#location').textContent = 'Genie · ' + profile.city + ' · ' + slot[0].toUpperCase() + slot.slice(1)
    $('#prompts').replaceChildren(...prompts.slice(0, 4).map(prompt => button(prompt, () => send(prompt))))
  }).catch(() => {})
  $('#results').replaceChildren()
  $('#intro').hidden = $('#messages').childElementCount > 0
  showPage('chat')
  await loadCart()
}
submit('#credentials', form => perform(app.signup ? 'Creating account…' : 'Signing in…', async () => {
  const data = new FormData(form)
  const credentials = { email: data.get('email').trim(), password: data.get('password') }
  const response = app.signup
    ? await api('/signup', { ...credentials, ...profileInput(data) })
    : await api('/login', credentials)
  await enter(response.profile)
}))
bind('#switch', () => { if (!app.busy) switchAuth(!app.signup) })
bind('#demo', () => perform('Preparing your demo…', async () => {
  const response = await api('/signup', {
    email: 'demo-' + randomId() + '@example.com', password: randomId(),
    city: 'Bengaluru', address: 'City centre', diet: 'veg', allergens: [], budget: 1000
  })
  await enter(response.profile)
}))
bind('#logout', () => perform('Signing out…', async () => {
  await api('/logout', {})
  signOut()
}))
function editProfile() {
  if (app.busy) return
  mountFields($('#profile-fields'), app.profile)
  $('#settings-error').textContent = ''
  modal.showModal()
}
bind('#edit', editProfile)
bind('#account', editProfile)
bind('#close', () => modal.close())
submit('#settings', form => perform('Updating your profile…', async () => {
  const profile = await api('/profile', profileInput(new FormData(form)), 'PUT')
  modal.close()
  clearConfirmation()
  $('#messages').replaceChildren()
  await enter(profile)
}))

function showPage(page) {
  if (page === 'basket' && !mobile.matches) page = 'chat'
  for (const tab of document.querySelectorAll('[data-page]')) {
    if (tab.dataset.page === page) tab.setAttribute('aria-current', 'page')
    else tab.removeAttribute('aria-current')
  }
  $('#desk').classList.toggle('show-cart', page === 'basket')
  for (const name of ['chat','orders','explore']) {
    const el = $('#' + name)
    const active = page === name
    el.hidden = !active
    if (active) {
      el.classList.remove('page-enter')
      void el.offsetWidth
      el.classList.add('page-enter')
    }
  }
  if (page === 'chat' && $('.live-order')) watchOrders()
  else if (page !== 'orders') events?.close()
  window.scrollTo(0, 0)
  if (page === 'chat') bottom()
}
function navigate(page) {
  return perform('Loading…', async () => {
    showPage(page)
    if (page === 'explore') await search()
    if (page === 'orders') await orders()
    if (page === 'basket' || page === 'chat') await loadCart()
  })
}
for (const tab of document.querySelectorAll('[data-page]')) tab.onclick = () => navigate(tab.dataset.page)
mobile.onchange = () => {
  if (!mobile.matches && $('#desk').classList.contains('show-cart')) showPage('chat')
}

function clearConfirmation() {
  app.confirmationId = null
  $('#consent')?.remove()
}
function renderCart(cart) {
  if (app.cart?.version !== cart.version || app.cart.total !== cart.total) {
    clearConfirmation()
    resetRescue()
  }
  app.cart = cart
  const count = cart.items.reduce((n, line) => n + line.quantity, 0)
  $('#rescue').hidden = !count
  $('#count').textContent = count + (count === 1 ? ' item' : ' items')
  $('#cart-tab').textContent = count ? 'Cart · ' + count : 'Cart'
  popElement($('#count'))
  popElement($('#cart-tab'))
  $('#preview').disabled = !count || cart.issues.length > 0
  const content = $('#cart')
  content.replaceChildren()
  if (!count) {
    const icon = node('img')
    icon.src = '/mark.svg'
    icon.alt = ''
    icon.width = icon.height = 46
    content.append(group('empty', icon, node('strong', 'Your cart is empty'),
      node('p', 'Ask Genie or choose a dish from a menu.', 'small'),
      button('Explore menus', () => navigate('explore'), 'link')))
    return
  }
  for (const item of cart.items) {
    const change = quantity => edit({dish_id: item.id, mode: 'set', quantity})
    const minus = button('−', () => change(item.quantity - 1))
    const plus = button('+', () => change(item.quantity + 1))
    minus.setAttribute('aria-label', 'Decrease ' + item.name)
    plus.setAttribute('aria-label', 'Increase ' + item.name)
    plus.disabled = item.quantity >= 50
    const pic = document.createElement('img')
    pic.src = dishPhoto(item.name, '')
    pic.alt = item.name
    pic.width = pic.height = 44
    pic.className = 'cart-thumb'
    pic.loading = 'lazy'
    const head = group('cart-item-head', pic,
      group('cart-item-info', node('strong', item.name), node('p', item.id + ' · ' + money(item.price), 'small')),
      button('×', () => change(0), 'cart-remove'))
    head.lastChild.setAttribute('aria-label', 'Remove ' + item.id)
    content.append(group('item', head,
      group('between', group('qty-stepper', minus, node('strong', String(item.quantity)), plus),
        node('strong', money(item.price * item.quantity)))))
  }
  content.append(group('between total', node('strong', 'Total'), node('strong', money(cart.total))),
    node('p', cart.eta_minutes + ' min estimated · ' + cart.items[0].restaurant_id, 'small'))
  for (const issue of cart.issues) content.append(node('p', issue, 'issue'))
}
async function loadCart() {
  try {
    renderCart((await tool('view_cart')).cart)
  } catch (err) {
    app.cart = null
    clearConfirmation()
    resetRescue()
    $('#count').textContent = 'Unavailable'
    $('#preview').disabled = true
    $('#cart').replaceChildren(button('Retry cart', () => perform('Loading…', loadCart)))
    throw err
  }
}
function edit(change) {
  return perform('Updating cart…', async () => {
    clearConfirmation()
    if (!app.cart) await loadCart()
    try {
      const next = await tool('add_to_cart', {...change, expected_version:app.cart.version})
      renderCart(next.cart)
      if (mobile.matches) showPage('basket')
    } catch (err) {
      if (app.profile) await loadCart()
      throw err
    }
  })
}
bind('#preview', () => send('preview my cart'))

function toggleRescue(open) {
  $('#rescue-body').hidden = !open
  $('#rescue-toggle').setAttribute('aria-expanded', String(open))
}
function resetRescue() {
  toggleRescue(false)
  $('#rescue').hidden = true
  $('#rescue-results').replaceChildren()
  $('#rescue-form').reset()
  $('#rescue-status').textContent = ''
}
bind('#rescue-toggle', () => {
  if (app.busy) return
  toggleRescue($('#rescue-body').hidden)
  if (!$('#rescue-body').hidden) $('#rescue-budget').focus()
})
$('#rescue-form').oninput = () => $('#rescue-results').replaceChildren()
submit('#rescue-form', form => perform('Checking replacements…', async () => {
  const results = $('#rescue-results')
  results.replaceChildren()
  $('#rescue-status').textContent = ''
  const limits = {}
  for (const [key, value] of new FormData(form)) if (value) limits[key] = Number(value)
  const {reasons, suggestions, message} = await api('/rescue', limits)
  // A new input value during the network round trip makes the old quote obsolete.
  for (const [key, value] of new FormData(form)) if ((Number(value) || undefined) !== limits[key]) return
  for (const reason of reasons) results.append(node('p', reason, 'issue small'))
  results.append(node('p', message || (suggestions.length ? 'Available swaps' : 'No matching swap.'), 'small'))
  for (const offer of suggestions) {
    const {before, after, restaurant, total, eta_minutes} = offer
    const describe = item => item.quantity + ' × ' + item.name + ' (' + item.id + ') · ' + money(item.quantity * item.price)
    const allergens = after.allergens.length ? 'Contains ' + after.allergens.map(allergenName).join(', ') : 'No listed allergens'
    const apply = button('Apply swap', () => applySwap(offer), 'lime apply-swap')
    results.append(group('proposal',
      node('p', 'Replace ' + describe(before), 'small'),
      node('strong', 'With ' + describe(after)),
      node('p', restaurant + ' · ' + after.veg_type + (after.jain_friendly ? ' · Jain' : ''), 'small'),
      node('p', allergens, 'small'),
      node('strong', 'Cart total ' + money(total) + ' · ' + eta_minutes + ' min'), apply))
  }
  results.scrollIntoView({block:'nearest'})
}))
function applySwap(offer) {
  return perform('Checking and applying swap…', async () => {
    clearConfirmation()
    $('#rescue-results').replaceChildren()
    try {
      const {cart} = await api('/rescue/apply', {proposal_id: offer.proposal_id, consent: true})
      renderCart(cart)
      $('#rescue-status').textContent = 'Swapped ' + offer.before.id + ' for ' + offer.after.id +
        '. Review your new ' + money(cart.total) + ' cart to confirm.'
      $('#preview').focus()
    } catch (err) {
      if (app.profile) await loadCart()
      throw err
    }
  })
}

function bottom() {
  const conv = $('#conversation')
  conv.scrollTo({ top: conv.scrollHeight, behavior: 'smooth' })
}
const scrollBtn = $('#scroll-bottom')
const convEl = $('#conversation')
if (scrollBtn && convEl) {
  const syncScrollBtn = () => {
    const gap = convEl.scrollHeight - convEl.scrollTop - convEl.clientHeight
    scrollBtn.hidden = gap < 140
  }
  convEl.addEventListener('scroll', syncScrollBtn, { passive: true })
  scrollBtn.addEventListener('click', () => { bottom(); scrollBtn.hidden = true })
}
function bubble(text, user = false) {
  const block = group(user ? 'message user' : 'message')
  if (!user) {
    const head = group('genie-head', node('span', 'T', 'genie-orb'), node('strong', 'Genie', 'tag'))
    block.append(head)
  }
  block.append(node('p', text))
  $('#messages').append(block)
  return block
}
async function streamReply(payload) {
  const block = bubble('')
  const text = block.querySelector('p')
  const progress = node('details', null, 'live-trace')
  const summary = node('summary')
  const tools = node('ol')
  progress.open = true
  progress.append(summary, tools)
  block.classList.add('streaming')
  try {
    const reply = await api('/chat', payload, 'POST', event => {
      if (event.type === 'tool') {
        if (!tools.childElementCount) block.append(progress)
        tools.append(node('li', event.name.replaceAll('_', ' ')))
        summary.textContent = 'Tool trace · ' + tools.childElementCount
      } else if (event.type === 'text') {
        text.append(event.delta)
      }
      bottom()
    })
    progress.remove()
    text.textContent = reply.text
    renderReply(reply, block)
    return reply
  } catch (err) {
    text.textContent = err.status ? err.message : 'Reply interrupted. Check your cart and orders before retrying.'
    text.classList.add('issue')
    throw err
  } finally {
    block.classList.remove('streaming')
  }
}
function renderReply(reply, block) {
  if (reply.cart) {
    renderCart(reply.cart)
    if (reply.cart.issues?.length) {
      block.append(button('Rescue my cart', () => {
        showPage('chat')
        openRescue()
      }, 'choice'))
    }
  }
  if (reply.options?.length) {
    const list = group('chat-options')
    for (const dish of reply.options) {
      const card = document.createElement('button')
      card.type = 'button'
      card.className = 'choice choice-card'
      const img = document.createElement('img')
      img.src = dishPhoto(dish.name, dish.cuisine)
      img.alt = dish.name
      img.width = 48
      img.height = 48
      img.loading = 'lazy'
      const meta = group('choice-meta',
        node('strong', dish.name),
        node('span', `Add ${dish.id} · ${money(dish.price)}`, 'small'))
      card.append(img, meta)
      card.addEventListener('click', () => send('Add ' + dish.id))
      list.append(card)
    }
    block.append(list)
  }
  if (reply.preview && ['preview','confirm_again'].includes(reply.kind)) {
    app.confirmationId = reply.preview.confirmation_id
    const title = reply.kind === 'preview' ? 'Yes, confirm' : 'Yes, place order'
    const actions = group('choices approval-actions', button(title, () => send('yes'), 'primary'), button('No, stop', () => send('no')))
    actions.id = 'consent'
    const expiry = new Date(reply.preview.expires_at).toLocaleTimeString('en-IN')
    const gate = group('approval-gate',
      node('span', reply.kind === 'confirm_again' ? 'Second confirmation required (> ₹2,000)' : 'Human approval required', 'gate-label'),
      receipt(reply.preview.cart),
      node('p', 'Expires at ' + expiry, 'small'),
      actions)
    block.append(gate)
  }
  if (reply.order) {
    if (reply.order.status === 'PLACED' && !app.celebrated.has(reply.order.order_id)) {
      app.celebrated.add(reply.order.order_id)
      fireConfetti()
    }
    const status = node('p', 'Last status · ' + reply.order.status, 'live-order small')
    status.dataset.order = reply.order.order_id
    status.dataset.status = reply.order.status
    status.setAttribute('role', 'status')
    const inlineActions = group('choices',
      button('Track live', () => send('Track my order')),
      ...(['PLACED', 'ACCEPTED'].includes(reply.order.status) ? [button('Cancel order', () => send('Cancel my order'))] : []),
      button('View orders', () => navigate('orders'), 'link'))
    block.append(receipt(reply.order.cart), orderStepper(reply.order.status), status, inlineActions)
    watchOrders()
  }
  if (reply.trace?.length) {
    const trace = node('details', null, 'agent-trace')
    const steps = group('trace-steps')
    reply.trace.forEach((name, idx) => {
      const row = group('trace-chip', node('span', String(idx + 1), 'trace-idx'), node('span', name.replaceAll('_', ' ')))
      steps.append(row)
    })
    trace.append(node('summary', 'MCP trace · ' + reply.trace.length + (reply.trace.length === 1 ? ' call' : ' calls')), steps)
    block.append(trace)
  }
  if (app.speakReplies && 'speechSynthesis' in window && reply.text) {
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(reply.text)
      utter.lang = 'en-IN'
      utter.onstart = () => setVoiceStage('speaking', 'Genie is speaking…', 'Reading reply aloud')
      utter.onend = () => { if (!activeRec && !localRecorder) hideVoiceStage() }
      utter.onerror = () => { if (!activeRec && !localRecorder) hideVoiceStage() }
      window.speechSynthesis.speak(utter)
    } catch {}
  }
}
function send(message) {
  if (!message.trim()) return
  return perform('Genie is checking…', async () => {
    showPage('chat')
    const payload = {message}
    if (/^yes[.!?]*$/i.test(message.trim()) && app.confirmationId) {
      payload.confirmation_id = app.confirmationId
    }
    clearConfirmation()
    $('#intro').hidden = true
    bubble(message, true)
    messageInput.value = ''
    bottom()
    try {
      const reply = await streamReply(payload)
      if (!reply.cart || reply.order) await loadCart()
    } finally {
      bottom()
      if (app.profile) messageInput.focus({preventScroll:true})
    }
  })
}
submit('#composer', () => { app.speakReplies = false; send(messageInput.value.trim()) })
for (const btn of document.querySelectorAll('[data-agent]')) {
  btn.addEventListener('click', () => {
    if (!app.busy && app.profile) send(btn.dataset.agent)
  })
}
bind('#agent-rescue', () => {
  if (!app.profile || app.busy) return
  if (mobile.matches) showPage('basket')
  openRescue()
})
bind('#clear-chat', () => perform('Clearing chat…', async () => {
  clearConfirmation()
  try { window.speechSynthesis?.cancel() } catch {}
  hideVoiceStage()
  await api('/chat/reset', {})
  $('#messages').replaceChildren()
  $('#intro').hidden = false
  $('#notice').textContent = ''
  messageInput.focus({ preventScroll: true })
}))

const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition
let activeRec = null
let preferLocalVoice = !SpeechRecognitionAPI
let localRecorder = null
let whisperPipe = null
let voiceFrame = 0
let voiceTimer = 0
let voiceAudioCtx = null

function ensureVoiceBars() {
  const wrap = $('#voice-bars')
  if (wrap && !wrap.childElementCount) {
    for (let i = 0; i < 28; i++) wrap.append(document.createElement('i'))
  }
  return wrap ? [...wrap.children] : []
}

function setMicState(state) {
  const btn = $('#voice-in')
  if (!btn) return
  btn.dataset.state = state
  btn.setAttribute('aria-label', state === 'listening' ? 'Stop recording' : 'Speak order')
  btn.title = state === 'listening' ? 'Stop recording' : 'Voice input'
}

function setVoiceStage(mode, label, sub, stream) {
  const stage = $('#voice-stage')
  if (!stage) return
  stage.hidden = false
  stage.dataset.mode = mode
  $('#voice-label').textContent = label
  $('#voice-sub').textContent = sub
  setMicState(mode === 'listening' ? 'listening' : 'idle')
  const bars = ensureVoiceBars()
  cancelAnimationFrame(voiceFrame)
  clearInterval(voiceTimer)
  const timerEl = $('#voice-timer')
  const started = Date.now()
  if (timerEl) {
    timerEl.textContent = '00:00'
    if (mode === 'listening') {
      voiceTimer = setInterval(() => {
        const secs = Math.floor((Date.now() - started) / 1000)
        timerEl.textContent = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0')
      }, 250)
    }
  }
  if (voiceAudioCtx) { voiceAudioCtx.close().catch(() => {}); voiceAudioCtx = null }
  if (stream && (window.AudioContext || window.webkitAudioContext)) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext
      voiceAudioCtx = new Ctx()
      const src = voiceAudioCtx.createMediaStreamSource(stream)
      const analyser = voiceAudioCtx.createAnalyser()
      analyser.fftSize = 128
      analyser.smoothingTimeConstant = 0.65
      src.connect(analyser)
      const wave = new Uint8Array(analyser.fftSize)
      const tick = () => {
        if (stage.hidden) return
        analyser.getByteTimeDomainData(wave)
        const step = Math.max(1, Math.floor(wave.length / bars.length))
        for (let i = 0; i < bars.length; i++) {
          let peak = 0
          for (let j = 0; j < step; j++) {
            const amp = Math.abs((wave[i * step + j] - 128) / 128)
            if (amp > peak) peak = amp
          }
          const h = Math.max(4, Math.min(46, Math.round(4 + peak * 120)))
          bars[i].style.height = h + 'px'
        }
        voiceFrame = requestAnimationFrame(tick)
      }
      tick()
      return
    } catch {}
  }
  let t = 0
  const pulse = () => {
    if (stage.hidden) return
    t += 0.14
    const center = (bars.length - 1) / 2
    for (let i = 0; i < bars.length; i++) {
      const falloff = 1 - Math.abs(i - center) / (center + 1)
      const wave = 4 + Math.abs(Math.sin(t + i * 0.42)) * (mode === 'speaking' ? 36 : 22) * (0.45 + 0.55 * falloff)
      bars[i].style.height = Math.round(wave) + 'px'
    }
    voiceFrame = requestAnimationFrame(pulse)
  }
  pulse()
}

function hideVoiceStage() {
  cancelAnimationFrame(voiceFrame)
  clearInterval(voiceTimer)
  if (voiceAudioCtx) { voiceAudioCtx.close().catch(() => {}); voiceAudioCtx = null }
  const stage = $('#voice-stage')
  if (stage) stage.hidden = true
  setMicState('idle')
}

bind('#voice-stop', () => {
  if (localRecorder) { try { localRecorder.stop() } catch {} return }
  if (activeRec) { try { activeRec.stop() } catch {} activeRec = null; setMicState('idle'); hideVoiceStage(); return }
  try { window.speechSynthesis?.cancel() } catch {}
  hideVoiceStage()
})

async function getWhisper() {
  if (whisperPipe) return whisperPipe
  const t = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/+esm')
  t.env.allowLocalModels = false
  if (t.env.backends?.onnx?.wasm) t.env.backends.onnx.wasm.numThreads = 1
  whisperPipe = await t.pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', {
    dtype: 'q8',
    progress_callback: info => {
      if (info?.status === 'progress' && typeof info.progress === 'number') {
        $('#voice-sub').textContent = `Loading speech model… ${Math.round(info.progress)}% (one-time)`
      }
    }
  })
  return whisperPipe
}

async function decodeAudio16k(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext
  const ctx = new Ctx()
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
    const length = Math.max(1, Math.ceil(decoded.duration * 16000))
    const offline = new OfflineAudioContext(1, length, 16000)
    const src = offline.createBufferSource()
    src.buffer = decoded
    src.connect(offline.destination)
    src.start(0)
    const rendered = await offline.startRendering()
    return rendered.getChannelData(0)
  } finally {
    await ctx.close().catch(() => {})
  }
}

function hasSpeechEnergy(samples) {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / Math.max(1, samples.length)) > 0.0025
}

async function startLocalVoice() {
  if (localRecorder) {
    try { localRecorder.stop() } catch {}
    return
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    $('#notice').textContent = 'Voice recording is not supported in this browser. Type your order instead.'
    return
  }
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    })
  } catch {
    $('#notice').textContent = 'Microphone access was blocked or no mic was found. Allow mic in the address bar and retry.'
    return
  }
  const chunks = []
  const recorder = new MediaRecorder(stream)
  localRecorder = recorder
  getWhisper().catch(() => {})
  let stopped = false
  const finishTimer = setTimeout(() => {
    if (!stopped && recorder.state === 'recording') recorder.stop()
  }, 15000)
  recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data) }
  recorder.onstop = async () => {
    stopped = true
    clearTimeout(finishTimer)
    localRecorder = null
    for (const track of stream.getTracks()) track.stop()
    setMicState('idle')
    $('#voice-in').disabled = true
    setVoiceStage('processing', 'Transcribing', 'Processing your voice locally')
    try {
      const [pipe, audio] = await Promise.all([getWhisper(), decodeAudio16k(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))])
      if (!hasSpeechEnergy(audio)) {
        hideVoiceStage()
        $('#notice').textContent = 'No speech heard. Tap Mic, speak clearly, then tap Stop.'
        return
      }
      const result = await pipe(audio, { chunk_length_s: 30, stride_length_s: 5 })
      const spoken = String(result?.text || '').replace(/\[.*?\]/g, '').trim()
      hideVoiceStage()
      if (!spoken) {
        $('#notice').textContent = 'No speech heard. Tap Mic, speak clearly, then tap Stop.'
        return
      }
      $('#notice').textContent = ''
      messageInput.value = spoken
      app.speakReplies = true
      await send(spoken)
    } catch (err) {
      hideVoiceStage()
      $('#notice').textContent = 'Local voice model failed (' + (err?.message || 'network/WASM blocked') + '). Type your order instead.'
    } finally {
      $('#voice-in').disabled = false
      setMicState('idle')
    }
  }
  $('#notice').textContent = ''
  setMicState('listening')
  setVoiceStage('listening', 'Listening', 'Speak now, then tap Stop', stream)
  messageInput.focus()
  recorder.start(250)
}

bind('#voice-in', async () => {
  if (localRecorder) {
    try { localRecorder.stop() } catch {}
    return
  }
  if (preferLocalVoice) {
    await startLocalVoice()
    return
  }
  if (activeRec) {
    try { activeRec.stop() } catch {}
    activeRec = null
    setMicState('idle')
    hideVoiceStage()
    return
  }
  let micStream = null
  if (navigator.mediaDevices?.getUserMedia) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      $('#notice').textContent = 'Microphone access was blocked or no mic was found. Allow mic in the address bar and retry.'
      return
    }
  }
  const rec = new SpeechRecognitionAPI()
  activeRec = rec
  rec.lang = 'en-IN'
  rec.interimResults = true
  rec.maxAlternatives = 1
  $('#notice').textContent = ''
  setMicState('listening')
  setVoiceStage('listening', 'Listening…', 'Speak your order clearly', micStream)
  messageInput.focus()
  let finalTranscript = ''
  rec.onresult = event => {
    let interim = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const chunk = event.results[i][0]?.transcript || ''
      if (event.results[i].isFinal) finalTranscript += chunk + ' '
      else interim += chunk
    }
    const live = (finalTranscript + interim).trim()
    if (live) {
      messageInput.value = live
      $('#voice-sub').textContent = '“' + live + '”'
    }
    if (finalTranscript.trim()) {
      const spoken = finalTranscript.trim()
      finalTranscript = ''
      app.speakReplies = true
      try { rec.stop() } catch {}
      hideVoiceStage()
      send(spoken)
    }
  }
  rec.onerror = event => {
    const code = event?.error
    if (code === 'aborted') return
    if (micStream) { for (const t of micStream.getTracks()) t.stop(); micStream = null }
    if (code === 'network' || code === 'service-not-allowed' || code === 'no-speech') {
      preferLocalVoice = true
      activeRec = null
      try { rec.abort() } catch {}
      startLocalVoice()
      return
    }
    hideVoiceStage()
    const reasons = {
      'not-allowed': 'Microphone permission denied. Allow mic access in the address bar.',
      'audio-capture': 'No working microphone detected on this device.'
    }
    $('#notice').textContent = reasons[code] || 'Could not capture voice input (' + (code || 'unknown') + '). Try typing instead.'
  }
  rec.onend = () => {
    if (micStream) { for (const t of micStream.getTracks()) t.stop(); micStream = null }
    if (activeRec === rec) {
      activeRec = null
      if (!localRecorder) hideVoiceStage()
    }
    if (!localRecorder) setMicState('idle')
  }
  try { rec.start() } catch {
    if (micStream) { for (const t of micStream.getTracks()) t.stop(); micStream = null }
    activeRec = null
    hideVoiceStage()
    setMicState('idle')
  }
})

const cuisineArt = {
  'South Indian': '/art/south-indian.jpg',
  'North Indian': '/art/north-indian.jpg',
  Chinese: '/art/chinese.jpg',
  Biryani: '/art/biryani.jpg',
  'Street Food': '/art/street-food.jpg',
  Seafood: '/art/seafood.jpg',
  Healthy: '/art/healthy.jpg',
  Desserts: '/art/desserts.jpg'
}
function dishPhoto(name, cuisine) {
  const n = name.toLowerCase()
  if (/\b(?:idli|upma)\b/.test(n)) return '/art/idli.jpg'
  if (/\bvada\b/.test(n) && !/pav/.test(n)) return '/art/vada.jpg'
  if (/\bfried rice\b/.test(n)) return '/art/fried-rice.jpg'
  if (/\b(?:manchurian|chilli paneer|kung pao)\b/.test(n)) return '/art/manchurian.jpg'
  if (/\b(?:paratha|chole bhature)\b/.test(n)) return '/art/paratha.jpg'
  if (/\b(?:pav bhaji|vada pav|dabeli)\b/.test(n)) return '/art/pav-bhaji.jpg'
  if (/\bkathi roll\b/.test(n)) return '/art/kathi-roll.jpg'
  if (/\bbrownie\b/.test(n)) return '/art/brownie.jpg'
  if (/\bcustard\b/.test(n)) return '/art/custard.jpg'
  if (/\b(?:lemon rice|jeera rice)\b/.test(n)) return '/art/rice.jpg'
  if (/\bbiryani\b/.test(n)) return '/art/biryani.jpg'
  if (/\bdosa\b/.test(n)) return '/art/south-indian.jpg'
  if (/\b(?:noodles|hakka|wok|dragon)\b/.test(n)) return '/art/chinese.jpg'
  if (/\b(?:salad|bowl|khichdi|sprouts)\b/.test(n)) return '/art/healthy.jpg'
  if (/\b(?:pani puri|bhel|chaat)\b/.test(n)) return '/art/street-food.jpg'
  if (/\b(?:prawn|crab|fish|coastal|seafood)\b/.test(n)) return '/art/seafood.jpg'
  if (/\b(?:gulab|rasmalai|chikki|sweet)\b/.test(n)) return '/art/desserts.jpg'
  if (/\b(?:tadka|butter chicken|chettinad|dal makhani|kadai|paneer|rogan|thali)\b/.test(n)) return '/art/north-indian.jpg'
  return cuisineArt[cuisine] || '/mark.svg'
}
function thumb(cuisine, label = '', dishName = '') {
  const img = node('img', null, 'cover-art')
  img.src = dishPhoto(dishName || label, cuisine)
  img.alt = label
  img.width = 480
  img.height = 270
  img.loading = 'lazy'
  img.onerror = () => { img.src = '/art/' + cuisine.toLowerCase().replaceAll(' ', '-') + '.svg' }
  return img
}
for (const chip of document.querySelectorAll('#explore-chips [data-filter]')) {
  chip.onclick = () => {
    for (const other of document.querySelectorAll('#explore-chips [data-filter]'))
      other.setAttribute('aria-pressed', String(other === chip))
    const form = $('#search')
    const key = chip.dataset.filter
    form.elements.veg.checked = key === 'veg'
    form.elements.max_price.value = key === 'budget' ? '250' : ''
    form.elements.max_eta_minutes.value = key === 'fast' ? '30' : ''
    form.elements.min_rating.value = key === 'rated' ? '4.5' : ''
    if (!app.busy) perform('Searching menus…', search)
  }
}
async function search() {
  const args = {}
  for (const [key, value] of new FormData($('#search'))) {
    if (value.trim()) args[key] = key === 'veg' ? true : ['query','cuisine'].includes(key) ? value.trim() : Number(value)
  }
  const results = $('#results')
  results.replaceChildren()
  const {restaurants} = await tool('search_restaurants', args)
  if (!restaurants.length) results.append(node('p', 'No matching open restaurant. Try another dish or filter.'))
  for (const restaurant of restaurants) {
    const {name,id,cuisine,rating,min_price,eta_minutes} = restaurant
    const openMenu = () => { if (!app.busy) perform('Fetching menu…', () => menu(id, args)) }
    const cover = group('cover-wrap', thumb(cuisine, name),
      node('span', '★ ' + rating, 'cover-pill left'),
      node('span', eta_minutes + ' min', 'cover-pill right'))
    const meta = group('meta-pills',
      node('span', cuisine, 'meta-chip'))
    const linkBtn = button('View menu · ' + id, openMenu, 'card-cta')
    linkBtn.onclick = event => { event.stopPropagation(); openMenu() }
    const foot = group('card-foot', node('strong', 'From ' + money(min_price), 'mono'), linkBtn)
    const info = group('card-body', node('h3', name), meta, foot)
    const card = group('card media-card is-clickable', cover, info)
    card.onclick = openMenu
    results.append(card)
  }
}
submit('#search', () => perform('Searching menus…', search))
submit('#quick-search', () => {
  const q = $('#quick-query')?.value.trim() || ''
  $('#search').elements.query.value = q
  navigate('explore')
})
for (const bubbleBtn of document.querySelectorAll('#cuisine-bubbles .cat-bubble')) {
  bubbleBtn.addEventListener('click', () => {
    for (const other of document.querySelectorAll('#cuisine-bubbles .cat-bubble')) {
      other.classList.toggle('is-active', other === bubbleBtn)
    }
    $('#search').elements.cuisine.value = bubbleBtn.dataset.cuisine || ''
    if (!app.busy) perform('Searching menus…', search)
  })
}
if ($('#surprise-btn')) {
  bind('#surprise-btn', () => {
    if (!app.profile || app.busy) return
    const picks = ['Something spicy under 300', 'A popular South Indian dish', 'A dessert under 150', 'Healthy meal under 350']
    const pick = picks[Math.floor(Math.random() * picks.length)]
    send(pick)
  })
}

// Secondary display filter only. The commerce service rechecks every mutation.
function visible(dish, restaurant, filters) {
  const query = filters.query?.toLowerCase() ?? ''
  const profile = app.profile
  if (![dish.id, dish.name, restaurant.id, restaurant.name].some(s => s.toLowerCase().includes(query))) return false
  if (dish.allergens.some(a => profile.allergens.includes(a))) return false
  if (dish.price > Math.min(profile.budget, filters.max_price ?? Infinity)) return false
  if (dish.eta_minutes > (filters.max_eta_minutes ?? Infinity)) return false
  if (profile.diet === 'jain' && !dish.jain_friendly) return false
  if (profile.diet === 'eggetarian' && dish.veg_type === 'nonveg') return false
  return (!filters.veg && !['jain','veg'].includes(profile.diet)) || dish.veg_type === 'veg'
}
async function menu(restaurant_id, filters) {
  const {restaurant, dishes} = await tool('get_menu', {restaurant_id})
  const results = $('#results')
  const back = button('← Restaurants', () => perform('Searching…', search), 'link')
  results.replaceChildren(group('between', node('h2', restaurant.name), back))
  back.focus()
  results.scrollIntoView({block:'start'})
  if (!restaurant.is_open) {
    results.append(node('p', 'This restaurant has closed.'))
    return
  }
  const matching = dishes.filter(dish => visible(dish, restaurant, filters))
  if (!matching.length) results.append(node('p', 'No dishes match your current filters.'))
  for (const dish of matching) {
    const add = button('Add ' + dish.id, () => edit({dish_id: dish.id}), 'lime card-cta')
    const cover = group('cover-wrap', thumb(restaurant.cuisine, dish.name, dish.name),
      node('span', dish.veg_type.toUpperCase() + (dish.jain_friendly ? ' · JAIN' : ''), 'cover-pill left diet-' + dish.veg_type),
      node('span', dish.eta_minutes + ' min', 'cover-pill right'))
    const spice = 'Spice ' + dish.spice_level + '/5'
    const meta = group('meta-pills',
      node('span', spice, 'meta-chip'),
      ...(dish.rating ? [node('span', '★ ' + dish.rating, 'meta-chip')] : []),
      node('span', dish.allergens.length ? 'Contains ' + dish.allergens.map(allergenName).join(', ') : 'Allergen-free',
        dish.allergens.length ? 'meta-chip warn' : 'meta-chip safe'))
    const foot = group('card-foot', node('strong', money(dish.price), 'mono'), add)
    const info = group('card-body', node('h3', dish.name), meta, foot)
    results.append(group('card media-card', cover, info))
  }
}

const STAGES = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']
const STAGE_LABELS = { PLACED: 'Placed', ACCEPTED: 'Accepted', PREPARING: 'Preparing', OUT_FOR_DELIVERY: 'On the way', DELIVERED: 'Delivered' }
function orderStepper(status) {
  const wrap = group('stepper')
  if (status === 'CANCELLED') {
    wrap.append(node('p', 'Order cancelled', 'stepper-cancelled'))
    return wrap
  }
  const activeIdx = STAGES.indexOf(status)
  STAGES.forEach((stage, idx) => {
    const step = group('step' + (idx <= activeIdx ? ' is-done' : '') + (idx === activeIdx ? ' is-active' : ''))
    step.append(node('span', null, 'step-dot'), node('span', STAGE_LABELS[stage], 'step-label'))
    wrap.append(step)
  })
  return wrap
}
function orderItemsPreview(cart) {
  const wrap = group('order-items')
  for (const item of cart.items) {
    const img = document.createElement('img')
    img.src = dishPhoto(item.name, '')
    img.alt = item.name
    img.width = 40
    img.height = 40
    img.loading = 'lazy'
    const text = group('order-item-text',
      node('strong', `${item.quantity} × ${item.name}`),
      node('span', `${money(item.price)} each`, 'small'))
    const row = group('order-item-row', img, text, node('strong', money(item.quantity * item.price), 'mono'))
    wrap.append(row)
  }
  return wrap
}
function orderCard(order) {
  const state = order.status.toLowerCase().replaceAll('_', ' ')
  const live = !['CANCELLED', 'DELIVERED'].includes(order.status)
  const titleWrap = group('order-title',
    live ? node('span', null, 'live-dot') : node('span', order.status === 'CANCELLED' ? '✕' : '✓', 'done-mark' + (order.status === 'CANCELLED' ? ' is-cancelled' : '')),
    node('h3', state[0].toUpperCase() + state.slice(1)))
  const meta = group('order-meta',
    node('span', new Date(order.created_at).toLocaleString('en-IN'), 'small'),
    node('span', order.order_id.slice(0, 8), 'order-id-pill mono'))
  const card = group('card order-card' + (live ? ' is-live' : ''),
    group('between', titleWrap, node('span', money(order.cart.total), 'badge')),
    meta,
    orderStepper(order.status),
    orderItemsPreview(order.cart))
  card.dataset.order = order.order_id
  card.dataset.status = order.status
  function update(action) {
    return perform('Checking order…', async () => {
      const result = await tool(action, {order_id: order.order_id})
      card.replaceWith(orderCard(result.order))
    })
  }
  if (!['CANCELLED','DELIVERED'].includes(order.status)) {
    const controls = group('choices', button('Track order', () => update('track_order')))
    if (['PLACED','ACCEPTED'].includes(order.status)) {
      controls.append(button('Cancel order', () => {
        controls.replaceChildren(button('Confirm cancellation', () => update('cancel_order'), 'primary'),
          button('Keep order', () => card.replaceWith(orderCard(order))))
      }))
    }
    card.append(controls)
  }
  return card
}
async function orders() {
  events?.close()
  const history = $('#history')
  history.replaceChildren()
  const response = await api('/orders')
  if (!response.orders.length) history.append(node('p', 'No orders yet. Your confirmed meals will appear here.'))
  for (const order of response.orders) history.append(orderCard(order))
  const log = $('#safety-log')
  if (log) {
    log.replaceChildren()
    try {
      const {events: items} = await api('/audit')
      if (!items.length) log.append(node('p', 'No safety events recorded yet.', 'small'))
      for (const item of items.slice(0, 20)) {
        const when = new Date(item.created).toLocaleTimeString('en-IN')
        const row = group('audit-row',
          node('span', when, 'audit-time'),
          node('span', item.event.replaceAll('_', ' '), 'audit-event'),
          node('span', item.detail, 'audit-detail'))
        log.append(row)
      }
    } catch { log.append(node('p', 'Could not load safety log.', 'small')) }
  }
  const storage = $('#storage-check')
  if (storage) {
    storage.replaceChildren()
    try {
      const info = await api('/storage')
      const modeText = info.mode === 'persistent'
        ? 'Persistent disk'
        : info.mode === 'ephemeral'
          ? 'Ephemeral (/tmp — resets on server sleep)'
          : 'In-memory'
      storage.append(
        group('audit-row', node('span', 'Engine', 'audit-event'), node('span', info.engine + ' · ' + modeText, 'audit-detail')),
        group('audit-row', node('span', 'Catalog', 'audit-event'), node('span', `${info.catalog.restaurants} restaurants · ${info.catalog.dishes} dishes · ${info.catalog.intents} intents`, 'audit-detail')),
        group('audit-row', node('span', 'Your data', 'audit-event'), node('span', `${info.account.orders} orders · ${info.account.cartLines} cart items · ${info.account.auditEvents} audit events`, 'audit-detail'))
      )
    } catch { storage.append(node('p', 'Could not load storage status.', 'small')) }
  }
  const status = $('#updates')
  status.textContent = 'Simulated deliveries. Refresh for updates.'
  if (!$('#orders').hidden) watchOrders()
}
// Chat and order history share a single authenticated stream per tab.
function watchOrders() {
  if (!window.EventSource || (events && events.readyState !== EventSource.CLOSED)) return
  const history = $('#history')
  const status = $('#updates')
  const stream = new EventSource('/api/orders/events')
  events = stream
  stream.onmessage = event => {
    if (events !== stream || stream.readyState === EventSource.CLOSED) return
    const incoming = JSON.parse(event.data)
    for (const badge of document.querySelectorAll('.live-order')) {
      const latest = incoming.find(order => order.order_id === badge.dataset.order)
      if (!latest) continue
      badge.dataset.status = latest.status
      const label = 'Live status · ' + latest.status.replaceAll('_', ' ')
      if (badge.textContent !== label) badge.textContent = label
    }
    if ($('#orders').hidden) return
    status.textContent = 'Live updates on · Simulated deliveries'
    const current = [...history.querySelectorAll('[data-order]')]
    if (incoming.length !== current.length || incoming.some((o,i) =>
      current[i].dataset.order !== o.order_id || current[i].dataset.status !== o.status)) {
      if (!app.busy) perform('Updating orders…', orders)
    }
  }
  stream.onerror = () => {
    stream.close()
    if (events !== stream) return
    status.textContent = 'Live updates paused. Refresh to reconnect.'
    for (const badge of document.querySelectorAll('.live-order')) {
      badge.textContent = 'Updates paused · Last status ' + badge.dataset.status.replaceAll('_', ' ')
    }
  }
}
bind('#refresh', () => perform('Refreshing orders…', orders))

perform('Opening Twiggy…', async () => {
  try {
    await enter(await api('/profile'))
  } catch (error) {
    if (!app.profile) signOut()
    if (error.status !== 401) throw error
  }
})
