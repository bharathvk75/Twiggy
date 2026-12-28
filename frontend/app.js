import { playIntro } from './intro.js'
import { initFeast, refreshSplit } from './feast.js'
import { initMotion, mountWheel } from './motion.js'
import { initDiscovery, compareDishes } from './discovery.js'
import { $, node, button, group, money, allergenName, mountFields, profileInput, receipt } from './ui.js'
import { fireConfetti, initInteractiveFx, popElement, animateNumber, flyToTable } from './fx.js'
import { CUISINES, dishPhoto, getIngredients } from './dishes-meta.js'

const app = {
  profile: null,
  cart: null,
  signup: false,
  busy: false,
  confirmationId: null,
  speakReplies: false,
  celebrated: new Set(),
  currentPage: 'dashboard',
  bookDishes: [],
  bookIdx: 0,
  modalDish: null
}


initMotion()
initInteractiveFx()

// Theme (Default: Editorial Cream & Oxblood; toggle to Midnight Oxblood Dark)
const savedTheme = (() => { try { return localStorage.getItem('twiggy-theme-ed') } catch { return null } })()
function setThemeState(next) {
  document.documentElement.dataset.theme = next
  const glyph = next === 'light' ? '☾' : '☀'
  const icon = $('#theme-icon')
  if (icon) icon.textContent = glyph
  const wb = $('#theme-toggle-welcome')
  if (wb) wb.textContent = glyph
  const toggle = $('#theme-toggle')
  if (toggle) toggle.setAttribute('aria-pressed', String(next === 'dark'))
  const meta = document.querySelector('meta[name=theme-color]')
  if (meta) meta.setAttribute('content', next === 'light' ? '#faf9f6' : '#101010')
  try { localStorage.setItem('twiggy-theme-ed', next) } catch {}
}
function applyTheme(theme, animate = false) {
  const next = theme === 'dark' ? 'dark' : 'light'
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
    setTimeout(() => wipe.classList.remove('is-wiping'), 500)
  } else {
    setThemeState(next)
  }
}
applyTheme(savedTheme || 'light', false)

const modal = $('#profile-modal')
const dishModal = $('#dish-modal')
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
function spiceDots(level) {
  const n = Math.max(0, Math.min(5, Math.round(level || 0)))
  return 'Spice ' + '●'.repeat(n) + '○'.repeat(5 - n)
}

