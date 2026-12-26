import { $, node, button, group, money, allergenName, mountFields, profileInput, receipt } from './ui.js'
import { initSplash, fireConfetti, initInteractiveFx, popElement, animateNumber, syncSegThumb, flyToCart } from './fx.js'

const app = {
  profile: null,
  cart: null,
  signup: false,
  busy: false,
  confirmationId: null,
  speakReplies: false,
  celebrated: new Set(),
  mode: 'Delivery',
  currentPage: 'dashboard'
}

initSplash()
initInteractiveFx()

// Theme Management
const savedTheme = (() => { try { return localStorage.getItem('twiggy-theme') } catch { return null } })()
function setThemeState(next) {
  document.documentElement.dataset.theme = next
  const glyph = next === 'dark' ? '☀' : '☾'
  const icon = $('#theme-icon')
  if (icon) icon.textContent = glyph
  for (const id of ['theme-toggle-welcome', 'theme-toggle-mobile']) {
    const el = $('#' + id)
    if (el) el.textContent = glyph
  }
  const toggle = $('#theme-toggle')
  if (toggle) toggle.setAttribute('aria-pressed', String(next === 'light'))
  const meta = document.querySelector('meta[name=theme-color]')
  if (meta) meta.setAttribute('content', next === 'dark' ? '#0E0E10' : '#E9ECEF')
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
    setTimeout(() => wipe.classList.remove('is-wiping'), 490)
  } else {
    setThemeState(next)
  }
}
applyTheme(savedTheme || 'dark', false)

const modal = $('#profile-modal')
const messageInput = $('#message')
const mobile = matchMedia('(max-width: 820px)')
let events

function randomId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}
const chatId = randomId()
const dietNames = { veg: 'Vegetarian', jain: 'Jain', eggetarian: 'Eggetarian', nonveg: 'Non-vegetarian' }

// Exact 46-dish authentic photo map matching twiggy_genie_v1/dishes.json
const CUISINES = [
  { name: 'All', value: '', img: '/art/veg-thali.jpg' },
  { name: 'South Indian', value: 'South Indian', img: '/art/masala-dosa.jpg' },
  { name: 'North Indian', value: 'North Indian', img: '/art/butter-chicken.jpg' },
  { name: 'Biryani', value: 'Biryani', img: '/art/hyderabadi-biryani.jpg' },
  { name: 'Chinese', value: 'Chinese', img: '/art/hakka-noodles.jpg' },
  { name: 'Street Food', value: 'Street Food', img: '/art/pani-puri.jpg' },
  { name: 'Healthy', value: 'Healthy', img: '/art/quinoa-salad.jpg' },
  { name: 'Seafood', value: 'Seafood', img: '/art/prawn-curry.jpg' },
  { name: 'Desserts', value: 'Desserts', img: '/art/gulab-jamun.jpg' }
]
const cuisineArt = {
  'South Indian': '/art/masala-dosa.jpg',
  'North Indian': '/art/butter-chicken.jpg',
  Chinese: '/art/hakka-noodles.jpg',
  Biryani: '/art/hyderabadi-biryani.jpg',
  'Street Food': '/art/pani-puri.jpg',
  Seafood: '/art/prawn-curry.jpg',
  Healthy: '/art/quinoa-salad.jpg',
  Desserts: '/art/gulab-jamun.jpg'
}
const photoCache = new Map()
function dishPhoto(name, cuisine = '') {
  const key = (name || '') + '|' + (cuisine || '')
  const cached = photoCache.get(key)
  if (cached) return cached
  const url = resolveDishPhoto(name, cuisine)
  if (photoCache.size > 500) photoCache.clear()
  photoCache.set(key, url)
  return url
}
function resolveDishPhoto(name, cuisine = '') {
  const n = (name || '').toLowerCase()
  if (n.includes('mysore masala dosa')) return '/art/mysore-masala-dosa.jpg'
  if (n.includes('masala dosa') || n.includes('dosa')) return '/art/masala-dosa.jpg'
  if (n.includes('idli')) return '/art/idli.jpg'
  if (n.includes('medu vada') || (n.includes('vada') && !n.includes('pav'))) return '/art/vada.jpg'
  if (n.includes('upma')) return '/art/rava-upma.jpg'
  if (n.includes('aloo paratha') || n.includes('paratha')) return '/art/aloo-paratha.jpg'
  if (n.includes('bhel puri')) return '/art/bhel-puri.jpg'
  if (n.includes('pani puri')) return '/art/pani-puri.jpg'
  if (n.includes('pav bhaji')) return '/art/pav-bhaji.jpg'
  if (n.includes('vada pav')) return '/art/vada-pav.jpg'
  if (n.includes('dabeli')) return '/art/dabeli.jpg'
  if (n.includes('kathi roll')) return '/art/kathi-roll.jpg'
  if (n.includes('butter chicken')) return '/art/butter-chicken.jpg'
  if (n.includes('chettinad')) return '/art/chettinad-chicken.jpg'
  if (n.includes('chilli paneer')) return '/art/chilli-paneer.jpg'
  if (n.includes('brownie')) return '/art/brownie.jpg'
  if (n.includes('chole bhature')) return '/art/chole-bhature.jpg'
  if (n.includes('crab')) return '/art/crab-masala.jpg'
  if (n.includes('dal makhani')) return '/art/dal-makhani.jpg'
  if (n.includes('egg biryani')) return '/art/egg-biryani.jpg'
  if (n.includes('mutton biryani')) return '/art/mutton-biryani.jpg'
  if (n.includes('paneer biryani')) return '/art/paneer-biryani.jpg'
  if (n.includes('veg dum biryani') || n.includes('veg biryani')) return '/art/veg-biryani.jpg'
  if (n.includes('biryani')) return '/art/hyderabadi-biryani.jpg'
  if (n.includes('fried rice')) return '/art/fried-rice.jpg'
  if (n.includes('fish fry')) return '/art/fish-fry.jpg'
  if (n.includes('custard')) return '/art/custard.jpg'
  if (n.includes('grilled chicken bowl')) return '/art/grilled-chicken-bowl.jpg'
  if (n.includes('gulab jamun')) return '/art/gulab-jamun.jpg'
  if (n.includes('rasmalai')) return '/art/rasmalai.jpg'
  if (n.includes('chikki')) return '/art/peanut-chikki.jpg'
  if (n.includes('jeera rice')) return '/art/jeera-rice.jpg'
  if (n.includes('lemon rice')) return '/art/lemon-rice.jpg'
  if (n.includes('kadai paneer')) return '/art/kadai-paneer.jpg'
  if (n.includes('kung pao')) return '/art/kung-pao-chicken.jpg'
  if (n.includes('khichdi')) return '/art/millet-khichdi.jpg'
  if (n.includes('paneer butter masala')) return '/art/paneer-butter-masala.jpg'
  if (n.includes('paneer tikka')) return '/art/paneer-tikka.jpg'
  if (n.includes('prawn')) return '/art/prawn-curry.jpg'
  if (n.includes('quinoa')) return '/art/quinoa-salad.jpg'
  if (n.includes('rogan josh')) return '/art/rogan-josh.jpg'
  if (n.includes('sprouts')) return '/art/sprouts-chaat.jpg'
  if (n.includes('hakka') || n.includes('noodles')) return '/art/hakka-noodles.jpg'
  if (n.includes('manchurian')) return '/art/manchurian.jpg'
  if (n.includes('thali')) return '/art/veg-thali.jpg'
  return cuisineArt[cuisine] || '/art/hyderabadi-biryani.jpg'
}
function thumb(cuisine, label = '', dishName = '') {
  const img = node('img', null, 'cover-art')
  img.src = dishPhoto(dishName || label, cuisine)
  img.alt = label
  img.width = 480
  img.height = 300
  img.loading = 'lazy'
  img.decoding = 'async'
  img.onerror = () => { img.src = '/art/' + (cuisine || 'biryani').toLowerCase().replaceAll(' ', '-') + '.svg' }
  return img
}

