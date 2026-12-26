import { $, node, button, group, money, allergenList, allergenName } from './ui.js'
import { dishPhoto } from './dishes-meta.js'

export function splitBill(total, people) {
  const low = Math.floor(total / people)
  const extra = total % people
  return extra ? [[extra,low+1],[people-extra,low]] : [[people,low]]
}

export function refreshSplit(total) {
  const slider = $('#split-size')
  $('#split').hidden = !total
  if (!total) {
    $('#split').open = false
    slider.value = '2'
  }
  function update() {
    const people = slider.valueAsNumber
    $('#split-count').textContent = String(people)
    const parts = splitBill(total,people)
    $('#share-short').textContent = 'Up to ' + money(parts[0][1]) + ' each'
    $('#split-result').replaceChildren(...parts.map(([n,amount]) =>
      group('between',node('span', n + (n === 1 ? ' person' : ' people')), node('strong',money(amount) + ' each'))))
  }
  slider.oninput = update
  update()
}

function decorate(now) {
  const month = now.getMonth()
  if (month !== 11 && !(month === 0 && now.getDate() <= 7)) return
  const year = now.getFullYear() + Number(month === 11)
  $('#feast-banner').classList.add('festive')
  $('#occasion').textContent = '❄  Christmas & New Year   /   ' + year
  $('#year-clock').hidden = false
  const days = Math.round((Date.UTC(year,0,1) - Date.UTC(now.getFullYear(),month,now.getDate())) / 86400000)
  $('#days-left').textContent = days > 0 ? days + (days === 1 ? ' day' : ' days') : 'Cheers!'
  $('#countdown-label').textContent = days > 0 ? 'until ' + year : 'Happy ' + year
  for (const spark of document.querySelectorAll('.firework')) {
    for (let i=0;i<16;i++) {
      const ray = node('i')
      ray.style.rotate = i * 22.5 + 'deg'
      spark.append(ray)
    }
  }
}

export function guestMatch(dish, diet, exclusions) {
  if (dish.allergens.some(a=>exclusions.includes(a))) return false
  if (diet === 'jain') return dish.veg_type === 'veg' && dish.jain_friendly
  if (diet === 'veg') return dish.veg_type === 'veg'
  if (diet === 'eggetarian') return dish.veg_type !== 'nonveg'
  return true
}

export function shortlist(items) {
  const picks = []
  const seen = new Set()
  for (const [label,rank] of [
    ['Lowest cost',(a,b)=>a.price-b.price],
    ['Fastest',(a,b)=>a.eta_minutes-b.eta_minutes],
    ['Top rated',(a,b)=>b.rating-a.rating]
  ]) {
    const best = [...items].sort((a,b)=>rank(a.dish,b.dish) ||
      b.dish.rating-a.dish.rating || a.dish.price-b.dish.price ||
      a.dish.eta_minutes-b.dish.eta_minutes || a.dish.id.localeCompare(b.dish.id))[0]
    if (!best) break
    if (seen.has(best.dish.id)) {
      picks.find(p=>p.dish.id===best.dish.id).label += ' · ' + label
    } else {
      seen.add(best.dish.id)
      picks.push({...best,label})
    }
  }
  return picks
}

