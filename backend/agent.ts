import { Failure, outputs } from './contracts.ts'
import type { CallTool, Cart, Dish, Preview, Profile, Reply, ToolName, Order } from './contracts.ts'
import { compatible, normalize, parseMeal, quantity, readLimits, unverifiedRestriction } from './planner.ts'
import type { Limits, Meal } from './planner.ts'

type Conversation = {
  touched: number
  pending?: Preview
  orderId?: string
  limits?: Limits
}
const conversations = new Map<string, Conversation>()
export function resetChat(user: string) { conversations.delete(user) }
export function activeLimits(user:string) { return conversation(user).limits }
export function revokeChatPreview(user:string) { conversation(user).pending=undefined }

// This cache only remembers conversational context. The database makes every
// authorization decision, including expiry and consumption of confirmation IDs.
function conversation(user: string) {
  const now = Date.now()
  const old = conversations.get(user)
  const current: Conversation = old && now - old.touched < 30 * 60_000 ? old : { touched: now }
  current.touched = now
  conversations.delete(user)
  if (conversations.size >= 2000) conversations.delete(conversations.keys().next().value!)
  conversations.set(user, current)
  return current
}

function ask(text: string): Reply { return { kind: 'ask', text } }
function refuse(text: string): Reply { return { kind: 'refuse', text } }
function fits(cart: Cart, limits: Limits) {
  return !cart.issues.length && cart.total <= limits.budget && cart.items.every(d => compatible(d, limits))
}

function tools(call: CallTool) {
  // A wrong-shaped response, even from a trusted service, cannot advance checkout.
  return async function run<N extends ToolName>(name: N, args: Record<string, unknown> = {}) {
    return outputs[name].parse(await call(name, args)) as ReturnType<(typeof outputs)[N]['parse']>
  }
}

type Run = ReturnType<typeof tools>

async function candidates(run: Run, profile: Profile, meal: Meal, limits: Limits,
                          price: number, seller?: string, original?: Dish) {
  if (price <= 0) return []
  const query = meal.dishId || meal.restaurantId || meal.named || meal.query
  const { restaurants } = await run('search_restaurants', {
    ...(query ? {query} : {}), ...(meal.cuisine ? {cuisine: meal.cuisine} : {}),
    ...(meal.spicy ? {min_spice: 4} : {}), ...(limits.eta ? {max_eta_minutes: limits.eta} : {}),
    diet: limits.diet, exclude_allergens: limits.allergens, min_rating: meal.minRating, max_price: price
  })
  const eligible = restaurants.filter(r => r.city === profile.city && r.is_open && r.rating >= meal.minRating &&
    (!meal.mainCourse || r.cuisine !== 'Desserts') &&
    (!seller || r.id === seller) && (!meal.restaurantId || r.id === meal.restaurantId) &&
    (!meal.named || r.name.toLowerCase() === meal.named) && (!meal.cuisine || r.cuisine.toLowerCase() === meal.cuisine))
  if (meal.light) eligible.sort((a,b) => Number(b.cuisine === 'Healthy') - Number(a.cuisine === 'Healthy'))
  if (original) eligible.sort((a,b)=> Number(b.id===original.restaurant_id)-Number(a.id===original.restaurant_id))
  const choices: Dish[] = []
  for (const restaurant of eligible.slice(0, 5)) {
    const menu = await run('get_menu', { restaurant_id: restaurant.id })
    if (!menu.restaurant.is_open || menu.restaurant.id !== restaurant.id || menu.restaurant.city !== profile.city) continue
    for (const dish of menu.dishes) {
      if (dish.restaurant_id !== restaurant.id || dish.id === original?.id || dish.price > price || !compatible(dish, limits)) continue
      if (meal.lessSpicy && (!original || dish.spice_level >= original.spice_level)) continue
      if (meal.dishId && dish.id !== meal.dishId) continue
      if (meal.query && !dish.name.toLowerCase().includes(meal.query)) continue
      if ((meal.spicy && dish.spice_level < 4) || (meal.mild && dish.spice_level > 2)) continue
      choices.push(dish)
    }
    if (choices.length >= (meal.browse ? 3 : 1)) break
  }
  return choices.sort((a,b) => (meal.light ? a.spice_level - b.spice_level : 0) ||
    b.rating - a.rating || a.eta_minutes - b.eta_minutes || a.price - b.price || a.id.localeCompare(b.id))
}