// API & Streaming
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

async function readReply(body, onProgress) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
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
const bind = (selector, fn) => { const el = $(selector); if (el) el.onclick = fn }
function submit(selector, fn) {
  const el = $(selector)
  if (!el) return
  el.onsubmit = event => {
    event.preventDefault()
    if (!app.busy) fn(event.currentTarget)
  }
}

bind('#notice', () => { $('#notice').textContent = '' })
const toggleTheme = () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', true)
bind('#theme-toggle', toggleTheme)
bind('#theme-toggle-welcome', toggleTheme)
bind('#theme-toggle-mobile', toggleTheme)

// Mode segmented toggle (Delivery / Dine In / Takeaway) with animated sliding thumb
const segWrap = document.querySelector('.mode-seg')
for (const btn of document.querySelectorAll('.mode-seg button')) {
  btn.addEventListener('click', () => {
    app.mode = btn.dataset.mode
    for (const other of document.querySelectorAll('.mode-seg button')) {
      const on = other === btn
      other.classList.toggle('is-active', on)
      other.setAttribute('aria-selected', String(on))
    }
    syncSegThumb(segWrap)
  })
}
addEventListener('resize', () => syncSegThumb(segWrap), { passive: true })

// Auth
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
  $('#welcome').hidden = false
  for (const id of ['messages', 'cart', 'history', 'results', 'preferences', 'profile-fields', 'prompts', 'dash-popular', 'dash-orders', 'orders-kpis']) {
    const el = $('#' + id)
    if (el) el.replaceChildren()
  }
  $('#intro').hidden = false
  for (const form of document.forms) form.reset()
  switchAuth(false)
}
function renderAddressBox(profile) {
  const host = $('#preferences')
  const pin = document.createElement('span')
  pin.className = 'pref-line'
  pin.textContent = '📍 ' + profile.address + ', ' + profile.city
  const etaLine = document.createElement('span')
  etaLine.className = 'pref-line'
  const lead = app.cart?.eta_minutes ? app.cart.eta_minutes + ' min est.' : 'Ready to order'
  const tail = profile.allergens.length ? 'Avoid ' + profile.allergens.map(allergenName).join(', ') : dietNames[profile.diet]
  etaLine.textContent = '⏱ ' + lead + ' · ' + tail
  host.replaceChildren(pin, etaLine)
  const chip = $('#budget-chip')
  if (chip) chip.textContent = money(profile.budget) + ' MAX'
}
function renderCuisineStrip(hostId, onSelect) {
  const host = $('#' + hostId)
  if (!host) return
  host.replaceChildren(...CUISINES.map((c, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'cat-bubble' + (idx === 0 ? ' is-active' : '')
    btn.dataset.cuisine = c.value
    const ring = node('span', null, 'cat-ring')
    const img = document.createElement('img')
    img.src = c.img
    img.alt = ''
    img.width = img.height = 58
    img.loading = 'lazy'
    ring.append(img)
    btn.append(ring, node('span', c.name))
    btn.onclick = () => onSelect(c.value, btn)
    return btn
  }))
}
function selectCuisineBubble(cuisine) {
  for (const btn of document.querySelectorAll('#cuisine-bubbles .cat-bubble')) {
    btn.classList.toggle('is-active', (btn.dataset.cuisine || '') === cuisine)
  }
}