// Keep the guest selector only in this document. A reload should restore real logins only.
let demoId = ''
window.addEventListener('pagehide', () => {
  if (!demoId) return
  fetch('/api/logout',{method:'POST',keepalive:true,headers:{'X-Twiggy-Demo':demoId}}).catch(()=>{})
})
window.addEventListener('pageshow', event => {
  if (event.persisted && demoId) location.reload()
})
// API & Streaming
async function api(path, body, method = body ? 'POST' : 'GET', onProgress, cancel) {
  const headers = body ? { 'Content-Type': 'application/json' } : {}
  if (demoId) headers['X-Twiggy-Demo'] = demoId
  if (path === '/chat') headers['X-Genie-Chat'] = chatId
  if (onProgress) headers.Accept = 'application/x-ndjson'
  const timeout = AbortSignal.timeout(30000)
  const res = await fetch('/api' + path, {
    method, headers, credentials: 'same-origin', signal: cancel ? AbortSignal.any([cancel,timeout]) : timeout,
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
const tool = (name, args = {}, cancel) => api('/tools/' + name, args, 'POST', undefined, cancel)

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
  $('#auth-error').textContent = $('#settings-error').textContent = ''
  $('#loading').textContent = label
  $('main').setAttribute('aria-busy', 'true')
  try {
    await action()
  } catch (error) {
    const target = $(modal.open ? '#settings-error' : $('#auth').open ? '#auth-error' : '#notice')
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
const toggleTheme = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true)
bind('#theme-toggle', toggleTheme)
bind('#theme-toggle-welcome', toggleTheme)

// Dish & Ingredients Editorial Modal
function openDishModal(dish, restaurant) {
  if (!dish) return
  app.modalDish = { dish, restaurant }
  const img = $('#dish-modal-img')
  img.src = dishPhoto(dish.name, restaurant?.cuisine || '')
  img.alt = dish.name
  $('#dish-modal-rest').textContent = (restaurant?.name || 'Kitchen') + ' · ' + (restaurant?.cuisine || '')
  $('#dish-modal-price').textContent = money(dish.price)
  $('#dish-modal-title').textContent = dish.name
  $('#dish-modal-meta').replaceChildren(
    node('span', dish.veg_type.toUpperCase() + (dish.jain_friendly ? ' · JAIN' : ''), 'meta-chip safe'),
    node('span', spiceDots(dish.spice_level), 'meta-chip'),
    node('span', (dish.eta_minutes || restaurant?.eta_minutes || 25) + ' min', 'meta-chip'),
    node('span', '★ ' + (dish.rating || restaurant?.rating || 4.2), 'meta-chip'))
  $('#dish-modal-ings').replaceChildren(...getIngredients(dish.name).map(i => node('li', i)))
  const flagged = dish.allergens.filter(a => app.profile?.allergens.includes(a))
  const banner = $('#dish-modal-safety')
  if (flagged.length) {
    banner.className = 'safety-banner warn'
    banner.textContent = '⚠ Listed allergen conflict: ' + flagged.map(allergenName).join(', ')
  } else if (dish.allergens.length) {
    banner.className = 'safety-banner'
    banner.textContent = 'Listed allergens: ' + dish.allergens.map(allergenName).join(', ')
  } else {
    banner.className = 'safety-banner'
    banner.textContent = 'No allergens listed. Cross-contact is unknown.'
  }
  dishModal.showModal()
}
bind('#dish-modal-close', () => dishModal.close())
bind('#dish-modal-add', () => {
  if (!app.modalDish) return
  const d = app.modalDish.dish
  const src = $('#dish-modal-img')
  dishModal.close()
  $('#matches').close()
  flyToTable(src, src.src)
  edit({ dish_id: d.id })
})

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
  demoId = ''
  $('#exit-demo').hidden = true
  events?.close()
  messageInput.value = ''
  setDrawer(false)
  closeGenie()
  modal.close()
  dishModal.close()
  clearConfirmation()
  resetRescue()
  $('#matches').close()
  $('#feast').close()
  $('#split').open = false
  window.scrollTo(0,0)
  app.profile = app.cart = null
  app.bookDishes = []
  $('#desk').hidden = $('nav').hidden = $('#account').hidden = true
  $('#welcome').hidden = false
  for (const id of ['messages', 'cart', 'history', 'results', 'preferences', 'profile-fields', 'prompts', 'dash-orders', 'orders-kpis', 'craving-strip', 'platter-seats']) {
    const el = $('#' + id)
    if (el) el.replaceChildren()
  }
  $('#intro').hidden = false
  for (const form of document.forms) form.reset()
  switchAuth(false)
}
function renderAddressBox(profile) {
  const lead = app.cart?.eta_minutes ? app.cart.eta_minutes + ' min est.' : 'Ready to order'
  const tail = profile.allergens.length ? 'Avoid ' + profile.allergens.map(allergenName).join(', ') : dietNames[profile.diet]
  $('#preferences').replaceChildren(
    node('span', '📍 ' + profile.address + ', ' + profile.city),
    node('span', '⏱ ' + lead + ' · ' + tail))
  const chip = $('#budget-chip')
  if (chip) chip.textContent = money(profile.budget) + ' MAX'
}

// Expanding Photo Accordion (Cuisines at the Table)
function renderAccordion() {
  const host = $('#cuisine-accordion')
  if (!host) return
  const list = CUISINES.slice(1)
  host.replaceChildren(...list.map((c, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'acc-slice' + (idx === 0 ? ' is-open' : '')
    const img = document.createElement('img')
    img.loading = 'lazy'
    img.src = c.img
    img.alt = c.name
    img.decoding = 'async'
    const cta = node('span', 'Explore →', 'acc-cta')
    const meta = group('acc-meta', node('strong', c.name), node('span', c.tagline), cta)
    btn.append(img, node('span', c.name, 'acc-spine'), meta)
    const open = () => {
      for (const other of host.children) other.classList.toggle('is-open', other === btn)
    }
    btn.addEventListener('pointerenter', () => { if (!mobile.matches) open() })
    btn.addEventListener('click', () => {
      if (!btn.classList.contains('is-open') && mobile.matches) {
        open()
        btn.scrollIntoView({block:'nearest',inline:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
        return
      }
      $('#search').elements.cuisine.value = c.value
      selectCuisineBubble(c.value)
      navigate('explore')
    })
    return btn
  }))
}

function renderCuisineStrip() {
  const host = $('#cuisine-bubbles')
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
    img.width = img.height = 56
    img.loading = 'lazy'
    img.decoding = 'async'
    ring.append(img)
    btn.append(ring, node('span', c.name))
    btn.onclick = () => {
      $('#search').elements.cuisine.value = c.value
      selectCuisineBubble(c.value)
      if (!app.busy) perform('Filtering menus…', search)
    }
    return btn
  }))
}
function selectCuisineBubble(cuisine) {
  for (const btn of document.querySelectorAll('#cuisine-bubbles .cat-bubble')) {
    btn.classList.toggle('is-active', (btn.dataset.cuisine || '') === cuisine)
  }
}

// Circular Platter Builder Visualizer (Synced Live with Server Cart!)
function renderPlatter() {
  const seats = $('#platter-seats')
  const center = $('#platter-center')
  const summary = $('#platter-summary')
  if (!seats || !center) return
  const items = app.cart?.items || []
  const totalQty = items.reduce((n, l) => n + l.quantity, 0)
  if (summary) summary.textContent = totalQty + (totalQty === 1 ? ' dish seated' : ' dishes seated')
  center.hidden = items.length > 0
  seats.replaceChildren()
  if (!items.length) return
  const radius = mobile.matches ? 86 : 96
  items.slice(0, 6).forEach((item, i) => {
    const angle = (Math.PI * 2 * i) / Math.min(items.length, 6) - Math.PI / 2
    const x = Math.round(Math.cos(angle) * radius)
    const y = Math.round(Math.sin(angle) * radius)
    const seat = node('div', null, 'platter-seat')
    seat.style.setProperty('--sx', items.length === 1 ? '0px' : x + 'px')
    seat.style.setProperty('--sy', items.length === 1 ? '0px' : y + 'px')
    seat.title = item.quantity + ' × ' + item.name
    const img = document.createElement('img')
    img.src = dishPhoto(item.name, '')
    img.alt = item.name
    seat.append(img, node('span', String(item.quantity), 'platter-qty'))
    seats.append(seat)
  })
}

// Hero & Two-Page Menu Book Renderer
function renderHeroDish(entry) {
  if (!entry) return
  const { dish, restaurant } = entry
  const parts = dish.name.split(' ')
  const line1 = parts[0]
  const rest = parts.slice(1).join(' ') || restaurant.cuisine
  $('#hero-eyebrow').textContent = '✦  ' + app.profile.city.toUpperCase() + ' · ' + dietNames[app.profile.diet].toUpperCase()
  const title = $('#hero-title')
  title.replaceChildren(document.createTextNode(line1), document.createElement('br'), node('em', rest))
  $('#hero-desc').textContent = `${restaurant.name} · ${restaurant.cuisine}`
  $('#hero-rating').textContent = '★ ' + (dish.rating || restaurant.rating)
  $('#hero-eta').textContent = dish.eta_minutes + ' min'
  $('#hero-safety').textContent = dish.allergens.length ? 'Contains ' + dish.allergens.map(allergenName).join(', ') : 'No allergens listed'
  const img = $('#dish-wheel .selected img')
  const addBtn = $('#hero-add')
  addBtn.textContent = 'Add to cart · ' + money(dish.price)
  addBtn.onclick = () => { flyToTable(img, img.src); edit({ dish_id: dish.id }) }
  $('#hero-inspect').onclick = () => openDishModal(dish, restaurant)
  $('#hero-ingredients').replaceChildren(...getIngredients(dish.name).slice(0, 4).map(ing => node('span', ing, 'ing-pill')))
}

function renderBookSpread(animate = false) {
  const list = app.bookDishes
  if (!list.length) return
  const entry = list[app.bookIdx % list.length]
  const { dish, restaurant } = entry
  const book = $('#menu-book')
  if (animate) {
    book.classList.remove('is-flipping')
    void book.offsetWidth
    book.classList.add('is-flipping')
  }
  $('#book-counter').textContent = (app.bookIdx + 1) + ' / ' + list.length
  const img = $('#book-img')
  img.src = dishPhoto(dish.name, restaurant.cuisine)
  img.alt = dish.name
  $('#book-diet').textContent = dish.veg_type.toUpperCase() + (dish.jain_friendly ? ' · JAIN' : '')
  $('#book-eta').textContent = dish.eta_minutes + ' min'
  $('#book-rest').textContent = restaurant.name + ' · ' + restaurant.cuisine
  $('#book-price').textContent = money(dish.price)
  $('#book-title').textContent = dish.name
  $('#book-ing-list').replaceChildren(...getIngredients(dish.name).map(ing => node('li', ing)))
  $('#book-spice').textContent = spiceDots(dish.spice_level)
  $('#book-rating').textContent = '★ ' + (dish.rating || restaurant.rating)
  const al = $('#book-allergen')
  al.textContent = dish.allergens.length ? 'Contains ' + dish.allergens.map(allergenName).join(', ') : 'No allergens listed'
  al.className = dish.allergens.length ? 'warn-tag' : 'safe-tag'
  $('#book-add').onclick = () => { flyToTable(img, img.src); edit({ dish_id: dish.id }) }
  $('#book-inspect').onclick = () => openDishModal(dish, restaurant)
}
bind('#book-prev', () => {
  if (!app.bookDishes.length) return
  app.bookIdx = (app.bookIdx - 1 + app.bookDishes.length) % app.bookDishes.length
  renderBookSpread(true)
})
bind('#book-next', () => {
  if (!app.bookDishes.length) return
  app.bookIdx = (app.bookIdx + 1) % app.bookDishes.length
  renderBookSpread(true)
})

async function enter(profile, cuisine = '') {
  $('#auth').close()
  window.scrollTo(0,0)
  app.profile = profile
  resetRescue()
  $('#rescue-budget').max = $('#rescue-budget').placeholder = String(profile.budget)
  $('#credentials').reset()
  $('#desk').hidden = $('nav').hidden = $('#account').hidden = false
  $('#welcome').hidden = true
  $('#scope').textContent = 'Open restaurants with matching dishes in ' + profile.city + '.'
  $('#location').textContent = 'Genie · ' + profile.city
  renderAddressBox(profile)
  renderAccordion()
  renderCuisineStrip()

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
  app.bookDishes = []
  $('#dash-orders').replaceChildren()
  if (cuisine) {
    $('#search').elements.cuisine.value = cuisine
    showPage('explore')
    await Promise.all([loadCart(), search()])
  } else {
    showPage('dashboard')
    await Promise.all([loadCart(), loadDashboard()])
  }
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
bind('#compare', () => compareDishes(app, openDishModal))
initDiscovery(signup => {
  switchAuth(signup)
  $('#auth-error').textContent = ''
  $('#auth').showModal()
}, cuisine => perform('Preparing your demo…', async () => {
  const response = await api('/demo', {})
  demoId = response.demo
  $('#exit-demo').hidden = false
  await enter(response.profile, cuisine)
}))
bind('#replay', () => { modal.close(); playIntro(true) })
bind('#exit-demo', () => $('#logout').click())
bind('#logout', () => perform('Signing out…', async () => { await api('/logout', {}); signOut() }))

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

// Receipt Ticket Slide-Over Drawer
function setDrawer(open) {
  const body = $('.desk-body')
  const backdrop = $('#basket-backdrop')
  const btn = $('#cart-drawer-btn')
  if (body) body.classList.toggle('drawer-open', open)
  if (backdrop) backdrop.hidden = !open
  if (btn) btn.setAttribute('aria-expanded', String(open))
  $('#workspace').inert = open
  $('.masthead').inert = open || !$('#chat').hidden
  if (open && !$('#chat').hidden) cancelVoice()
  if (open) $('#basket-close').focus({ preventScroll: true })
  else if ($('#basket').contains(document.activeElement)) {
    const target = !$('#chat').hidden ? '#minimize' : mobile.matches ? '#cart-tab' : '#cart-drawer-btn'
    $(target).focus({preventScroll:true})
  }
}
bind('#cart-drawer-btn', () => setDrawer(!$('.desk-body').classList.contains('drawer-open')))
bind('#basket-close', () => setDrawer(false))
bind('#basket-backdrop', () => setDrawer(false))
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || $('dialog[open]')) return
  if ($('.drawer-open')) setDrawer(false)
  else if (!$('#chat').hidden && (!app.busy || openingChat)) closeGenie()
})

