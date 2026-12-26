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
    setTimeout(() => splash.remove(), 520)
  }
  splash.addEventListener('click', finish, { once: true })
  setTimeout(finish, 2300)
}

export function initSnow() {
  const host = document.getElementById('snow')
  if (!host || reducedMotion()) return
  for (let i = 0; i < 10; i++) {
    const flake = document.createElement('span')
    flake.className = i % 3 === 0 ? 'flake gold' : 'flake'
    host.append(flake)
  }
}

export function initSmoothCursor() {
  if (reducedMotion() || !matchMedia('(pointer: fine)').matches || window.innerWidth < 900) return
  const dot = document.createElement('div')
  const ring = document.createElement('div')
  dot.className = 'cursor-dot'
  ring.className = 'cursor-ring'
  dot.setAttribute('aria-hidden', 'true')
  ring.setAttribute('aria-hidden', 'true')
  document.body.append(dot, ring)

  let tx = -100, ty = -100
  let rx = -100, ry = -100
  let visible = false
  let frame = 0

  const render = () => {
    rx += (tx - rx) * 0.16
    ry += (ty - ry) * 0.16
    dot.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -50%)`
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`
    frame = requestAnimationFrame(render)
  }

  addEventListener('pointermove', event => {
    tx = event.clientX
    ty = event.clientY
    if (!visible) {
      visible = true
      rx = tx
      ry = ty
      dot.classList.add('is-visible')
      ring.classList.add('is-visible')
      frame = requestAnimationFrame(render)
    }
    const target = event.target instanceof Element ? event.target.closest('a,button,input,select,summary,[role=button]') : null
    ring.classList.toggle('is-hover', Boolean(target))
  }, { passive: true })

  addEventListener('pointerdown', () => ring.classList.add('is-down'), { passive: true })
  addEventListener('pointerup', () => ring.classList.remove('is-down'), { passive: true })
  document.addEventListener('mouseleave', () => {
    visible = false
    dot.classList.remove('is-visible')
    ring.classList.remove('is-visible')
    cancelAnimationFrame(frame)
  })
}

export function fireConfetti() {
  if (reducedMotion()) return
  const canvas = document.createElement('canvas')
  canvas.className = 'confetti-layer'
  canvas.setAttribute('aria-hidden', 'true')
  document.body.append(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvas.remove()
    return
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  canvas.width = w * dpr
  canvas.height = h * dpr
  ctx.scale(dpr, dpr)

  const colors = ['#D0BCFE', '#4EDEA3', '#C8FF6B', '#FF8E72', '#921B3A', '#EAE1FF']
  const originX = w * 0.5
  const originY = h * 0.34
  const pieces = Array.from({ length: 90 }, () => {
    const angle = (Math.random() * Math.PI * 1.4) - Math.PI * 1.2
    const speed = 4 + Math.random() * 9
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1) * 0.75 + (Math.random() - 0.5) * 4,
      vy: -Math.abs(Math.sin(angle) * speed) - 2 - Math.random() * 4,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1
    }
  })

  const start = performance.now()
  const duration = 2400
  const tick = (now) => {
    const elapsed = now - start
    ctx.clearRect(0, 0, w, h)
    for (const p of pieces) {
      p.vy += 0.22
      p.vx *= 0.985
      p.x += p.vx
      p.y += p.vy
      p.rot += p.vr
      p.alpha = Math.max(0, 1 - elapsed / duration)
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.globalAlpha = p.alpha
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
      ctx.restore()
    }
    if (elapsed < duration) requestAnimationFrame(tick)
    else canvas.remove()
  }
  requestAnimationFrame(tick)
}

export function popElement(el) {
  if (!el || reducedMotion()) return
  el.classList.remove('is-pop')
  void el.offsetWidth
  el.classList.add('is-pop')
}

export function initInteractiveFx() {
  if (reducedMotion()) return

  const spawnRipple = (btn, clientX, clientY) => {
    const rect = btn.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ripple = document.createElement('span')
    ripple.className = 'fx-ripple'
    const size = Math.max(rect.width, rect.height) * 1.4
    ripple.style.width = ripple.style.height = size + 'px'
    const x = clientX ? clientX - rect.left : rect.width / 2
    const y = clientY ? clientY - rect.top : rect.height / 2
    ripple.style.left = x + 'px'
    ripple.style.top = y + 'px'
    btn.append(ripple)
    setTimeout(() => ripple.remove(), 520)
  }

  const spawnSparks = (x, y) => {
    const colors = ['#C8FF6B', '#D0BCFE', '#5BC49F', '#FF8E72']
    for (let i = 0; i < 6; i++) {
      const spark = document.createElement('span')
      spark.className = 'fx-spark'
      const angle = (Math.PI * 2 * i) / 6 + (Math.random() - 0.5) * 0.5
      const dist = 18 + Math.random() * 18
      spark.style.left = x + 'px'
      spark.style.top = y + 'px'
      spark.style.background = colors[i % colors.length]
      spark.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px')
      spark.style.setProperty('--dy', Math.round(Math.sin(angle) * dist) + 'px')
      document.body.append(spark)
      setTimeout(() => spark.remove(), 520)
    }
  }

  document.addEventListener('pointerdown', event => {
    const btn = event.target instanceof Element ? event.target.closest('button') : null
    if (!btn || btn.disabled) return
    if (btn.matches('.primary, .lime, .card-cta, .choices button, .chip-btn, nav button')) {
      spawnRipple(btn, event.clientX, event.clientY)
    }
    if (btn.matches('.lime, .card-cta.lime, #demo') && event.clientX) {
      spawnSparks(event.clientX, event.clientY)
    }
  }, { passive: true })

  if (!matchMedia('(pointer: fine)').matches) return

  let activeTilt = null
  document.addEventListener('pointermove', event => {
    const target = event.target instanceof Element ? event.target : null
    if (!target) return
    const surface = target.closest('.card, .panel, .hero, .auth')
    if (surface) {
      const rect = surface.getBoundingClientRect()
      surface.style.setProperty('--mx', ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + '%')
      surface.style.setProperty('--my', ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + '%')
    }
    const card = target.closest('.media-card')
    if (activeTilt && activeTilt !== card) {
      activeTilt.style.removeProperty('--rx')
      activeTilt.style.removeProperty('--ry')
      activeTilt = null
    }
    if (card) {
      const rect = card.getBoundingClientRect()
      const px = (event.clientX - rect.left) / rect.width - 0.5
      const py = (event.clientY - rect.top) / rect.height - 0.5
      card.style.setProperty('--ry', (px * 4.5).toFixed(2) + 'deg')
      card.style.setProperty('--rx', (-py * 4.5).toFixed(2) + 'deg')
      activeTilt = card
    }
  }, { passive: true })
}