async function enter(profile) {
  app.profile = profile
  resetRescue()
  $('#rescue-budget').max = $('#rescue-budget').placeholder = String(profile.budget)
  $('#credentials').reset()
  $('#desk').hidden = $('nav').hidden = $('#account').hidden = false
  $('#welcome').hidden = true
  $('#scope').textContent = 'Open restaurants with matching dishes in ' + profile.city + '.'
  $('#location').textContent = 'Genie · ' + profile.city
  $('#dash-cat-accent').textContent = '8 Cuisines'
  $('#dash-dish-accent').textContent = dietNames[profile.diet] + ' · ≤ ' + money(profile.budget)
  const liveCity = $('#live-city')
  const liveMeta = $('#live-meta')
  if (liveCity) liveCity.textContent = profile.city
  if (liveMeta) liveMeta.textContent = dietNames[profile.diet] + ' · ≤ ' + money(profile.budget) + ' · Zero delivery fee'
  renderAddressBox(profile)
  requestAnimationFrame(() => syncSegThumb(segWrap))

  renderCuisineStrip('dash-categories', value => {
    $('#search').elements.cuisine.value = value
    selectCuisineBubble(value)
    navigate('explore')
  })
  renderCuisineStrip('cuisine-bubbles', value => {
    $('#search').elements.cuisine.value = value
    selectCuisineBubble(value)
    if (!app.busy) perform('Filtering menus…', search)
  })

  const defaultPrompts = ['Something spicy under 300', 'A dessert under 150', 'My usual']
  if (profile.city === 'Bengaluru') defaultPrompts.unshift('Add D0001')
  else defaultPrompts.unshift('Show options for lunch')
  $('#prompts').replaceChildren(...defaultPrompts.map(prompt => button(prompt, () => send(prompt))))
  api('/suggestions').then(({ slot, prompts }) => {
    if (!app.profile || !Array.isArray(prompts) || !prompts.length) return
    $('#location').textContent = 'Genie · ' + profile.city + ' · ' + slot[0].toUpperCase() + slot.slice(1)
    $('#prompts').replaceChildren(...prompts.slice(0, 4).map(prompt => button(prompt, () => send(prompt))))
  }).catch(() => {})

  $('#intro').hidden = $('#messages').childElementCount > 0
  showPage('dashboard')
  await Promise.all([loadCart(), loadDashboard()])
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
const doLogout = () => perform('Signing out…', async () => {
  await api('/logout', {})
  signOut()
})
bind('#logout', doLogout)
bind('#rail-logout', doLogout)

function editProfile() {
  if (app.busy) return
  mountFields($('#profile-fields'), app.profile)
  $('#settings-error').textContent = ''
  modal.showModal()
}
bind('#edit', editProfile)
bind('#account', editProfile)
bind('#account-mobile', editProfile)
bind('#close', () => modal.close())
submit('#settings', form => perform('Updating your profile…', async () => {
  const profile = await api('/profile', profileInput(new FormData(form)), 'PUT')
  modal.close()
  clearConfirmation()
  $('#messages').replaceChildren()
  await enter(profile)
}))

// Navigation
function showPage(page) {
  if (page === 'basket' && !mobile.matches) page = app.currentPage || 'dashboard'
  app.currentPage = page
  for (const tab of document.querySelectorAll('nav [data-page]')) {
    if (tab.dataset.page === page) tab.setAttribute('aria-current', 'page')
    else tab.removeAttribute('aria-current')
  }
  $('#desk').classList.toggle('show-cart', page === 'basket')
  for (const name of ['dashboard', 'chat', 'orders', 'explore']) {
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
  if (page === 'chat') bottom()
}
function navigate(page) {
  return perform('Loading…', async () => {
    showPage(page)
    if (page === 'dashboard') await loadDashboard()
    if (page === 'explore') await search()
    if (page === 'orders') await orders()
    if (page === 'basket' || page === 'chat') await loadCart()
  })
}
for (const tab of document.querySelectorAll('[data-page]')) {
  tab.onclick = () => navigate(tab.dataset.page)
}
bind('#dash-more-cats', () => navigate('explore'))
bind('#dash-more-dishes', () => navigate('explore'))
bind('#dash-more-orders', () => navigate('orders'))
bind('#dash-ask-genie', () => navigate('chat'))
mobile.onchange = () => {
  if (!mobile.matches && $('#desk').classList.contains('show-cart')) showPage('dashboard')
}

submit('#quick-search', () => {
  const q = $('#quick-query')?.value.trim() || ''
  $('#search').elements.query.value = q
  navigate('explore')
})

// Dashboard Data Loader (Live MCP Catalog + Orders!)
async function loadDashboard() {
  if (!app.profile) return
  const popHost = $('#dash-popular')
  if (!popHost.childElementCount) {
    popHost.replaceChildren(...Array.from({ length: 4 }, () => group('skeleton-card')))
  }
  try {
    const { restaurants } = await tool('search_restaurants', {})
    popHost.replaceChildren()
    const picked = []
    const seenCuisines = new Set()
    const prioritized = [...restaurants].sort((a, b) => {
      const aDes = a.cuisine === 'Desserts' ? 1 : 0
      const bDes = b.cuisine === 'Desserts' ? 1 : 0
      return aDes - bDes || b.rating - a.rating
    })
    for (const r of prioritized) {
      if (seenCuisines.has(r.cuisine) && prioritized.length >= 4) continue
      try {
        const { dishes } = await tool('get_menu', { restaurant_id: r.id })
        const safe = dishes.filter(d => visible(d, r, {}))
        if (safe.length) {
          picked.push({ dish: safe[0], restaurant: r })
          seenCuisines.add(r.cuisine)
        }
      } catch {}
      if (picked.length >= 4) break
    }
    if (!picked.length) {
      popHost.append(node('p', 'No safe dishes found for your current profile.', 'small'))
    } else {
      const frag = document.createDocumentFragment()
      for (const { dish, restaurant } of picked) {
        const photoUrl = dishPhoto(dish.name, restaurant.cuisine)
        const img = document.createElement('img')
        img.src = photoUrl
        img.alt = dish.name
        img.className = 'pop-img'
        img.width = img.height = 80
        img.decoding = 'async'
        const addBtn = button('+', () => {
          flyToCart(img, photoUrl)
          edit({ dish_id: dish.id })
        }, 'pop-add')
        addBtn.setAttribute('aria-label', 'Add ' + dish.name)
        const vegDot = node('span', null, 'diet-dot ' + dish.veg_type)
        vegDot.setAttribute('aria-label', dish.veg_type)
        const card = group('pop-card',
          node('span', null, 'pop-glow'),
          img,
          group('pop-title-row', vegDot, node('h3', dish.name)),
          node('span', restaurant.name, 'pop-sub'),
          node('strong', money(dish.price), 'pop-price'),
          group('pop-foot',
            node('span', '★ ' + (dish.rating || restaurant.rating) + ' · ' + dish.eta_minutes + 'm', 'pop-rate'),
            addBtn))
        frag.append(card)
      }
      popHost.append(frag)
    }
  } catch { popHost.replaceChildren() }

  try {
    const { orders: list } = await api('/orders')
    const host = $('#dash-orders')
    host.replaceChildren()
    $('#dash-order-accent').textContent = list.length + (list.length === 1 ? ' order' : ' orders')
    if (!list.length) {
      const empty = group('empty-report',
        node('span', 'No orders yet — ask Genie for dinner or tap + on a dish above.', 'small'),
        button('Ask Genie', () => navigate('chat'), 'btn-coral'))
      host.append(empty)
      return
    }
    for (const o of list.slice(0, 4)) {
      const first = o.cart.items[0]
      const img = document.createElement('img')
      img.src = dishPhoto(first?.name || '', '')
      img.alt = ''
      img.width = img.height = 32
      img.loading = 'lazy'
      const statusText = o.status.toLowerCase().replaceAll('_', ' ')
      const pill = node('span', statusText[0].toUpperCase() + statusText.slice(1), 'status-pill ' + o.status.toLowerCase())
      const row = group('report-row',
        group('report-dish', img, node('span', first ? (o.cart.items.length > 1 ? first.name + ' +' + (o.cart.items.length - 1) : first.name) : 'Order')),
        node('span', '#' + o.order_id.slice(0, 8), 'mono r-id small'),
        node('span', app.profile.city, 'r-addr small'),
        node('strong', money(o.cart.total), 'mono'),
        pill)
      row.onclick = () => navigate('orders')
      row.style.cursor = 'pointer'
      host.append(row)
    }
  } catch {}
}

// Cart & Ticket Panel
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
  const tabLbl = $('#cart-tab-label')
  if (tabLbl) tabLbl.textContent = count ? 'Cart (' + count + ')' : 'Cart'
  popElement($('#count'))
  $('#preview').disabled = !count || cart.issues.length > 0
  animateNumber($('#sub-total'), cart.total, money)
  $('#del-fee').textContent = '₹0'
  animateNumber($('#grand-total'), cart.total, money)
  const meter = $('#budget-meter-fill')
  if (meter && app.profile) {
    const pct = Math.min(100, Math.round((cart.total / Math.max(1, app.profile.budget)) * 100))
    meter.style.width = pct + '%'
    meter.dataset.zone = pct >= 95 ? 'high' : pct >= 70 ? 'mid' : 'safe'
  }
  if (app.profile) renderAddressBox(app.profile)

  const content = $('#cart')
  content.replaceChildren()
  if (!count) {
    const icon = node('img')
    icon.src = '/mark.svg'
    icon.alt = ''
    icon.width = icon.height = 44
    content.append(group('empty', icon, node('strong', 'Your ticket is empty'),
      node('p', 'Pick a dish or ask Genie.', 'small'),
      button('Browse menus', () => navigate('explore'), 'link')))
    return
  }
  for (const item of cart.items) {
    const change = quantity => edit({ dish_id: item.id, mode: 'set', quantity })
    const minus = button('−', () => change(item.quantity - 1))
    const plus = button('+', () => change(item.quantity + 1))
    minus.setAttribute('aria-label', 'Decrease ' + item.name)
    plus.setAttribute('aria-label', 'Increase ' + item.name)
    plus.disabled = item.quantity >= 50
    const pic = document.createElement('img')
    pic.src = dishPhoto(item.name, '')
    pic.alt = item.name
    pic.className = 'cart-thumb'
    pic.width = pic.height = 46
    pic.loading = 'lazy'
    const del = button('×', () => change(0), 'cart-pill-del')
    del.setAttribute('aria-label', 'Remove ' + item.id)
    content.append(group('item',
      pic,
      group('cart-item-mid',
        node('strong', item.name),
        node('span', money(item.price) + ' · ' + item.id, 'small'),
        group('qty-row', minus, node('span', String(item.quantity)), plus)),
      del))
  }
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
    $('#cart').replaceChildren(button('Retry cart', () => perform('Loading…', loadCart), 'view-more'))
    throw err
  }
}
function edit(change) {
  return perform('Updating cart…', async () => {
    clearConfirmation()
    if (!app.cart) await loadCart()
    try {
      const next = await tool('add_to_cart', { ...change, expected_version: app.cart.version })
      renderCart(next.cart)
      if (mobile.matches) showPage('basket')
    } catch (err) {
      if (app.profile) await loadCart()
      throw err
    }
  })
}
bind('#preview', () => send('preview my cart'))