let previousPage = 'dashboard'
let openingChat = null
function closeGenie() {
  if ($('#chat').hidden) return
  // Only the read on opening can be cancelled. Cart edits and checkout still finish.
  openingChat?.abort()
  cancelVoice()
  $('#chat').hidden = $('#chat-shade').hidden = true
  if (previousPage !== 'orders' && !$('.live-order')) events?.close()
  $('#ask-genie').setAttribute('aria-expanded', 'false')
  $('.masthead').inert = false
  $('#' + previousPage).inert = false
  app.currentPage = previousPage
  $('#ask-genie').focus({ preventScroll: true })
}
for (const id of ['#minimize', '#chat-shade']) bind(id, () => {
  if (!app.busy || openingChat) closeGenie()
})

// Navigation
function showPage(page) {
  if (page === 'basket') { setDrawer(true); return }
  setDrawer(false)
  if (page === 'chat') {
    if (!$('#chat').hidden) return
    previousPage = app.currentPage
    $('.masthead').inert = true
    $('#' + previousPage).inert = true
    app.currentPage = page
    $('#ask-genie').setAttribute('aria-expanded', 'true')
    $('#chat').hidden = $('#chat-shade').hidden = false
    $('#minimize').focus({preventScroll: true})
    if ($('.live-order')) watchOrders()
    bottom()
    return
  }
  closeGenie()
  window.scrollTo(0, 0)
  app.currentPage = page
  for (const tab of document.querySelectorAll('nav [data-page]')) {
    if (tab.dataset.page === page) tab.setAttribute('aria-current', 'page')
    else tab.removeAttribute('aria-current')
  }
  for (const name of ['dashboard', 'explore', 'chat', 'orders']) {
    const el = $('#' + name)
    const active = page === name
    el.hidden = !active
    el.classList.toggle('page-enter', active)
  }
  if (page !== 'orders') events?.close()
}
function navigate(page) {
  return perform('Loading…', async () => {
    showPage(page)
    if (page === 'dashboard') await loadDashboard()
    if (page === 'explore') await search()
    if (page === 'orders') await orders()
    if (page === 'basket') await loadCart()
    if (page === 'chat') {
      openingChat = new AbortController()
      try { await loadCart(openingChat.signal) } finally { openingChat = null }
    }
  })
}
for (const tab of document.querySelectorAll('[data-page]')) tab.onclick = () => navigate(tab.dataset.page)
bind('#dash-more-cats', () => navigate('explore'))
bind('#dash-more-orders', () => navigate('orders'))
bind('#dash-ask-genie', () => navigate('chat'))
mobile.onchange = () => {
  if (!mobile.matches && $('.desk-body').classList.contains('show-cart')) showPage('dashboard')
  renderPlatter()
}

