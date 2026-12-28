export const $ = selector => document.querySelector(selector)
export const money = value => '₹' + value.toLocaleString('en-IN')
export const allergenName = value => value.replaceAll('_', ' ')
export const allergenList = ['peanut', 'tree_nut', 'dairy', 'soy', 'gluten', 'egg', 'shellfish']

// All user, catalogue and agent strings are plain text, never HTML.
export function node(name, text, className) {
  const element = document.createElement(name)
  if (text != null) element.textContent = text
  if (className) element.className = className
  return element
}
export function button(label, action, className) {
  const element = node('button', label, className)
  element.type = 'button'
  element.onclick = action
  return element
}
export function group(className, ...children) {
  const element = node('div', null, className)
  element.append(...children)
  return element
}

export function mountFields(host, profile) {
  host.replaceChildren($('#fields').content.cloneNode(true))
  const field = name => host.querySelector('[name=' + name + ']')
  if (profile) {
    for (const name of ['city','diet','budget','address','lat','lng']) field(name).value = profile[name]
  }
  field('city').onchange = () => {
    field('lat').value = field('lng').value = ''
  }
  for (const name of allergenList) {
    const label = node('label', null, 'check')
    const box = node('input')
    box.type = 'checkbox'
    box.name = 'allergens'
    box.value = name
    box.checked = profile?.allergens.includes(name) ?? false
    label.append(box, allergenName(name))
    host.querySelector('.allergens').append(label)
  }
}
export function profileInput(data) {
  const profile = {
    city: data.get('city'), diet: data.get('diet'), budget: Number(data.get('budget')),
    address: data.get('address').trim(), allergens: data.getAll('allergens')
  }
  for (const key of ['lat','lng']) if (data.get(key)) profile[key] = Number(data.get(key))
  return profile
}
export function receipt(cart) {
  const wrap = group('receipt')
  for (const line of cart.items) {
    wrap.append(node('p', line.quantity + ' × ' + line.name + ' · ' + line.id + ' · ' + money(line.quantity * line.price)))
  }
  wrap.append(node('strong', 'Total ' + money(cart.total) + ' · ' + cart.eta_minutes + ' min estimated'))
  return wrap
}