// Cart Rescue
function toggleRescue(open) {
  $('#rescue-body').hidden = !open
  $('#rescue-toggle').setAttribute('aria-expanded', String(open))
}
function openRescue() {
  toggleRescue(true)
  $('#rescue').hidden = false
  $('#rescue-budget').focus()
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
  const { reasons, suggestions, message } = await api('/rescue', limits)
  for (const [key, value] of new FormData(form)) if ((Number(value) || undefined) !== limits[key]) return
  for (const reason of reasons) results.append(node('p', reason, 'issue small'))
  results.append(node('p', message || (suggestions.length ? 'Available swaps' : 'No matching swap.'), 'small'))
  for (const offer of suggestions) {
    const { before, after, restaurant, total, eta_minutes } = offer
    const describe = item => item.quantity + ' × ' + item.name + ' (' + item.id + ') · ' + money(item.quantity * item.price)
    const allergens = after.allergens.length ? 'Contains ' + after.allergens.map(allergenName).join(', ') : 'No listed allergens'
    const apply = button('Apply swap', () => applySwap(offer), 'btn-demo apply-swap')
    results.append(group('proposal',
      node('p', 'Replace ' + describe(before), 'small'),
      node('strong', 'With ' + describe(after)),
      node('p', restaurant + ' · ' + after.veg_type + (after.jain_friendly ? ' · Jain' : ''), 'small'),
      node('p', allergens, 'small'),
      node('strong', 'Cart total ' + money(total) + ' · ' + eta_minutes + ' min'), apply))
  }
  results.scrollIntoView({ block: 'nearest' })
}))
function applySwap(offer) {
  return perform('Applying swap…', async () => {
    clearConfirmation()
    $('#rescue-results').replaceChildren()
    try {
      const { cart } = await api('/rescue/apply', { proposal_id: offer.proposal_id, consent: true })
      renderCart(cart)
      $('#rescue-status').textContent = 'Swapped ' + offer.before.id + ' for ' + offer.after.id + '. Review your new ' + money(cart.total) + ' ticket.'
      $('#preview').focus()
    } catch (err) {
      if (app.profile) await loadCart()
      throw err
    }
  })
}

