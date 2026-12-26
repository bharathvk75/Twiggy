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
  setTimeout(finish, 1400)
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
    const size = Math.max(rect.width, rect.height) * 1.5
    ripple.style.width = ripple.style.height = size + 'px'
    ripple.style.left = (clientX ? clientX - rect.left : rect.width / 2) + 'px'
    ripple.style.top = (clientY ? clientY - rect.top : rect.height / 2) + 'px'
    btn.append(ripple)
    setTimeout(() => ripple.remove(), 480)
  }

  const spawnSparks = (x, y) => {
    const colors = ['#FF5E42', '#FFD166', '#22C55E', '#FFF3C4']
    for (let i = 0; i < 7; i++) {
      const spark = document.createElement('span')
      spark.className = 'fx-spark'
      const angle = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.4
      const dist = 16 + Math.random() * 20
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
    if (btn.matches('.btn-coral, .btn-demo, .confirm-pill, .pop-add, .card-cta, .view-more, .choices button, nav button, .cat-bubble')) {
      spawnRipple(btn, event.clientX, event.clientY)
    }
    if (btn.matches('.pop-add, .card-cta.lime, .btn-demo') && event.clientX) {
      spawnSparks(event.clientX, event.clientY)
    }
  }, { passive: true })

  if (!matchMedia('(pointer: fine)').matches) return

  document.addEventListener('pointermove', event => {
    const target = event.target instanceof Element ? event.target : null
    if (!target) return
    const card = target.closest('.pop-card, .media-card, .kpi-card')
    if (card) {
      const rect = card.getBoundingClientRect()
      card.style.setProperty('--mx', ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + '%')
      card.style.setProperty('--my', ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + '%')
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

  // Warm Holiday 2026→27 palette: coral, gold, basil-green, cream
  const colors = ['#FF5E42', '#FFD166', '#22C55E', '#FFF3C4', '#E11D48', '#FF9A3C']
  const pieces = Array.from({ length: 85 }, () => ({
    x: w * 0.5,
    y: h * 0.34,
    vx: (Math.random() - 0.5) * 14,
    vy: -4 - Math.random() * 8,
    size: 5 + Math.random() * 5,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 0.24,
    color: colors[Math.floor(Math.random() * colors.length)]
  }))

  const start = performance.now()
  const duration = 2200
  const tick = now => {
    const elapsed = now - start
    ctx.clearRect(0, 0, w, h)
    for (const p of pieces) {
      p.vy += 0.22
      p.vx *= 0.985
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
