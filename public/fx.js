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
    setTimeout(() => splash.remove(), 480)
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

export function flyToTable(sourceEl, imgSrc) {
  if (reducedMotion() || !sourceEl) return
  const desktopTarget = document.getElementById('platter-stage') || document.getElementById('count')
  const mobileTarget = document.getElementById('cart-tab')
  const target = (mobileTarget && mobileTarget.offsetParent !== null) ? mobileTarget : desktopTarget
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
  const cy = Math.min(sy, ey) - 120
  flyer.style.left = sx + 'px'
  flyer.style.top = sy + 'px'
  document.body.append(flyer)

  const start = performance.now()
  const duration = 600
  const tick = now => {
    const t = Math.min(1, (now - start) / duration)
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    const inv = 1 - e
    const x = inv * inv * sx + 2 * inv * e * cx + e * e * ex
    const y = inv * inv * sy + 2 * inv * e * cy + e * e * ey
    const scale = 1 - 0.55 * e
    flyer.style.transform = `translate3d(${x - sx}px, ${y - sy}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${(e * 32).toFixed(1)}deg)`
    flyer.style.opacity = String(t > 0.82 ? (1 - t) * 5.5 : 1)
    if (t < 1) requestAnimationFrame(tick)
    else {
      flyer.remove()
      popElement(target)
      popElement(document.getElementById('count'))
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
    const colors = ['#F5B700', '#C42430', '#FFE499', '#1E6B3A']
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
    if (btn.matches('.btn-gold, .btn-oxblood, .btn-crimson, .book-nav-btn, .card-cta, .choices button, .mast-nav button')) {
      spawnRipple(btn, event.clientX, event.clientY)
    }
    if (btn.matches('.btn-gold, .card-cta.lime') && event.clientX) {
      spawnSparks(event.clientX, event.clientY)
    }
  }, { passive: true })

  // Subtle scroll-linked hero plate rotation & reveal
  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed')
        revealObserver.unobserve(entry.target)
      }
    }
  }, { threshold: 0.12 })

  for (const el of document.querySelectorAll('.reveal-on-scroll')) {
    revealObserver.observe(el)
  }

  if (!matchMedia('(pointer: fine)').matches) return

  let rafId = 0
  let lastEv = null
  let activeCard = null
  const heroPlate = () => document.getElementById('hero-plate')

  const onFrame = () => {
    rafId = 0
    const ev = lastEv
    if (!ev) return
    const target = ev.target instanceof Element ? ev.target : null
    if (!target) return

    const card = target.closest('.media-card, .order-desk-kpi')
    if (activeCard && activeCard !== card) {
      activeCard.style.removeProperty('--rx')
      activeCard.style.removeProperty('--ry')
      activeCard = null
    }
    if (card) {
      const r = card.getBoundingClientRect()
      const px = (ev.clientX - r.left) / r.width
      const py = (ev.clientY - r.top) / r.height
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%')
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%')
      if (card.matches('.media-card')) {
        card.style.setProperty('--ry', ((px - 0.5) * 6).toFixed(2) + 'deg')
        card.style.setProperty('--rx', ((0.5 - py) * 6).toFixed(2) + 'deg')
        activeCard = card
      }
    }

    const plate = heroPlate()
    if (plate && target.closest('.hero-editorial')) {
      const r = plate.getBoundingClientRect()
      const dx = (ev.clientX - (r.left + r.width / 2)) * 0.03
      const dy = (ev.clientY - (r.top + r.height / 2)) * 0.03
      plate.style.setProperty('--px', dx.toFixed(1) + 'px')
      plate.style.setProperty('--py', dy.toFixed(1) + 'px')
    }
  }

  document.addEventListener('pointermove', ev => {
    lastEv = ev
    if (!rafId) rafId = requestAnimationFrame(onFrame)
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

  const colors = ['#F5B700', '#C42430', '#FFE499', '#1E6B3A', '#FBF7F0']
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