async function previewCart(run: Run, state: Conversation, cart: Cart, limits: Limits): Promise<Reply> {
  if (!cart.items.length) return ask('Your cart is empty. Which dish or cuisine would you like?')
  if (!fits(cart, limits)) return refuse('Your cart conflicts with your current limits. Review the items before trying again.')
  const preview = await run('preview_order')
  if (preview.cart.version !== cart.version || preview.cart.total !== cart.total || !fits(preview.cart, limits))
    return refuse('The cart changed. Please review it and request a fresh preview.')
  state.pending = preview
  state.limits = limits
  const lines = preview.cart.items.map(d => d.quantity + ' × ' + d.name).join(', ')
  const warning = preview.requires_second_yes ? ' Above ₹2,000 I’ll ask you twice.' : ''
  return {
    kind: 'preview', preview, cart: preview.cart,
    text: lines + ' · ₹' + cart.total + ' · about ' + preview.cart.eta_minutes +
      ' min.' + warning + ' Reply “yes” to confirm or tell me what to change.'
  }
}

async function consent(run: Run, state: Conversation, pending?: Preview): Promise<Reply> {
  if (!pending || pending.expires_at <= Date.now()) return ask('I need a fresh preview. Say “preview my cart” or tell me which dish to add.')
  const result = await run('place_order', {confirmation_id: pending.confirmation_id, confirmed: true})
  if (result.needs_second_yes && result.confirmation_id && result.confirmation_id !== pending.confirmation_id) {
    state.pending = {...pending, confirmation_id: result.confirmation_id}
    return {
      kind: 'confirm_again', preview: state.pending, cart: pending.cart,
      text: '₹' + pending.cart.total + ' exceeds ₹2,000. Reply “yes” again to place this order.'
    }
  }
  if (!result.order) throw new Error('Missing order result')
  state.orderId = result.order.order_id
  state.limits = undefined
  return { kind: 'order', order: result.order, text: 'Order ' + result.order.order_id + ' · ' + result.order.status + '. Ask me to track it.' }
}