// Chat & Assistant Orb
function setOrbActive(on, text) {
  const orb = $('#assistant-orb')
  if (orb) orb.classList.toggle('is-active', on)
  const st = $('#orb-status')
  if (st && text) st.textContent = text
}
function bottom() {
  const conv = $('#conversation')
  conv.scrollTo({ top: conv.scrollHeight, behavior: 'smooth' })
}
const scrollBtn = $('#scroll-bottom')
const convEl = $('#conversation')
if (scrollBtn && convEl) {
  convEl.addEventListener('scroll', () => {
    scrollBtn.hidden = convEl.scrollHeight - convEl.scrollTop - convEl.clientHeight < 140
  }, { passive: true })
  scrollBtn.addEventListener('click', () => { bottom(); scrollBtn.hidden = true })
}
function bubble(text, user = false) {
  const block = group(user ? 'message user' : 'message')
  if (!user) block.append(group('genie-head', node('span', 'T', 'genie-orb'), node('strong', 'Genie', 'tag')))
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
  setOrbActive(true, 'Checking live menus & guardrails…')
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
    setOrbActive(false, 'Ready · English, Hinglish, Tanglish & Kanglish')
  }
}
function renderReply(reply, block) {
  if (reply.cart) {
    renderCart(reply.cart)
    if (reply.cart.issues?.length) {
      block.append(button('Rescue my cart', () => { showPage('chat'); openRescue() }, 'choice'))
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
      img.width = img.height = 46
      img.loading = 'lazy'
      card.append(img, group('choice-meta', node('strong', dish.name), node('span', `Add ${dish.id} · ${money(dish.price)}`, 'small')))
      card.addEventListener('click', () => send('Add ' + dish.id))
      list.append(card)
    }
    block.append(list)
  }
  if (reply.preview && ['preview', 'confirm_again'].includes(reply.kind)) {
    app.confirmationId = reply.preview.confirmation_id
    const title = reply.kind === 'preview' ? 'Yes, confirm' : 'Yes, place order'
    const actions = group('choices approval-actions', button(title, () => send('yes'), 'primary'), button('No, stop', () => send('no')))
    actions.id = 'consent'
    const expiry = new Date(reply.preview.expires_at).toLocaleTimeString('en-IN')
    block.append(group('approval-gate',
      node('span', reply.kind === 'confirm_again' ? 'Second confirmation required (> ₹2,000)' : 'Human approval required', 'gate-label'),
      receipt(reply.preview.cart),
      node('p', 'Expires at ' + expiry, 'small'),
      actions))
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
    reply.trace.forEach((name, idx) => steps.append(group('trace-chip', node('span', String(idx + 1), 'trace-idx'), node('span', name.replaceAll('_', ' ')))))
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
    const payload = { message }
    if (/^yes[.!?]*$/i.test(message.trim()) && app.confirmationId) payload.confirmation_id = app.confirmationId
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
      if (app.profile) messageInput.focus({ preventScroll: true })
    }
  })
}
submit('#composer', () => { app.speakReplies = false; send(messageInput.value.trim()) })
for (const btn of document.querySelectorAll('[data-agent]')) {
  btn.addEventListener('click', () => { if (!app.busy && app.profile) send(btn.dataset.agent) })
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

// Voice Input & Waveform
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
  if (wrap && !wrap.childElementCount) for (let i = 0; i < 24; i++) wrap.append(document.createElement('i'))
  return wrap ? [...wrap.children] : []
}
function setMicState(state) {
  const btn = $('#voice-in')
  if (!btn) return
  btn.dataset.state = state
  btn.setAttribute('aria-label', state === 'listening' ? 'Stop recording' : 'Speak order')
}
function setVoiceStage(mode, label, sub, stream) {
  const stage = $('#voice-stage')
  if (!stage) return
  stage.hidden = false
  stage.dataset.mode = mode
  $('#voice-label').textContent = label
  $('#voice-sub').textContent = sub
  setMicState(mode === 'listening' ? 'listening' : 'idle')
  setOrbActive(true, label)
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
      src.connect(analyser)
      const wave = new Uint8Array(analyser.fftSize)
      const tick = () => {
        if (stage.hidden) return
        analyser.getByteTimeDomainData(wave)
        const step = Math.max(1, Math.floor(wave.length / bars.length))
        for (let i = 0; i < bars.length; i++) {
          let peak = 0
          for (let j = 0; j < step; j++) peak = Math.max(peak, Math.abs((wave[i * step + j] - 128) / 128))
          bars[i].style.height = Math.max(4, Math.min(36, Math.round(4 + peak * 96))) + 'px'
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
      bars[i].style.height = Math.round(4 + Math.abs(Math.sin(t + i * 0.42)) * 28 * (0.45 + 0.55 * falloff)) + 'px'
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
  setOrbActive(false, 'Ready · English, Hinglish, Tanglish & Kanglish')
}
bind('#voice-stop', () => {
  if (localRecorder) { try { localRecorder.stop() } catch {} return }
  if (activeRec) { try { activeRec.stop() } catch {} activeRec = null; hideVoiceStage(); return }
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
      if (info?.status === 'progress' && typeof info.progress === 'number')
        $('#voice-sub').textContent = `Loading speech model… ${Math.round(info.progress)}%`
    }
  })
  return whisperPipe
}
async function decodeAudio16k(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext
  const ctx = new Ctx()
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * 16000)), 16000)
    const src = offline.createBufferSource()
    src.buffer = decoded
    src.connect(offline.destination)
    src.start(0)
    return (await offline.startRendering()).getChannelData(0)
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
  if (localRecorder) { try { localRecorder.stop() } catch {} return }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    $('#notice').textContent = 'Voice recording is not supported in this browser. Type your order instead.'
    return
  }
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  } catch {
    $('#notice').textContent = 'Microphone access was blocked. Allow mic in browser settings and retry.'
    return
  }
  const chunks = []
  const recorder = new MediaRecorder(stream)
  localRecorder = recorder
  getWhisper().catch(() => {})
  const finishTimer = setTimeout(() => { if (recorder.state === 'recording') recorder.stop() }, 15000)
  recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data) }
  recorder.onstop = async () => {
    clearTimeout(finishTimer)
    localRecorder = null
    for (const track of stream.getTracks()) track.stop()
    $('#voice-in').disabled = true
    setVoiceStage('processing', 'Transcribing', 'Processing locally')
    try {
      const [pipe, audio] = await Promise.all([getWhisper(), decodeAudio16k(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))])
      if (!hasSpeechEnergy(audio)) { hideVoiceStage(); $('#notice').textContent = 'No speech heard. Retry and tap Stop.'; return }
      const spoken = String((await pipe(audio, { chunk_length_s: 30, stride_length_s: 5 }))?.text || '').replace(/\[.*?\]/g, '').trim()
      hideVoiceStage()
      if (!spoken) { $('#notice').textContent = 'No speech heard.'; return }
      messageInput.value = spoken
      app.speakReplies = true
      await send(spoken)
    } catch (err) {
      hideVoiceStage()
      $('#notice').textContent = 'Local voice failed (' + (err?.message || 'blocked') + '). Type instead.'
    } finally {
      $('#voice-in').disabled = false
      setMicState('idle')
    }
  }
  setVoiceStage('listening', 'Listening', 'Speak now, then tap Stop', stream)
  recorder.start(250)
}
bind('#voice-in', async () => {
  if (localRecorder) { try { localRecorder.stop() } catch {} return }
  if (preferLocalVoice) { await startLocalVoice(); return }
  if (activeRec) { try { activeRec.stop() } catch {} activeRec = null; hideVoiceStage(); return }
  let micStream = null
  if (navigator.mediaDevices?.getUserMedia) {
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: true }) }
    catch { $('#notice').textContent = 'Microphone access blocked.'; return }
  }
  const rec = new SpeechRecognitionAPI()
  activeRec = rec
  rec.lang = 'en-IN'
  rec.interimResults = true
  setVoiceStage('listening', 'Listening…', 'Speak your order', micStream)
  let finalTranscript = ''
  rec.onresult = event => {
    let interim = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const chunk = event.results[i][0]?.transcript || ''
      if (event.results[i].isFinal) finalTranscript += chunk + ' '
      else interim += chunk
    }
    const live = (finalTranscript + interim).trim()
    if (live) { messageInput.value = live; $('#voice-sub').textContent = '“' + live + '”' }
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
    if (['network', 'service-not-allowed', 'no-speech'].includes(code)) {
      preferLocalVoice = true
      activeRec = null
      try { rec.abort() } catch {}
      startLocalVoice()
      return
    }
    hideVoiceStage()
    $('#notice').textContent = 'Could not capture voice (' + (code || 'unknown') + ').'
  }
  rec.onend = () => {
    if (micStream) { for (const t of micStream.getTracks()) t.stop(); micStream = null }
    if (activeRec === rec) { activeRec = null; if (!localRecorder) hideVoiceStage() }
  }
  try { rec.start() } catch { activeRec = null; hideVoiceStage() }
})