// Dashboard Loader (Hero Dish + Menu Book + Craving Strip + Order Desk!)
async function loadDashboard() {
  if (!app.profile) return
  await Promise.all([loadFeatured(), loadRecentOrders()])
}

async function loadFeatured() {
  const hero = $('.hero-editorial')
  const sections = document.querySelectorAll('.match-head, .book-section, .craving-list')
  if (!app.bookDishes.length) {
    hero.hidden = false
    hero.inert = true
    hero.classList.add('pending-menu')
    for (const el of sections) el.hidden = true
  }
  try {
    const { restaurants } = await tool('search_restaurants', {})
    const prioritized = [...restaurants].sort((a, b) => {
      const aDes = a.cuisine === 'Desserts' ? 1 : 0
      const bDes = b.cuisine === 'Desserts' ? 1 : 0
      return aDes - bDes || b.rating - a.rating
    })
    const collected = []
    // Preserve restaurant rank regardless of network completion order.
    for (let offset = 0; offset < Math.min(10, prioritized.length) && collected.length < 10; offset += 3) {
      const batch = prioritized.slice(offset, Math.min(offset + 3,10))
      const menus = await Promise.allSettled(batch.map(r => tool('get_menu',{restaurant_id:r.id})))
      if (!app.profile) return
      menus.forEach((menu, i) => {
        if (menu.status !== 'fulfilled') return
        const restaurant = batch[i]
        const safe = menu.value.dishes.filter(d => visible(d,restaurant,{}))
        for (const dish of safe.slice(0,Math.min(2,10-collected.length))) collected.push({dish,restaurant})
      })
    }
    app.bookDishes = collected
    if (collected.length) {
      for (const el of document.querySelectorAll('.hero-editorial, .match-head, .book-section, .craving-list')) el.hidden = false
      $('.match-head').hidden = collected.length < 2
      const altIdx = collected.findIndex(e => e.dish.name !== collected[0].dish.name && e.restaurant.cuisine !== collected[0].restaurant.cuisine)
      app.bookIdx = altIdx > 0 ? altIdx : Math.min(1, collected.length - 1)
      mountWheel(collected, renderHeroDish, openDishModal)
      renderBookSpread(false)

      const strip = $('#craving-strip')
      strip.replaceChildren(...collected.slice(0, 4).map(({ dish, restaurant }) => {
        const photoUrl = dishPhoto(dish.name, restaurant.cuisine)
        const img = document.createElement('img')
        img.src = photoUrl
        img.alt = dish.name
        img.width = img.height = 46
        img.loading = 'lazy'
        img.style.cursor = 'pointer'
        img.onclick = () => openDishModal(dish, restaurant)
        const add = button('+ Add', () => { flyToTable(img, photoUrl); edit({ dish_id: dish.id }) }, 'craving-add')
        return group('craving-row', img, group('craving-info', node('strong', dish.name), node('span', restaurant.name + ' · ' + money(dish.price))), add)
      }))
    }
  } catch {
    app.bookDishes = []
    if (app.profile) $('#notice').textContent = 'Featured menus unavailable. Try Explore.'
  } finally {
    hero.inert = false
    hero.classList.remove('pending-menu')
    if (!app.bookDishes.length) {
      hero.hidden = true
      for (const el of sections) el.hidden = true
    }
  }
}

