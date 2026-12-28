import { $, node, button, group, money } from './ui.js'
import { CUISINES, dishPhoto } from './dishes-meta.js'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export function initDiscovery(openAuth, startDemo) {
  for (const close of document.querySelectorAll('.dismiss')) close.onclick = () => close.closest('dialog').close()
  $('#signin').onclick = () => openAuth(false)
  $('#join').onclick = () => openAuth(true)
  $('#meet-genie').onclick = $('#guide').onclick = $('#tour').onclick = () => $('#how').showModal()
  $('#launch-demo').onclick = () => { $('#how').close(); startDemo() }
  $('#demo').onclick = () => startDemo()
  const dishes = [
    ['Paneer Biryani', 'feast'], ['Masala Dosa', 'masala-dosa'],
    ['Paneer Tikka', 'paneer-tikka'], ['Gulab Jamun', 'gulab-jamun']
  ]
  let current = 0
  function step(direction) {
    current = (current + direction + dishes.length) % dishes.length
    const [name, file] = dishes[current]
    const cover = $('#cover')
    cover.alt = $('#caption').textContent = name
    cover.src = '/art/' + file + '.jpg'
    $('#slide-num').textContent = '0' + (current + 1) + ' / 04'
    if (!reduced.matches) cover.animate([
      {opacity: 0, transform: 'translateX(' + direction * 50 + 'px) scale(1.12)'},
      {opacity: 1, transform: 'none'}
    ], {duration: 680, easing: 'cubic-bezier(.2,.7,.1,1)'})
  }
  $('#prev').onclick = () => step(-1)
  $('#next').onclick = () => step(1)
  const stage = $('.stage')
  let start
  stage.onpointerdown = e => { start = e.clientX }
  stage.onpointerup = e => {
    if (Math.abs(e.clientX - start) > 50) step(e.clientX < start ? 1 : -1)
  }
  $('.spotlight').onpointermove = e => {
    if (!reduced.matches && e.pointerType === 'mouse') {
      stage.style.translate = (e.clientX / innerWidth - .5) * 24 + 'px ' + (e.clientY / innerHeight - .5) * 16 + 'px'
    }
  }
  for (let i = 0; i < 18; i++) {
    const spark = node('i')
    spark.style.left = 12 + Math.random() * 76 + '%'
    spark.style.animationDelay = -Math.random() * 7 + 's'
    $('.sparks').append(spark)
  }
  const rail = $('#tastes')
  for (const c of CUISINES.slice(1)) {
    const photo = node('img')
    photo.alt = ''
    photo.src = c.img
    const card = button('', () => {
      $('#taste-photo').src = c.img
      $('#taste-title').textContent = c.name
      $('#taste-note').textContent = c.tagline
      $('#taste-demo').onclick = () => { $('#taste-preview').close(); startDemo(c.value) }
      $('#taste-preview').showModal()
    })
    card.append(photo, node('span', c.name))
    rail.append(card)
  }
  function move(dir) {
    const end = rail.scrollWidth - rail.clientWidth
    const left = dir > 0 && rail.scrollLeft >= end - 2 ? 0 :
      dir < 0 && rail.scrollLeft <= 2 ? end : rail.scrollLeft + dir * rail.clientWidth * .72
    rail.scrollTo({left, behavior: reduced.matches ? 'instant' : 'smooth'})
  }
  $('#back').onclick = () => move(-1)
  $('#forward').onclick = () => move(1)
  let touchX
  rail.addEventListener('pointerdown', e => { touchX = e.clientX })
  rail.addEventListener('pointercancel', () => { touchX = undefined })
  rail.addEventListener('pointerup', e => {
    const distance = touchX - e.clientX
    touchX = undefined
    if (Math.abs(distance) < 45) return
    move(Math.sign(distance))
    const cancelTap = event => { event.preventDefault(); event.stopPropagation() }
    rail.addEventListener('click', cancelTap, {capture:true, once:true})
    setTimeout(() => rail.removeEventListener('click',cancelTap,true),350)
  })
}

export function compareDishes(app, inspect) {
  const list = app.bookDishes
  if (!list.length) return
  const remaining = app.profile.budget - (app.cart?.total || 0)
  const choices = $('#choices')
  choices.replaceChildren()
  const selects = ['First dish', 'Second dish'].map((label, index) => {
    const select = node('select')
    select.setAttribute('aria-label', label)
    for (const { dish, restaurant } of list) select.add(new Option(dish.name + ' · ' + restaurant.name))
    select.selectedIndex = Math.min(index, list.length - 1)
    select.onchange = render
    choices.append(select)
    return select
  })
  const slider = $('#portions')
  slider.value = '1'
  slider.oninput = render
  function render() {
    const quantity = slider.valueAsNumber
    $('#servings').textContent = String(quantity)
    $('#comparison').replaceChildren(...selects.map(select => {
      const {dish, restaurant} = list[select.selectedIndex]
      const image = node('img')
      image.src = dishPhoto(dish.name, restaurant.cuisine)
      image.alt = ''
      const balance = remaining - dish.price * quantity
      const different = app.cart?.items.some(item => item.restaurant_id !== restaurant.id)
      return group('candidate', image, node('strong', dish.name), node('small', restaurant.name),
        node('b', money(dish.price * quantity) + ' · ' + dish.eta_minutes + ' min'),
        node('span', different ? 'Different kitchen from cart' : money(Math.abs(balance)) + (balance < 0 ? ' over budget' : ' left after adding')),
        button('View dish', () => inspect(dish, restaurant), 'btn-gold-sm'))
    }))
  }
  render()
  $('#matches').showModal()
}