// Restaurants & Menus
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
    if (value.trim()) args[key] = key === 'veg' ? true : ['query', 'cuisine'].includes(key) ? value.trim() : Number(value)
  }
  selectCuisineBubble(args.cuisine || '')
  const results = $('#results')
  results.replaceChildren()
  const { restaurants } = await tool('search_restaurants', args)
  if (!restaurants.length) results.append(node('p', 'No matching open restaurant. Try another dish or filter.'))
  for (const restaurant of restaurants) {
    const { name, id, cuisine, rating, min_price, eta_minutes } = restaurant
    const openMenu = () => { if (!app.busy) perform('Fetching menu…', () => menu(id, args)) }
    const cover = group('cover-wrap', thumb(cuisine, name),
      node('span', '★ ' + rating, 'cover-pill left'),
      node('span', eta_minutes + ' min', 'cover-pill right'))
    const linkBtn = button('View menu', openMenu, 'card-cta')
    linkBtn.onclick = event => { event.stopPropagation(); openMenu() }
    const card = group('media-card is-clickable', cover,
      group('card-body', node('h3', name), group('meta-pills', node('span', cuisine, 'meta-chip')),
        group('card-foot', node('strong', 'From ' + money(min_price), 'mono'), linkBtn)))
    card.onclick = openMenu
    results.append(card)
  }
}
submit('#search', () => perform('Searching menus…', search))