async function loadRecentOrders() {
  try {
    const { orders: list } = await api('/orders')
    const host = $('#dash-orders')
    host.replaceChildren()
    if (!list.length) {
      host.append(group('empty-desk',
        node('span', 'No orders yet — add a dish to your cart or ask Genie.'),
        button('Ask Genie →', () => navigate('chat'), 'btn-gold-sm')))
      return
    }
    for (const o of list.slice(0, 4)) {
      const first = o.cart.items[0]
      const img = document.createElement('img')
      img.src = dishPhoto(first?.name || '', '')
      img.alt = ''
      img.width = img.height = 34
      img.loading = 'lazy'
      const statusText = o.status.toLowerCase().replaceAll('_', ' ')
      const row = group('desk-order-row',
        group('desk-order-dish', img, node('strong', first ? (o.cart.items.length > 1 ? first.name + ' +' + (o.cart.items.length - 1) : first.name) : 'Order')),
        node('span', '#' + o.order_id.slice(0, 8), 'mono d-id small'),
        node('strong', money(o.cart.total), 'mono'),
        node('span', statusText, 'status-pill ' + o.status.toLowerCase()))
      row.onclick = () => navigate('orders')
      host.append(row)
    }
  } catch {}
}

// Cart & Receipt Ticket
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
  refreshSplit(cart.total)
  const count = cart.items.reduce((n, line) => n + line.quantity, 0)
  $('#rescue').hidden = !count
  $('#count').textContent = count + (count === 1 ? ' item' : ' items')
  const tabLbl = $('#cart-tab-label')
  if (tabLbl) tabLbl.textContent = count ? 'Cart (' + count + ')' : 'Cart'
  const mastLbl = $('#mast-table-label')
  if (mastLbl) mastLbl.textContent = 'Cart · ' + count
  popElement($('#cart-drawer-btn'))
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
  renderPlatter()

  const content = $('#cart')
  content.replaceChildren()
  if (!count) {
    const icon = node('img')
    icon.src = '/mark.svg'
    icon.alt = ''
    icon.width = icon.height = 42
    content.append(group('empty', icon, node('strong', 'Your cart is empty'),
      node('p', 'Pick a dish or ask Genie.', 'small'),
      button('Explore kitchens', () => navigate('explore'), 'link')))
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
    pic.width = pic.height = 42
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
async function loadCart(cancel) {
  try {
    const {cart} = await tool('view_cart', {}, cancel)
    if (!cancel?.aborted) renderCart(cart)
  } catch (err) {
    if (cancel?.aborted) return
    app.cart = null
    refreshSplit(0)
    clearConfirmation()
    resetRescue()
    $('#count').textContent = 'Unavailable'
    $('#preview').disabled = true
    $('#cart').replaceChildren(button('Retry cart', () => perform('Loading…', loadCart), 'btn-gold-sm'))
    throw err
  }
}
function edit(change, reveal = false) {
  return perform('Updating cart…', async () => {
    clearConfirmation()
    if (!app.cart) await loadCart()
    try {
      const next = await tool('add_to_cart', { ...change, expected_version: app.cart.version })
      renderCart(next.cart)
      if (reveal || (!mobile.matches && app.currentPage !== 'dashboard')) setDrawer(true)
    } catch (err) {
      if (app.profile) await loadCart()
      throw err
    }
  })
}
initFeast({app, tool, visible, edit, loadCart, setDrawer})
bind('#preview', () => { setDrawer(false); send('preview my cart') })

// Cart Rescue
function toggleRescue(open) {
  $('#rescue-body').hidden = !open
  $('#rescue-toggle').setAttribute('aria-expanded', String(open))
}
function openRescue() { setDrawer(true); toggleRescue(true); $('#rescue').hidden = false; $('#rescue-budget').focus() }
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
    const apply = button('Apply swap', () => applySwap(offer), 'btn-gold apply-swap')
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
      $('#rescue-status').textContent = 'Swapped ' + offer.before.id + ' for ' + offer.after.id + '. Review your new ' + money(cart.total) + ' receipt.'
      $('#preview').focus()
    } catch (err) {
      if (app.profile) await loadCart()
      throw err
    }
  })
}