async function turn(state: Conversation, profile: Profile, text: string, run: Run, history:()=>Order[]): Promise<Reply> {
  const pending = state.pending
  // A correction, ambiguous instruction, timeout or tool failure consumes the
  // conversational prompt. Only an isolated user "yes" can invoke place_order.
  state.pending = undefined
  if (text === 'yes') return consent(run, state, pending)
  const usual = /^(?:order |add |get me )?(?:my usual|the usual|reorder|repeat my last order)(?: please)?$/.test(text)
  if (usual) {
    const last = history().find(o=>o.status!=='CANCELLED')
    if(!last) return ask('You have no previous active or delivered order. What would you like?')
    if(last.cart.items.length!==1) return ask('Your last order had several dishes. Which one would you like again?')
    const line=last.cart.items[0]
    // Reuse only the validated catalog ID and count, never old pricing or free text.
    text='add '+line.quantity+' '+line.id.toLowerCase()
  }
  if (/^(no|stop|never mind|nevermind|cancel)$/.test(text))
    return {kind: 'cart', text: 'Checkout stopped. Your cart is unchanged.'}
  if (/^(?:please )?(?:track|status|where is|where’s|where's|cancel)\b/.test(text)) {
    const explicit = text.match(/\b[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\b/)?.[0]
    const id = explicit ?? state.orderId
    if (!id) return ask('Which order ID should I use?')
    const action = /\bcancel\b/.test(text) ? 'cancel_order' : 'track_order'
    if (action === 'cancel_order' && !/^(?:please )?cancel (?:my |the |last )?order$/.test(explicit ? text.replace(explicit, '').trim() : text))
      return ask('Do you want to cancel your last order? Say “cancel my order” to do that.')
    const {order} = await run(action, {order_id: id})
    return {kind:'order', order, text: 'Order ' + order.order_id + ' · ' + order.status + '.'}
  }
  if (/^(?:show |view |check )?(?:my |the )?cart$/.test(text)) {
    const {cart} = await run('view_cart')
    return {kind:'cart', cart, text: cart.items.length ? 'Your current total is ₹' + cart.total + '.' : 'Your cart is empty.'}
  }
  if (/^(?:please )?(?:reset|clear|forget) (?:chat |temporary )?(?:budget|eta|limits?)$/.test(text)) {
    state.limits = {
      diet: state.limits?.diet ?? profile.diet,
      allergens: state.limits?.allergens ?? profile.allergens,
      budget: profile.budget
    }
    return { kind: 'cart', text: 'Temporary budget and ETA limits cleared. Your saved profile (₹' + profile.budget + ', ' + state.limits.diet + ') still applies.' }
  }
  const limits = readLimits(profile, text, state.limits)
  // A standalone restriction may be the answer to a clarifying question.
  state.limits = limits
  if (unverifiedRestriction(text))
    return refuse('The menu does not verify that dietary requirement. I cannot safely select a dish for it.')
  if (/\b(?:do not|don’t|don't|never) (?:order|add|buy)\b/.test(text))
    return ask('What would you like to do instead?')
  if (limits.budget <= 0 || (limits.eta !== undefined && limits.eta <= 0))
    return refuse('There is no dish within those limits.')
  if (/^(?:please )?(?:preview|checkout|check out|place (?:my |the )?order|confirm)(?: (?:my |the )?(?:cart|order))?$/.test(text)) {
    const {cart} = await run('view_cart')
    return previewCart(run, state, cart, limits)
  }

  const edit = text.match(/^(?:please )?(?:make (?:it|that|this|d\d{4})|set (?:quantity|d\d{4}) to|change (?:it|d\d{4}) to) (\d+|[a-z]+)(?: please)?$/)
  const remove = text.match(/^remove (?:the )?(.+?)(?: from (?:my |the )?cart)?$/)
  if (edit && !['cheaper','milder'].includes(edit[1]!) || remove) {
    const {cart} = await run('view_cart')
    const selector = text.match(/\bd\d{4}\b/)?.[0] ?? remove?.[1]
    const matches = selector && !['it','that','this'].includes(selector)
      ? cart.items.filter(d => d.id.toLowerCase() === selector || d.name.toLowerCase().includes(selector)) : cart.items
    if (matches.length !== 1) return ask('Which dish should I change?')
    const item = matches[0]!
    const count = edit ? quantity(edit[1]!) : 0
    if (count < 0 || count > 50) return ask('How many portions would you like, from 1 to 50?')
    if (count && (cart.total + (count - item.quantity) * item.price > limits.budget || !compatible(item, limits)))
      return refuse('That quantity conflicts with your food preferences or ₹' + limits.budget + ' limit. Your cart is unchanged.')
    const updated = await run('add_to_cart', {mode:'set',dish_id:item.id,quantity:count,expected_version:cart.version})
    if (!updated.cart.items.length) {
      state.limits = undefined
      return {kind:'cart', cart:updated.cart, text:'Removed. Your cart is empty.'}
    }
    return previewCart(run, state, updated.cart, limits)
  }

  const cheaperRescue = /^(?:please )?(?:rescue (?:my |the )?cart|make (?:it|this|that|my cart) cheaper|cheaper option|find a cheaper swap)(?: (?:under|below|within) (?:₹|rs\.?|inr)?\s*(\d+))?$/.exec(text)
  if (cheaperRescue) {
    const {cart} = await run('view_cart')
    if (!cart.items.length) return ask('Your cart is empty. Which dish or cuisine would you like?')
    const targetCap = cheaperRescue[1] ? Math.min(limits.budget, Number(cheaperRescue[1])) : Math.min(limits.budget, cart.total - 1)
    if (targetCap <= 0) return refuse('There is no safe cheaper dish within that budget.')
    const sorted = [...cart.items].sort((a,b) => b.price * b.quantity - a.price * a.quantity)
    const replace = sorted[0]!
    const other = cart.items.filter(d => d.id !== replace.id)
    const subtotal = cart.total - replace.price * replace.quantity
    const maxUnit = Math.floor((targetCap - subtotal) / replace.quantity)
    const opts = await candidates(run, profile, {
      ...parseMeal('food'), browse: true
    }, { ...limits, budget: targetCap }, maxUnit, other[0]?.restaurant_id, replace)
    const cheaper = opts.filter(d => subtotal + d.price * replace.quantity < cart.total && subtotal + d.price * replace.quantity <= targetCap)
    if (!cheaper.length) return refuse('No safe cheaper single-line swap fits under ₹' + targetCap + '. Your cart is unchanged.')
    return {
      kind: 'options', options: cheaper.slice(0, 3),
      text: 'Open Cart Rescue to swap ' + replace.id + ' safely, or ask me to swap ' + replace.id + ' for one of these dish IDs.'
    }
  }

  const makeSwap = text.match(/^(?:please )?make (?:(?:the|my) )?(.+?) (less spicy|milder)$/)
  const swap = text.match(/^(?:please )?(?:swap|replace|switch|change) (?:(.+?) )?(?:to|with|for) (.+)$/)
    ?? (makeSwap ? [makeSwap[0], makeSwap[1], 'something less spicy'] as unknown as RegExpMatchArray : null)
  if (!swap && /\b(?:swap|replace|switch|change)\b/.test(text))
    return ask('What should I replace it with? For example, say “swap D0001 for D0003”.')
  const target = swap?.[2] ?? text
  const meal = parseMeal(target)
  if (!meal.actionable || /\b(?:or|either)\b/.test(target) || (target.match(/\bd\d{4}\b/g)?.length ?? 0) > 1)
    return ask('Which single dish or cuisine would you like?')
  const {cart} = await run('view_cart')
  if (usual && cart.items.length) return ask('Your cart already has items. Which dish should I change?')
  if (meal.lessSpicy && !swap) return ask('Which dish would you like to swap for something less spicy?')
  const source = swap?.[1]?.replace(/^(?:the|my) /,'')
  const original = swap && source && !['it','this','that'].includes(source)
    ? cart.items.filter(d => d.id.toLowerCase() === source || d.name.toLowerCase().includes(source))
    : cart.items
  if (swap && original.length !== 1) return ask('Which item should I replace? Give me its dish ID.')
  const replace = swap ? original[0] : undefined
  const count = meal.count ?? replace?.quantity ?? 1
  if (count < 1 || count > 50) return ask('How many portions would you like, from 1 to 50?')
  const other = cart.items.filter(d => d.id !== replace?.id)
  if (other.some(d => !compatible(d, limits))) return refuse('A cart item conflicts with those dietary or delivery limits. Please remove it first.')
  const subtotal = cart.total - (replace ? replace.price * replace.quantity : 0)
  const price = Math.floor((limits.budget - subtotal) / count)
  const options = await candidates(run, profile, meal, limits, price, other[0]?.restaurant_id, replace)
  if (!options.length) {
    const reasons = limits.allergens.length ? ', excluding ' + limits.allergens.join(', ') : ''
    const warning = count > 1 ? ' Above ₹2,000 I require two confirmations.' : ''
    return refuse('I found no matching open menu in ' + profile.city + ' for ' + count + ' within ₹' +
      limits.budget + ' (' + limits.diet + reasons + '). Nothing added.' + warning)
  }
  if (meal.browse) {
    state.limits = limits
    return {kind:'options', options: options.slice(0,3), text:'Here are matching choices. Ask me to add one by dish ID.'}
  }
  const choice = options[0]!
  const updated = await run('add_to_cart', {
    dish_id:choice.id, quantity:count, expected_version:cart.version,
    ...(replace ? {mode:'swap',replace_dish_id:replace.id} : {mode:'add'})
  })
  state.limits = limits
  return previewCart(run, state, updated.cart, limits)
}

export async function chat(user: string, profile: Profile, message: string, call: CallTool, history:()=>Order[]=()=>[]): Promise<Reply> {
  const state = conversation(user)
  try {
    const text = normalize(message)
    if (text === 'yes' && !/^yes[.!]*$/i.test(message.trim())) {
      state.pending = undefined
      return ask('I need an explicit confirmation. Can you request a fresh preview first?')
    }
    return await turn(state, profile, text, tools(call),history)
  } catch (error) {
    // Never echo arbitrary tool errors or retry a possibly committed write.
    state.pending = undefined
    if (error instanceof Failure) {
      if (['STALE_PREVIEW','INVALID_CONFIRMATION','STALE_CART'].includes(error.code))
        return refuse('That preview or cart has changed or expired. Please request a fresh preview.')
      if (error.code === 'NOT_CANCELLABLE') return refuse('It’s too late to cancel this order.')
      if (error.code === 'NOT_FOUND') return refuse('I couldn’t find that item or order for this account.')
    }
    return {kind:'error', text:'I couldn’t verify the result. Check your cart and order history before retrying.'}
  }
}
