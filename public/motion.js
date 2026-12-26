import { $, node, button } from './ui.js'
import { dishPhoto } from './dishes-meta.js'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const ease = 'cubic-bezier(.18,.82,.2,1)'
const hues = ['#893315','#225039','#782738','#653214','#343153','#72301a','#204243','#783b22']

export function initMotion() {
  const fab = $('#ask-genie')
  let frame = 0
  const avoidButtons = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (innerWidth <= 820 || $('#desk').hidden) return
      const left = innerWidth - 190
      const bottom = innerHeight - 28
      const buttons = document.querySelectorAll('#workspace > section:not([hidden]):not(#chat) button:not(.acc-slice,.orbit-dish)')
      let lift = 0
      for (const el of buttons) {
        const r = el.getBoundingClientRect()
        if (r.right > left && r.bottom > bottom - 62 && r.top < bottom) lift = Math.max(lift, bottom - r.top + 8)
      }
      fab.style.setProperty('--lift', -Math.min(105, lift) + 'px')
    })
  }
  window.addEventListener('scroll', avoidButtons, {passive:true})
  window.addEventListener('resize', avoidButtons)
  new ResizeObserver(avoidButtons).observe($('#workspace'))
  $('#workspace').addEventListener('animationend', avoidButtons)
  const opening = $('#opening')
  const finish = () => opening.remove()
  if (reduced.matches) finish()
  else {
    for (let i = 0; i < 12; i++) {
      const star = node('i', i % 3 ? '✦' : '❄')
      star.style.setProperty('--angle', i * 30 + 'deg')
      $('.starburst').append(star)
    }
    opening.onclick = finish
    opening.addEventListener('animationend', e => { if (e.target === opening) finish() })
    document.addEventListener('keydown', finish, {once: true})
    setTimeout(finish, 1800)
  }
  const now = new Date()
  const december = now.getMonth() === 11
  const holiday = december || (now.getMonth() === 0 && now.getDate() <= 7)
  if (holiday) {
    const year = now.getFullYear() + Number(december)
    const label = node('span', '❄  Holiday menu   ·   ✧  ' + year, 'season')
    $('.hero-left').prepend(label)
    opening.lastElementChild.textContent = '❄   Merry Christmas   ·   Happy ' + year + '   ✧'
    for (const brand of document.querySelectorAll('.brand')) brand.append(node('i', '✧', 'glint'))
  } else if (opening.isConnected) opening.lastElementChild.textContent = '✦   Your cravings, granted.'
  // Reveal lists as they enter the viewport, including dynamically loaded results.
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const el = entry.target
      reveal.unobserve(el)
      if (reduced.matches) continue
      const column = Math.max(0, Math.round((el.offsetLeft - el.parentElement.offsetLeft) / el.offsetWidth))
      el.animate([{opacity:.3, transform:'perspective(850px) translateY(26px) rotateX(-9deg)'}, {opacity:1, transform:'none'}],
        {duration:540, delay:Math.min(column,5)*52, easing:ease, fill:'backwards'})
    }
  })
  const watcher = new MutationObserver(records => {
    for (const record of records) {
      for (const el of record.removedNodes) if (el.nodeType === 1) reveal.unobserve(el)
      for (const el of record.addedNodes) {
        if (el.matches?.('.media-card,.order-card,.candidate,.kpi-card,.craving-row,.desk-order-row')) reveal.observe(el)
      }
    }
  })
  watcher.observe($('#workspace'), {childList:true, subtree:true})
  document.addEventListener('toggle', e => {
    if (reduced.matches || !e.target.matches('details[open]')) return
    for (const child of e.target.querySelectorAll(':scope > :not(summary)')) {
      child.animate([{opacity:0,translate:'0 -10px'},{opacity:1,translate:'0 0'}], {duration:360,easing:ease})
    }
  }, true)
}

// Eight positions around a turntable. Keep the rotation unbounded so crossing
// the first dish always follows the shortest path without a reverse spin.
export function mountWheel(entries, render, inspect) {
  const wheel = $('#dish-wheel')
  const surface = $('#hero-plate')
  const hero = $('.hero-editorial')
  const dishes = entries.slice(0, 8)
  const count = dishes.length
  const step = 360 / count
  let turn = 0
  const index = () => ((turn % count) + count) % count
  const plates = dishes.map(({dish, restaurant}, i) => {
    const plate = button('', () => {
      const delta = i - index()
      if (!delta) inspect(dish, restaurant)
      else rotate(delta > count / 2 ? delta - count : delta < -count / 2 ? delta + count : delta)
    }, 'orbit-dish')
    const img = node('img')
    img.src = dishPhoto(dish.name, restaurant.cuisine)
    img.draggable = false
    img.alt = dish.name
    plate.append(img)
    return plate
  })
  wheel.replaceChildren(...plates)
  function rotate(delta) {
    turn += delta
    const active = index()
    hero.style.setProperty('--tone', hues[active])
    hero.style.setProperty('--spin', -turn * step + 'deg')
    plates.forEach((plate, i) => {
      const angle = (i - turn) * step
      const near = Math.min(Math.abs(i - active),count - Math.abs(i - active)) <= 1
      plate.style.setProperty('--angle', angle + 'deg')
      plate.classList.toggle('selected', i === active)
      plate.tabIndex = i === active ? 0 : -1
      plate.inert = !near
      plate.setAttribute('aria-label', (i === active ? 'Inspect ' : 'Show ') + dishes[i].dish.name)
    })
    const current = dishes[active]
    render(current)
    $('#wheel-index').textContent = String(active + 1).padStart(2,'0') + ' / ' + String(count).padStart(2,'0')
    $('#wheel-index').setAttribute('aria-label', current.dish.name)
    if (delta && !reduced.matches) {
      const layers = hero.querySelectorAll('#hero-title, #hero-desc, .hero-ctas, .hero-meta-strip, #hero-ingredients')
      layers.forEach((el, i) => {
        el.getAnimations().forEach(a => a.cancel())
        el.animate([{opacity:0,translate:'0 22px',clipPath:'inset(0 0 75% 0)'},{opacity:1,translate:'0 0',clipPath:'inset(-20%)'}],
          {duration:490,delay:45*i,easing:ease,fill:'backwards'})
      })
    }
  }
  $('.dial').hidden = count < 2
  $('#wheel-prev').onclick = () => rotate(-1)
  $('#wheel-next').onclick = () => rotate(1)
  hero.onkeydown = e => {
    if (!['ArrowLeft','ArrowRight'].includes(e.key) || count < 2) return
    e.preventDefault()
    rotate(e.key === 'ArrowLeft' ? -1 : 1)
    if (wheel.contains(e.target)) plates[index()].focus({preventScroll:true})
  }
  let start, suppressTap = false
  surface.onpointerdown = e => {
    if (e.target.setPointerCapture) e.target.setPointerCapture(e.pointerId)
    start = [e.clientX, e.clientY]
    suppressTap = false
  }
  surface.onpointercancel = () => { start = null }
  surface.onpointerup = e => {
    if (!start || count < 2) return
    const dx = e.clientX - start[0]
    const dy = e.clientY - start[1]
    start = null
    if (Math.abs(dx) > Math.max(32, Math.abs(dy))) {
      suppressTap = true
      rotate(dx < 0 ? 1 : -1)
    }
  }
  wheel.addEventListener('click', e => {
    if (suppressTap && e.detail) { e.stopPropagation(); suppressTap = false }
  }, {capture:true, signal:resetListeners()})
  rotate(0)
}

let wheelController
function resetListeners() {
  wheelController?.abort()
  wheelController = new AbortController()
  return wheelController.signal
}