// Chat, Voice & Streaming
function setOrbActive(on, text) {
  const orb = $('#assistant-orb')
  if (orb) orb.classList.toggle('is-active', on)
  const st = $('#orb-status')
  if (st && text) st.textContent = text
}
function bottom() { $('#conversation').scrollTo({ top: $('#conversation').scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }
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
    if (reply.cart.issues?.length) block.append(button('Rescue my cart', () => { showPage('chat'); openRescue() }, 'choice'))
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
      node('p', 'This quote expires at ' + expiry + '. Review the total before confirming.', 'small'),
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
    $('#voice-review').hidden = true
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
submit('#composer', () => {
  if (!messageInput.value.trim()) return
  app.speakReplies = !$('#voice-review').hidden
  send(messageInput.value.trim())
})
for (const btn of document.querySelectorAll('[data-agent]')) {
  btn.addEventListener('click', () => { if (!app.busy && app.profile) send(btn.dataset.agent) })
}
bind('#agent-rescue', () => {
  if (!app.profile || app.busy) return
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
let voiceEpoch = 0
let capture = null
function release(stream) {
  stream?.getTracks().forEach(track => track.stop())
  if (capture === stream) capture = null
}
function cancelVoice() {
  voiceEpoch++
  $('#voice-review').hidden = true
  const rec = activeRec
  activeRec = null
  try { rec?.abort() } catch {}
  try { localRecorder?.stop() } catch {}
  localRecorder = null
  release(capture)
  app.speakReplies = false
  window.speechSynthesis?.cancel()
  $('#voice-in').disabled = false
  hideVoiceStage()
}
window.addEventListener('pagehide', cancelVoice)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !$('#chat').hidden) cancelVoice()
})
function voiceText(text, alternatives = []) {
  messageInput.value = text
  $('#voice-review').hidden = false
  $('#heard-options').replaceChildren(...alternatives.map(value => button(value, () => {
    messageInput.value = value
    messageInput.focus({preventScroll:true})
  })))
  messageInput.focus({preventScroll:true})
}
bind('#discard-speech', () => {
  messageInput.value = ''
  $('#voice-review').hidden = true
  messageInput.focus()
})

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
      voiceAudioCtx.resume().catch(() => {})
      analyser.fftSize = 1024
      src.connect(analyser)
      const wave = new Uint8Array(analyser.fftSize)
      const tick = () => {
        if (stage.hidden) return
        analyser.getByteTimeDomainData(wave)
        let energy = 0
        for (const sample of wave) energy += ((sample-128)/128)**2
        const rms = Math.sqrt(energy/wave.length)
        const level = Math.min(1,Math.log1p(rms*80)/3)
        const bar = bars.shift()
        bar.style.height = Math.round(4+level*34)+'px'
        bar.parentNode.append(bar)
        bars.push(bar)
        voiceFrame = requestAnimationFrame(tick)
      }
      tick()
      return
    } catch {}
  }
  if (mode === 'listening') return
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
  if (activeRec) { cancelVoice(); return }
  cancelVoice()
})
async function getWhisper() {
  if (whisperPipe) return whisperPipe
  const t = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/+esm')
  t.env.allowLocalModels = false
  if (t.env.backends?.onnx?.wasm) t.env.backends.onnx.wasm.numThreads = 1
  whisperPipe = await t.pipeline('automatic-speech-recognition', 'Xenova/whisper-base.en', {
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
  const epoch = ++voiceEpoch
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  } catch {
    $('#notice').textContent = 'Microphone access was blocked. Allow mic in browser settings and retry.'
    return
  }
  if (epoch !== voiceEpoch) return release(stream)
  capture = stream
  const chunks = []
  let recorder
  try { recorder = new MediaRecorder(stream) } catch {
    cancelVoice()
    $('#notice').textContent = 'Recording unavailable. Type your request instead.'
    return
  }
  localRecorder = recorder
  // Load the model only once recording finishes.
  const finishTimer = setTimeout(() => { if (recorder.state === 'recording') recorder.stop() }, 15000)
  recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data) }
  recorder.onstop = async () => {
    clearTimeout(finishTimer)
    release(stream)
    if (epoch !== voiceEpoch) return
    localRecorder = null
    $('#voice-in').disabled = true
    setVoiceStage('processing', 'Transcribing', 'Processing locally')
    try {
      const [pipe, audio] = await Promise.all([getWhisper(), decodeAudio16k(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))])
      if (epoch !== voiceEpoch) return
      if (!hasSpeechEnergy(audio)) { hideVoiceStage(); $('#notice').textContent = 'No speech heard. Retry and tap Stop.'; return }
      const spoken = String((await pipe(audio, { chunk_length_s: 30, stride_length_s: 5 }))?.text || '').replace(/\[.*?\]/g, '').trim()
      if (epoch !== voiceEpoch) return
      hideVoiceStage()
      if (!spoken) { $('#notice').textContent = 'No speech heard.'; return }
      await voiceText(spoken)
    } catch {
      if (epoch !== voiceEpoch) return
      hideVoiceStage()
      $('#notice').textContent = 'Speech model unavailable. Type your request instead.'
    } finally {
      if (epoch === voiceEpoch) { $('#voice-in').disabled = false; setMicState('idle') }
    }
  }
  setVoiceStage('listening', 'Listening', 'Speak now, then tap Stop', stream)
  try { recorder.start(250) } catch { clearTimeout(finishTimer); cancelVoice(); $('#notice').textContent = 'Recording unavailable.' }
}
bind('#voice-in', async () => {
  if (app.busy) return
  window.speechSynthesis?.cancel()
  if (localRecorder) { try { localRecorder.stop() } catch {} return }
  if (preferLocalVoice) { await startLocalVoice(); return }
  if (activeRec) { cancelVoice(); return }
  const epoch = ++voiceEpoch
  let micStream = null
  if (navigator.mediaDevices?.getUserMedia) {
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: {echoCancellation:true, noiseSuppression:true, autoGainControl:true, channelCount:1} }) }
    catch { $('#notice').textContent = 'Microphone access blocked.'; return }
  }
  if (epoch !== voiceEpoch) return release(micStream)
  capture = micStream
  let rec
  try { rec = new SpeechRecognitionAPI() } catch {
    cancelVoice()
    preferLocalVoice = true
    $('#notice').textContent = 'Retry to use local recognition.'
    return
  }
  activeRec = rec
  rec.lang = 'en-IN'
  // Some browsers expose phrases but reject the whole recording when hints are supplied.
  rec.maxAlternatives = 5
  rec.interimResults = true
  setVoiceStage('listening', 'Listening…', 'Speak your order', micStream)
  let finalTranscript = ''
  rec.onresult = event => {
    if (epoch !== voiceEpoch || activeRec !== rec) return
    let interim = ''
    finalTranscript = ''
    for (let i = 0; i < event.results.length; i++) {
      const chunk = event.results[i][0]?.transcript || ''
      if (event.results[i].isFinal) finalTranscript += chunk + ' '
      else interim += chunk
    }
    const live = (finalTranscript + interim).trim()
    if (live) { messageInput.value = live; $('#voice-sub').textContent = '“' + live + '”' }
    if (finalTranscript.trim() && !interim) {
      const spoken = finalTranscript.trim()
      finalTranscript = ''
      activeRec = null
      release(micStream)
      try { rec.stop() } catch {}
      hideVoiceStage()
      const parts = Array.from(event.results, result => result[0].transcript.trim())
      const options = Array.from(event.results).flatMap((result,i) =>
        Array.from(result).slice(1).map(choice => parts.map((part,j) =>
          i===j ? choice.transcript.trim() : part).join(' '))).slice(0,4)
      voiceText(spoken, [...new Set(options)].filter(x=>x && x!==spoken))
    }
  }
  rec.onerror = event => {
    if (epoch !== voiceEpoch || activeRec !== rec) return
    const code = event?.error
    if (code === 'aborted') return
    if (micStream) { for (const t of micStream.getTracks()) t.stop(); micStream = null }
    if (['network', 'service-not-allowed', 'no-speech', 'phrases-not-supported'].includes(code)) {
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
  try { rec.start() } catch { cancelVoice(); $('#notice').textContent = 'Voice input could not start. Type instead.' }
})

