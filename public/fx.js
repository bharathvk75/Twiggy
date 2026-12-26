const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function initSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  if (reducedMotion()) {
    splash.remove()
    return
  }
  let done = false
  const finish = () => {
    if (done) return
    done = true
    splash.classList.add('is-done')
    setTimeout(() => splash.remove(), 460)
  }
  splash.addEventListener('click', finish, { once: true })
  setTimeout(finish, 1250)
}

export function popElement(el) {
  if (!el || reducedMotion()) return
  el.classList.remove('is-pop')
  void el.offsetWidth
  el.classList.add('is-pop')
}

export function animateNumber(el, target, format = v => String(Math.round(v)), duration = 420) {
  if (!el) return
  if (reducedMotion() || Number.isNaN(target)) {
    el.textContent = format(target)
    return
  }
  const from = Number(el.dataset.numVal ?? 0)
  el.dataset.numVal = String(target)
  if (from === target) {
    el.textContent = format(target)
    return
  }
  const start = performance.now()
  const step = now => {
    const t = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - t, 3)
    el.textContent = format(from + (target - from) * eased)
    if (t < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

export function syncSegThumb(container) {
  if (!container) return
  const thumb = container.querySelector('.seg-thumb')
  const active = container.querySelector('button.is-active')
  if (!thumb || !active) return
  thumb.style.width = active.offsetWidth + 'px'
  thumb.style.transform = `translate3d(${active.offsetLeft}px, 0, 0)`
}

export function flyToCart(sourceEl, imgSrc) {
  if (reducedMotion() || !sourceEl) return
  const cartDesktop = document.getElementById('count')
  const cartMobile = document.getElementById('cart-tab')
  const target = (cartMobile && cartMobile.offsetParent !== null) ? cartMobile : cartDesktop
  if (!target) return
  const from = sourceEl.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  if (!from.width || !to.width) return

  const flyer = document.createElement('div')
  flyer.className = 'fly-dish'
  flyer.setAttribute('aria-hidden', 'true')
  if (imgSrc) {
    const img = document.createElement('img')
    img.src = imgSrc
    img.alt = ''
    flyer.append(img)
  }
  const sx = from.left + from.width / 2
  const sy = from.top + from.height / 2
  const ex = to.left + to.width / 2
  const ey = to.top + to.height / 2
  const cx = (sx + ex) / 2
  const cy = Math.min(sy, ey) - 110
  flyer.style.left = sx + 'px'
  flyer.style.top = sy + 'px'
  document.body.append(flyer)

  const start = performance.now()
  const duration = 560
  const tick = now => {
    const t = Math.min(1, (now - start) / duration)
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    const inv = 1 - e
    const x = inv * inv * sx + 2 * inv * e * cx + e * e * ex
    const y = inv * inv * sy + 2 * inv * e * cy + e * e * ey
    const scale = 1 - 0.62 * e
    flyer.style.transform = `translate3d(${x - sx}px, ${y - sy}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${(e * 28).toFixed(1)}deg)`
    flyer.style.opacity = String(t > 0.8 ? (1 - t) * 5 : 1)
    if (t < 1) requestAnimationFrame(tick)
    else {
      flyer.remove()
      popElement(target)
    }
  }
  requestAnimationFrame(tick)
}

export function initInteractiveFx() {
  if (reducedMotion()) return

  const spawnRipple = (btn, clientX, clientY) => {
    const rect = btn.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ripple = document.createElement('span')
    ripple.className = 'fx-ripple'
    const size = Math.max(rect.width, rect.height) * 1.5
    ripple.style.width = ripple.style.height = size + 'px'
    ripple.style.left = (clientX ? clientX - rect.left : rect.width / 2) + 'px'
    ripple.style.top = (clientY ? clientY - rect.top : rect.height / 2) + 'px'
    btn.append(ripple)
    setTimeout(() => ripple.remove(), 480)
  }

  const spawnSparks = (x, y) => {
    const colors = ['#FF624A', '#FFD166', '#38B249', '#FFF3C4']
    for (let i = 0; i < 8; i++) {
      const spark = document.createElement('span')
      spark.className = 'fx-spark'
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.35
      const dist = 18 + Math.random() * 24
      spark.style.left = x + 'px'
      spark.style.top = y + 'px'
      spark.style.background = colors[i % colors.length]
      spark.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px')
      spark.style.setProperty('--dy', Math.round(Math.sin(angle) * dist) + 'px')
      document.body.append(spark)
      setTimeout(() => spark.remove(), 540)
    }
  }

  document.addEventListener('pointerdown', event => {
    const btn = event.target instanceof Element ? event.target.closest('button') : null
    if (!btn || btn.disabled) return
    if (btn.matches('.btn-coral, .btn-demo, .confirm-pill, .pop-add, .card-cta, .view-more, .choices button, nav button, .cat-bubble, .chip-pill')) {
      spawnRipple(btn, event.clientX, event.clientY)
    }
    if (btn.matches('.pop-add, .card-cta.lime, .btn-demo') && event.clientX) {
      spawnSparks(event.clientX, event.clientY)
    }
  }, { passive: true })

  if (!matchMedia('(pointer: fine)').matches) return

  let activeTilt = null
  let activeMag = null
  let rafId = 0
  let lastEvent = null

  const applyPointer = () => {
    rafId = 0
    const event = lastEvent
    if (!event) return
    const target = event.target instanceof Element ? event.target : null
    if (!target) return

    const card = target.closest('.pop-card, .media-card, .kpi-card, .report-row')
    if (activeTilt && activeTilt !== card) {
      activeTilt.style.removeProperty('--rx')
      activeTilt.style.removeProperty('--ry')
      activeTilt = null
    }
    if (card) {
      const rect = card.getBoundingClientRect()
      const px = (event.clientX - rect.left) / rect.width
      const py = (event.clientY - rect.top) / rect.height
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%')
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%')
      if (card.matches('.pop-card, .media-card')) {
        card.style.setProperty('--ry', ((px - 0.5) * 7).toFixed(2) + 'deg')
        card.style.setProperty('--rx', ((0.5 - py) * 7).toFixed(2) + 'deg')
        activeTilt = card
      }
    }

    const mag = target.closest('.pop-add, .rail-circle, .search-circle, .send-circle')
    if (activeMag && activeMag !== mag) {
      activeMag.style.removeProperty('--tx')
      activeMag.style.removeProperty('--ty')
      activeMag = null
    }
    if (mag) {
      const rect = mag.getBoundingClientRect()
      const dx = (event.clientX - (rect.left + rect.width / 2)) * 0.22
      const dy = (event.clientY - (rect.top + rect.height / 2)) * 0.22
      mag.style.setProperty('--tx', dx.toFixed(1) + 'px')
      mag.style.setProperty('--ty', dy.toFixed(1) + 'px')
      activeMag = mag
    }
  }

  document.addEventListener('pointermove', event => {
    lastEvent = event
    if (!rafId) rafId = requestAnimationFrame(applyPointer)
  }, { passive: true })

  document.addEventListener('pointerleave', () => {
    if (activeTilt) {
      activeTilt.style.removeProperty('--rx')
      activeTilt.style.removeProperty('--ry')
      activeTilt = null
    }
    if (activeMag) {
      activeMag.style.removeProperty('--tx')
      activeMag.style.removeProperty('--ty')
      activeMag = null
    }
  }, { passive: true })
}

export function fireConfetti() {
  if (reducedMotion()) return
  const canvas = document.createElement('canvas')
  canvas.className = 'confetti-layer'
  canvas.setAttribute('aria-hidden', 'true')
  document.body.append(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) { canvas.remove(); return }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  canvas.width = w * dpr
  canvas.height = h * dpr
  ctx.scale(dpr, dpr)

  const colors = ['#FF5E42', '#FFD166', '#38B249', '#FFF3C4', '#E11D48', '#FF9A3C']
  const pieces = Array.from({ length: 110 }, () => ({
    x: w * 0.5,
    y: h * 0.34,
    vx: (Math.random() - 0.5) * 16,
    vy: -5 - Math.random() * 9,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 0.28,
    color: colors[Math.floor(Math.random() * colors.length)]
  }))

  const start = performance.now()
  const duration = 2300
  const tick = now => {
    const elapsed = now - start
    ctx.clearRect(0, 0, w, h)
    for (const p of pieces) {
      p.vy += 0.22
      p.vx *= 0.986
      p.x += p.vx
      p.y += p.vy
      p.rot += p.vr
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.globalAlpha = Math.max(0, 1 - elapsed / duration)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
      ctx.restore()
    }
    if (elapsed < duration) requestAnimationFrame(tick)
    else canvas.remove()
  }
  requestAnimationFrame(tick)
}