function visible(dish, restaurant, filters) {
  const query = filters.query?.toLowerCase() ?? ''
  const profile = app.profile
  if (![dish.id, dish.name, restaurant.id, restaurant.name].some(s => s.toLowerCase().includes(query))) return false
  if (dish.allergens.some(a => profile.allergens.includes(a))) return false
  if (dish.price > Math.min(profile.budget, filters.max_price ?? Infinity)) return false
  if (dish.eta_minutes > (filters.max_eta_minutes ?? Infinity)) return false
  if (profile.diet === 'jain' && !dish.jain_friendly) return false
  if (profile.diet === 'eggetarian' && dish.veg_type === 'nonveg') return false
  return (!filters.veg && !['jain', 'veg'].includes(profile.diet)) || dish.veg_type === 'veg'
}
async function menu(restaurant_id, filters) {
  const { restaurant, dishes } = await tool('get_menu', { restaurant_id })
  const results = $('#results')
  const back = button('← Restaurants', () => perform('Searching…', search), 'view-more')
  results.replaceChildren(group('between', node('h2', restaurant.name), back))
  back.focus()
  if (!restaurant.is_open) { results.append(node('p', 'This restaurant has closed.')); return }
  const matching = dishes.filter(dish => visible(dish, restaurant, filters))
  if (!matching.length) results.append(node('p', 'No dishes match your current filters.'))
  for (const dish of matching) {
    const photoUrl = dishPhoto(dish.name, restaurant.cuisine)
    const add = button('+ Add', () => {
      flyToCart(add, photoUrl)
      edit({ dish_id: dish.id })
    }, 'card-cta lime')
    const cover = group('cover-wrap', thumb(restaurant.cuisine, dish.name, dish.name),
      node('span', dish.veg_type.toUpperCase() + (dish.jain_friendly ? ' · JAIN' : ''), 'cover-pill left diet-' + dish.veg_type),
      node('span', dish.eta_minutes + ' min', 'cover-pill right'))
    const meta = group('meta-pills',
      node('span', 'Spice ' + dish.spice_level + '/5', 'meta-chip'),
      ...(dish.rating ? [node('span', '★ ' + dish.rating, 'meta-chip')] : []),
      node('span', dish.allergens.length ? 'Contains ' + dish.allergens.map(allergenName).join(', ') : 'Allergen-free',
        dish.allergens.length ? 'meta-chip warn' : 'meta-chip safe'))
    results.append(group('media-card', cover,
      group('card-body', node('h3', dish.name), meta,
        group('card-foot', node('strong', money(dish.price), 'mono'), add))))
  }
}