// Menu Book / Restaurants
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
  const frag = document.createDocumentFragment()
  for (const restaurant of restaurants) {
    const { name, id, cuisine, rating, min_price, eta_minutes } = restaurant
    const openMenu = () => { if (!app.busy) perform('Opening menu…', () => menu(id, args)) }
    const cover = group('cover-wrap', thumb(cuisine, '', cuisine),
      node('span', '★ ' + rating, 'cover-pill left'),
      node('span', eta_minutes + ' min', 'cover-pill right'))
    const linkBtn = button('View menu', openMenu, 'card-cta')
    linkBtn.onclick = event => { event.stopPropagation(); openMenu() }
    const card = group('media-card is-clickable', cover,
      group('card-body', node('h3', name), group('meta-pills', node('span', cuisine, 'meta-chip')),
        group('card-foot', node('strong', 'From ' + money(min_price), 'mono'), linkBtn)))
    card.onclick = openMenu
    frag.append(card)
  }
  results.append(frag)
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
  const back = button('← Kitchens', () => perform('Searching…', search), 'btn-oxblood-sm')
  results.replaceChildren(group('between', node('h2', restaurant.name), back))
  back.focus()
  if (!restaurant.is_open) { results.append(node('p', 'This restaurant has closed.')); return }
  const matching = dishes.filter(dish => visible(dish, restaurant, filters))
  if (!matching.length) results.append(node('p', 'No dishes match your current filters.'))
  const frag = document.createDocumentFragment()
  for (const dish of matching) {
    const photoUrl = dishPhoto(dish.name, restaurant.cuisine)
    const add = button('+ Add', () => { flyToTable(add, photoUrl); edit({ dish_id: dish.id }) }, 'card-cta lime')
    const infoBtn = button('Ingredients', () => openDishModal(dish, restaurant), 'card-cta-ghost')
    const cover = group('cover-wrap', thumb(restaurant.cuisine, dish.name, dish.name),
      node('span', dish.veg_type.toUpperCase() + (dish.jain_friendly ? ' · JAIN' : ''), 'cover-pill left diet-' + dish.veg_type),
      node('span', dish.eta_minutes + ' min', 'cover-pill right'))
    cover.style.cursor = 'pointer'
    cover.onclick = () => openDishModal(dish, restaurant)
    const meta = group('meta-pills',
      node('span', spiceDots(dish.spice_level), 'meta-chip'),
      ...(dish.rating ? [node('span', '★ ' + dish.rating, 'meta-chip')] : []),
      node('span', dish.allergens.length ? 'Contains ' + dish.allergens.map(allergenName).join(', ') : 'No allergens listed',
        dish.allergens.length ? 'meta-chip warn' : 'meta-chip safe'))
    frag.append(group('media-card', cover,
      group('card-body', node('h3', dish.name), meta,
        group('card-foot', node('strong', money(dish.price), 'mono'), group('row', infoBtn, add)))))
  }
  results.append(frag)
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
  const card = group('order-card',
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
  const [response, audit, storageInfo] = await Promise.all([
    api('/orders'), api('/audit').catch(() => null), api('/storage').catch(() => null)
  ])
  const auditEvents = audit?.events || []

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
  if (!auditEvents.length) log.append(node('p', audit ? 'No safety events recorded yet.' : 'Could not load safety events.', 'small'))
  for (const item of auditEvents.slice(0, 20)) {
    log.append(group('audit-row',
      node('span', new Date(item.created).toLocaleTimeString('en-IN'), 'small'),
      node('span', item.event.replaceAll('_', ' '), 'audit-event'),
      node('span', item.detail)))
  }

  const storage = $('#storage-check')
  storage.replaceChildren()
  try {
    const info = storageInfo
    const modeText = info.mode === 'persistent' ? 'Persistent disk' : info.mode === 'ephemeral' ? 'Ephemeral (/tmp)' : 'In-memory'
    storage.append(
      group('audit-row', node('span', 'Engine', 'audit-event'), node('span', info.engine + ' · ' + modeText)),
      group('audit-row', node('span', 'Catalog', 'audit-event'), node('span', `${info.catalog.restaurants} restaurants · ${info.catalog.dishes} dishes · ${info.catalog.intents} intents`)),
      group('audit-row', node('span', 'Your data', 'audit-event'), node('span', `${info.account.orders} orders · ${info.account.cartLines} cart items · ${info.account.auditEvents} audit events`)))
  } catch { storage.append(node('p', 'Could not load storage status.', 'small')) }

  $('#updates').textContent = 'Simulated deliveries. Refresh for updates.'
  if (!$('#orders').hidden) watchOrders()
}
function watchOrders() {
  if (!window.EventSource || (events && events.readyState !== EventSource.CLOSED)) return
  const history = $('#history')
  const status = $('#updates')
  const stream = new EventSource('/api/orders/events' + (demoId ? '?demo=' + encodeURIComponent(demoId) : ''))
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
  } finally {
    // Choose the visible landing page or restored account only on initial load.
    playIntro()
  }
})