export function initFeast({ app, tool, visible, edit, loadCart, setDrawer }) {
  decorate(new Date())
  const modal = $('#feast'), form = $('#feast-form'), result = $('#feast-options')
  const status = $('#feast-status'), submit = $('#find-feasts')
  const fields = form.elements
  let generation = 0
  for (const name of allergenList) {
    const input = node('input')
    input.type = 'checkbox'
    input.value = name
    input.name = 'exclude'
    const label = node('label',null,'check')
    label.append(input,allergenName(name))
    $('#guest-allergens').append(label)
  }
  function reset() {
    generation++
    result.replaceChildren()
    status.textContent = ''
    submit.disabled = false
    const cap = Math.floor(fields.limit.valueAsNumber / fields.people.valueAsNumber)
    $('#per-head').textContent = form.matches(':valid') && Number.isFinite(cap)
      ? money(cap) + ' per person at most · One kitchen' : 'Enter a valid group size and spending limit.'
  }
  form.oninput = reset
  modal.onclose = () => { form.reset(); reset() }
  $('#plan-feast').onclick = () => {
    if (app.busy || !app.profile) return
    const {city,budget,allergens,diet} = app.profile
    fields.limit.max = fields.limit.value = String(budget)
    $('#feast-profile').textContent = [city,diet,'Limit '+money(budget),
      ...(allergens.length ? ['Excludes '+allergens.map(allergenName).join(', ')] : [])].join(' · ')
    reset()
    modal.showModal()
  }

  form.onsubmit = async event => {
    event.preventDefault()
    if (submit.disabled || app.busy) return
    reset()
    const run = generation
    const current = () => run === generation && modal.open && !!app.profile
    const data = new FormData(form)
    const people = Number(data.get('people'))
    const limit = Math.min(app.profile.budget,Number(data.get('limit')))
    const eta = Number(data.get('eta')) || Infinity
    const diet = data.get('diet'), excluded = data.getAll('exclude')
    const meal = data.get('meal')
    const eligible = d => guestMatch(d,diet,excluded) && d.eta_minutes <= eta
    submit.disabled = true
    status.textContent = 'Checking your cart…'
    try {
      const {cart} = await tool('view_cart')
      if (!current()) return
      if (!app.cart || app.cart.version !== cart.version || cart.issues.length || cart.items.some(d=>!eligible(d))) {
        status.textContent = 'Review your cart first. It changed or conflicts with a guest preference.'
        result.append(button('Review cart',async ()=>{ modal.close(); try { await loadCart() } catch { /* Cart shows its retry action. */ } if (app.profile) setDrawer(true) },'btn-gold-sm'))
        return
      }
      const room = limit - cart.total
      const seller = cart.items[0]?.restaurant_id
      const {restaurants} = await tool('search_restaurants')
      if (!current()) return
      const kitchens = restaurants.filter(r=>r.is_open && r.city === app.profile.city && (!seller || r.id === seller) &&
        (meal === 'any' || (meal === 'sweet') === (r.cuisine === 'Desserts')))
      const matches = []
      // Limit concurrent reads and discard obsolete searches when the user edits a filter.
      for (let i=0;i<kitchens.length;i+=4) {
        status.textContent = 'Checking menus · ' + i + ' / ' + kitchens.length
        const menus = await Promise.all(kitchens.slice(i,i+4).map(r=>tool('get_menu',{restaurant_id:r.id})))
        if (!current()) return
        for (const {restaurant:r,dishes} of menus) {
          if (!r.is_open || r.city !== app.profile.city || (seller && seller !== r.id)) continue
          for (const dish of dishes) {
            const existing = cart.items.find(x=>x.id===dish.id)?.quantity ?? 0
            if (dish.restaurant_id === r.id && existing + people <= 50 && visible(dish,r,{}) && eligible(dish))
              matches.push({dish,restaurant:r})
          }
        }
      }
      const available = matches.filter(x=>x.dish.price * people <= room)
      const context = seller ? ' Your existing cart limits results to its kitchen.' : ''
      if (!available.length) {
        const cheapest = Math.min(...matches.map(x=>x.dish.price)) * people + cart.total
        status.textContent = (matches.length ? 'The least expensive matching order would total ' + money(cheapest) +
          ', above your limit by ' + money(cheapest-limit) + '.' :
          'No matching dishes in the open menus for these filters.') + context + ' Nothing added.'
        return
      }
      status.textContent = available.length + ' matching menu items across ' + new Set(available.map(x=>x.restaurant.id)).size +
        ' kitchens.' + context + ' Cart so far ' + money(cart.total) + '.'
      for (const {dish,restaurant,label} of shortlist(available)) {
        const total = dish.price * people
        const image = node('img')
        image.alt = ''
        image.src = dishPhoto(dish.name,restaurant.cuisine)
        const add = button('Add ' + people + ' × ' + money(dish.price), async () => {
          if (app.busy || !current() || add.disabled) return
          add.disabled = true
          try {
            const menu = await tool('get_menu',{restaurant_id:restaurant.id})
            if (!current()) return
            const fresh = menu.dishes.find(d=>d.id === dish.id)
            if (!menu.restaurant.is_open || !fresh || fresh.price !== dish.price ||
              fresh.eta_minutes !== dish.eta_minutes || !eligible(fresh) ||
              !visible(fresh,menu.restaurant,{}) || app.cart?.version !== cart.version) {
              reset()
              status.textContent = 'The quote changed. Search again for current options.'
              return
            }
            generation++
            modal.close()
            $('#split-size').value = String(people)
            await edit({dish_id:dish.id,quantity:people},true)
          } catch {
            if (current()) status.textContent = 'Could not verify this menu. No items added.'
          } finally { add.disabled = false }
        },'btn-gold-sm')
        const info = group('feast-info',node('span',label,'ed-kicker'),node('strong',dish.name),
          node('small', restaurant.name + ' · ★ ' + dish.rating + ' · ' + dish.eta_minutes + ' min'),
          node('small',dish.allergens.length ? 'Listed: '+dish.allergens.map(allergenName).join(', ') : 'No listed allergens'),
          node('b',money(total)+' for '+people+' · '+money(room-total)+' left'),add)
        result.append(group('feast-pick',image,info))
      }
    } catch {
      if (current()) status.textContent = 'Could not check every menu. Please try again. Nothing added.'
    } finally {
      if (current()) submit.disabled = false
    }
  }
}