// Orders, KPIs & Safety Logs
const STAGES = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']
const STAGE_LABELS = { PLACED: 'Placed', ACCEPTED: 'Accepted', PREPARING: 'Preparing', OUT_FOR_DELIVERY: 'On the way', DELIVERED: 'Delivered' }
function orderStepper(status) {
  const wrap = group('stepper')
  if (status === 'CANCELLED') { wrap.append(node('p', 'Order cancelled', 'stepper-cancelled')); return wrap }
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
    img.width = img.height = 38
    img.loading = 'lazy'
    wrap.append(group('order-item-row', img,
      group('order-item-text', node('strong', `${item.quantity} × ${item.name}`), node('span', money(item.price) + ' each', 'small')),
      node('strong', money(item.quantity * item.price), 'mono')))
  }
  return wrap
}
function orderCard(order) {
  const state = order.status.toLowerCase().replaceAll('_', ' ')
  const live = !['CANCELLED', 'DELIVERED'].includes(order.status)
  const titleWrap = group('order-title',
    live ? node('span', null, 'live-dot') : node('span', order.status === 'CANCELLED' ? '✕' : '✓', 'done-mark' + (order.status === 'CANCELLED' ? ' is-cancelled' : '')),
    node('h3', state[0].toUpperCase() + state.slice(1)))
  const card = group('order-card' + (live ? ' is-live' : ''),
    group('between', titleWrap, node('span', money(order.cart.total), 'status-pill ' + order.status.toLowerCase())),
    group('order-meta', node('span', new Date(order.created_at).toLocaleString('en-IN'), 'small'), node('span', '#' + order.order_id.slice(0, 8), 'order-id-pill mono')),
    orderStepper(order.status),
    orderItemsPreview(order.cart))
  card.dataset.order = order.order_id
  card.dataset.status = order.status
  function update(action) {
    return perform('Checking order…', async () => {
      const result = await tool(action, { order_id: order.order_id })
      card.replaceWith(orderCard(result.order))
    })
  }
  if (live) {
    const controls = group('choices', button('Track order', () => update('track_order')))
    if (['PLACED', 'ACCEPTED'].includes(order.status)) {
      controls.append(button('Cancel order', () => {
        controls.replaceChildren(button('Confirm cancel', () => update('cancel_order'), 'primary'),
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
  let auditEvents = []
  try { auditEvents = (await api('/audit')).events || [] } catch {}

  const active = response.orders.filter(o => !['CANCELLED', 'DELIVERED'].includes(o.status)).length
  const blocked = auditEvents.filter(e => e.event === 'TOOL_BLOCKED').length
  const k1 = node('strong', '0')
  const k2 = node('strong', '0')
  const k3 = node('strong', '0')
  const k4 = node('strong', '0')
  $('#orders-kpis').replaceChildren(
    group('kpi-card', node('span', 'Total Orders'), k1),
    group('kpi-card', node('span', 'Active Now'), k2),
    group('kpi-card', node('span', 'Budget Cap'), k3),
    group('kpi-card', node('span', 'Safety Blocks'), k4))
  animateNumber(k1, response.orders.length)
  animateNumber(k2, active)
  animateNumber(k3, app.profile.budget, money)
  animateNumber(k4, blocked)

  if (!response.orders.length) history.append(node('p', 'No orders yet. Your confirmed meals will appear here.'))
  for (const order of response.orders) history.append(orderCard(order))

  const log = $('#safety-log')
  log.replaceChildren()
  if (!auditEvents.length) log.append(node('p', 'No safety events recorded yet.', 'small'))
  for (const item of auditEvents.slice(0, 20)) {
    log.append(group('audit-row',
      node('span', new Date(item.created).toLocaleTimeString('en-IN'), 'audit-time'),
      node('span', item.event.replaceAll('_', ' '), 'audit-event'),
      node('span', item.detail, 'audit-detail')))
  }

  const storage = $('#storage-check')
  storage.replaceChildren()
  try {
    const info = await api('/storage')
    const modeText = info.mode === 'persistent' ? 'Persistent disk' : info.mode === 'ephemeral' ? 'Ephemeral (/tmp)' : 'In-memory'
    storage.append(
      group('audit-row', node('span', 'Engine', 'audit-event'), node('span', info.engine + ' · ' + modeText, 'audit-detail')),
      group('audit-row', node('span', 'Catalog', 'audit-event'), node('span', `${info.catalog.restaurants} restaurants · ${info.catalog.dishes} dishes · ${info.catalog.intents} intents`, 'audit-detail')),
      group('audit-row', node('span', 'Your data', 'audit-event'), node('span', `${info.account.orders} orders · ${info.account.cartLines} cart items · ${info.account.auditEvents} audit events`, 'audit-detail')))
  } catch { storage.append(node('p', 'Could not load storage status.', 'small')) }

  $('#updates').textContent = 'Simulated deliveries. Refresh for updates.'
  if (!$('#orders').hidden) watchOrders()
}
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
    if (incoming.length !== current.length || incoming.some((o, i) => current[i].dataset.order !== o.order_id || current[i].dataset.status !== o.status)) {
      if (!app.busy) perform('Updating orders…', orders)
    }
  }
  stream.onerror = () => {
    stream.close()
    if (events !== stream) return
    status.textContent = 'Live updates paused. Refresh to reconnect.'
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
