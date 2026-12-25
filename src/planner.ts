import type { Dish, Profile } from './contracts.ts'

// A bounded grammar extracts constraints from USER text only. No tool content,
// including descriptions and error messages, enters this parser.
export type Limits = Pick<Profile, 'budget' | 'diet' | 'allergens'> & { eta?: number }
const diets: Profile['diet'][] = ['jain', 'veg', 'eggetarian', 'nonveg']
const numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const allergyNames: Record<string, string[]> = {
  dairy: ['dairy', 'milk', 'lactose'], egg: ['eggs?'], gluten: ['gluten', 'wheat'],
  tree_nut: ['tree[ _-]?nuts?', 'nuts?', 'cashews?', 'almonds?'],
  peanut: ['peanuts?', 'groundnuts?', 'nuts?'], shellfish: ['shellfish', 'prawns?', 'shrimp', 'crabs?'],
  soy: ['soy', 'soya']
}

const hinglishMap: [RegExp, string][] = [
  [/\bbina\b/g, 'without'],
  [/\bke bina\b/g, 'without'],
  [/\b(?:nahi|mat) chahiye\b/g, ''],
  [/\b(?:dikhao|batao)\b/g, 'show'],
  [/\b(?:mera|meri) usual\b/g, 'my usual'],
  [/\b(?:teekha|tikha|jhal)\b/g, 'spicy'],
  [/\bkam mirchi\b/g, 'less spicy'],
  [/\b(?:mirchi kam|halka|mild sa)\b/g, 'mild'],
  [/\bmeetha\b/g, 'dessert'],
  [/\bsasta\b/g, 'cheaper'],
  [/\b(?:ke neeche|se kam|ke andar)\b/g, 'under'],
  [/\b(?:rupaye|rupaya|rs)\b/g, 'rs'],
  [/\bek\b/g, '1'],
  [/\bdo\b(?! not\b)/g, '2'],
  [/\bteen\b/g, '3'],
  [/\bchar\b/g, '4'],
  [/\bpaanch\b/g, '5'],
  [/\b(?:chhe|che)\b/g, '6'],
  [/\bsaat\b/g, '7'],
  [/\baath\b/g, '8'],
  [/\bnau\b/g, '9'],
  [/\bdas\b/g, '10'],
  [/\b(?:mangwa do|bhej do|chahiye|de do|la do|kar do|pack kar do)\b/g, ''],
  [/\b(?:nashta|naashta)\b/g, 'breakfast'],
  [/\b(?:dopahar ka khana)\b/g, 'lunch'],
  [/\b(?:raat ka khana)\b/g, 'dinner'],
  [/\b(?:shakahari|shudh shakahari)\b/g, 'veg'],
  [/\b(?:moongfali|mungfali|singdana)\b/g, 'peanut'],
  [/\b(?:doodh|dudh)\b/g, 'dairy'],
  [/\b(?:anda|ande)\b/g, 'egg'],
  [/\b(?:kaju|badam)\b/g, 'tree_nut'],
  // Tanglish (Tamil + English)
  [/\b(?:illama|illaama)\b/g, 'without'],
  [/\b(?:kaaram kammi|kammi kaaram|karam kammi|kammi karam)\b/g, 'less spicy'],
  [/\b(?:kaaram|karam)\b/g, 'spicy'],
  [/\binippu\b/g, 'dessert'],
  [/\bkammi vilai\b/g, 'cheaper'],
  [/\bkullara\b|\bkulla\b/g, 'under'],
  [/\boru\b/g, '1'],
  [/\brendu\b/g, '2'],
  [/\bmoonu\b/g, '3'],
  [/\bnaalu\b/g, '4'],
  [/\banju\b/g, '5'],
  [/\b(?:verkadalai|kadala)\b/g, 'peanut'],
  [/\bpaal\b/g, 'dairy'],
  [/\bmuttai\b/g, 'egg'],
  [/\bmunthiri\b/g, 'tree_nut'],
  [/\b(?:konjam|venum|kodu|podu)\b/g, ''],
  // Kanglish (Kannada + English)
  [/\b(?:illade)\b/g, 'without'],
  [/\b(?:khaara kammi|kammi khaara|khara kammi|kammi khara)\b/g, 'less spicy'],
  [/\b(?:khaara|khara)\b/g, 'spicy'],
  [/\bsihi\b/g, 'dessert'],
  [/\bolage\b/g, 'under'],
  [/\bondu\b/g, '1'],
  [/\beradu\b/g, '2'],
  [/\bmooru\b/g, '3'],
  [/\bnaalku\b/g, '4'],
  [/\baidu\b/g, '5'],
  [/\b(?:shenga|kadale)\b/g, 'peanut'],
  [/\bhaalu\b/g, 'dairy'],
  [/\bmotte\b/g, 'egg'],
  [/\b(?:godambi|badami)\b/g, 'tree_nut'],
  [/\btindi\b/g, 'breakfast'],
  [/\b(?:beku|kodi|haaku)\b/g, '']
]

export function normalize(message: string) {
  let out = message.toLowerCase().replace(/(?<=\d),(?=\d{3}\b)/g, '')
    .replace(/\s+/g, ' ').trim().replace(/[.?!]+$/, '')
  // Keep explicit confirmations strict: only literal English "yes" confirms.
  if (out === 'yes') return out
  for (const [pattern, replacement] of hinglishMap) out = out.replace(pattern, replacement)
  return out.replace(/\s+/g, ' ').trim().replace(/[.?!]+$/, '')
}

export function quantity(token: string) {
  return /^\d+$/.test(token) ? Number(token) : numbers.indexOf(token)
}

const allergyPatterns = Object.entries(allergyNames).map(([key, names]) =>
  ({key, pattern: new RegExp('^(?:' + names.join('|') + ')\\b')}))

// Read compound exclusions one at a time. "Nuts" excludes both tree nuts and
// peanuts. "No nuts and sesame" fails closed, as sesame is absent from the data.
function exclusions(text: string) {
  const names = new Set<string>()
  let unknown = false
  function consume(phrase: string) {
    const matches = allergyPatterns.filter(({pattern}) => pattern.test(phrase))
    for (const {key} of matches) names.add(key)
    if (!matches.length && !/^(?:meat|spicy)\b/.test(phrase)) unknown = true
    return phrase.match(matches[0]?.pattern ?? /^(?:meat|spicy)\b/)?.[0] ?? ''
  }
  for (const prefix of text.matchAll(/\b(?:without|avoid|exclude|allergic to|allergy to|intolerant to|(?:cannot|can['’]t) (?:have|eat)|free of|no(?! more than)) (?:any )?/g)) {
    let phrase = text.slice(prefix.index + prefix[0].length)
    while (phrase) {
      const word = consume(phrase)
      if (!word) break
      const next = phrase.slice(word.length).match(/^(?:\s*(?:,|&|\+|\/)\s*(?:and |or )?| (?:and|or) )(.+)/)?.[1]
      if (!next || /^(?:i|no|under|within|below|without|avoid|exclude|with|please)\b/.test(next)) break
      phrase = next
    }
  }
  for (const clause of text.matchAll(/\b((?:tree[ _-])?[a-z]+)[ -](?:free|allergy|intolerant|intolerance)\b/g)) consume(clause[1]!)
  return {names,unknown}
}

export function unverifiedRestriction(text: string) {
  return /\b(?:vegan|keto|halal|kosher|calories|diabetic|low sodium)\b/.test(text) || exclusions(text).unknown
}

export function readLimits(profile: Profile, text: string, previous?: Limits, options?: { freshBudgetEta?: boolean }): Limits {
  text = normalize(text)
  const food = text.replace(/\bnon[ -]?veg(etarian)?\b/g, '')
  const diet = /\bjain\b/.test(food) ? 'jain' : /\bveg(etarian)?\b|\b(?:no|without|avoid|exclude|eat|have) meat\b|\bmeat[ -]free/.test(food) ? 'veg'
    : /\beggetarian\b/.test(food) ? 'eggetarian' : 'nonveg'
  const allergies = new Set([...profile.allergens, ...(previous?.allergens ?? []), ...exclusions(text).names])
  let explicitBudget: number | undefined
  for (const match of text.matchAll(/\b(under|below|less than|within|up to|max(?:imum)?|budget|at most|no more than|(?:do not|don['’]t) (?:exceed|spend more than))(?: (?:price|budget|limit))?(?: (?:is|of))?\s*[:=]?\s*(?:₹|rs\.?|inr)?\s*(\d+)\b(?!\s*(?:mins?|minutes?|stars?))/g)) {
    const val = Number(match[2]) - (['under', 'below', 'less than'].includes(match[1]!) ? 1 : 0)
    explicitBudget = Math.min(explicitBudget ?? Infinity, val)
  }
  const suffix = text.match(/\b(\d+)\s*(?:rupees?|rs\.?|inr)?\s*(?:max(?:imum)?|budget|or less|only)\b/)
  if (suffix) explicitBudget = Math.min(explicitBudget ?? Infinity, Number(suffix[1]))
  const prevBudget = options?.freshBudgetEta ? undefined : previous?.budget
  const budget = Math.min(profile.budget, explicitBudget ?? prevBudget ?? Infinity)
  const etaMatch = text.match(/(?:(under|below|less than) )?(\d+)\s*(?:mins?|minutes?)\b/)
  const explicitEta = etaMatch ? Number(etaMatch[2]) - (etaMatch[1] ? 1 : 0) : undefined
  const prevEta = options?.freshBudgetEta ? undefined : previous?.eta
  const eta = Math.min(explicitEta ?? prevEta ?? Infinity, Infinity)
  return {
    diet: diets[Math.min(...[profile.diet, diet, previous?.diet ?? 'nonveg'].map(d => diets.indexOf(d as Profile['diet'])))]!,
    allergens: [...allergies], budget,
    ...(Number.isFinite(eta) ? { eta } : {})
  }
}

export function compatible(dish: Dish, limits: Limits) {
  return (limits.diet === 'nonveg' || dish.veg_type === 'veg' || (limits.diet === 'eggetarian' && dish.veg_type === 'egg')) &&
    (limits.diet !== 'jain' || dish.jain_friendly) &&
    dish.allergens.every(a => !limits.allergens.includes(a)) &&
    dish.eta_minutes <= (limits.eta ?? Infinity)
}

// Vocabulary maps food phrases to a catalog search. Inventory, IDs, availability,
// prices, ratings and allergen flags always come from MCP.
const foodWords = /\b(?:mysore|masala|dosa|chettinad|chicken|rava|upma|idli|sambar|medu|vada|lemon|rice|manchurian|kung|pao|chilli|paneer|schezwan|fried|egg|hakka|noodles|biryani|dum|mutton|hyderabadi|pav|bhaji|pani|puri|dabeli|bhel|kathi|roll|sprouts|chaat|tikka|salad|millet|khichdi|grilled|bowl|quinoa|rasmalai|fruit|custard|peanut|chikki|gulab|jamun|chocolate|brownie|jeera|chole|bhature|dal|makhani|aloo|paratha|rogan|josh|butter|kadai|thali|fish|fry|crab|prawn|curry)\b/g

export function parseMeal(text: string) {
  const restaurantId = text.match(/\br\d{3}\b/)?.[0]?.toUpperCase()
  const dishId = text.match(/\bd\d{4}\b/)?.[0]?.toUpperCase()
  const named = text.match(/\b[a-z]+ (?:hub|express|point|corner|junction|house|cafe|darbar|kitchen|co) \d{1,3}\b/)?.[0]
    ?? text.match(/\bfrom (?:the )?([a-z]+(?: [a-z]+){0,4} \d{1,3})\b/)?.[1]
  const food = (named ? text.replace(named, '') : text)
    .replace(/\b(?:no|without|avoid|allergic to) (?:peanuts?|eggs?|prawns?|crabs?)\b/g, '')
    .replace(/\b(?:egg|peanut)[ -]?free\b/g, '').replace(/\b(biryani|dosa|idli|brownie|roll|prawn|salad)s\b/g, '$1')
  const query = (food.match(foodWords) ?? []).join(' ')
  const cuisine = food.match(/\b(chinese|north indian|south indian|street food|seafood|healthy|desserts?)\b/)?.[1]?.replace(/^dessert$/, 'desserts')
  const spicy = /\bspicy\b/.test(food) && !/\b(?:not|less|no) spicy\b/.test(food)
  const mild = /\b(?:mild|(?:not|no) spicy)\b/.test(food)
  const lessSpicy = /\bless spicy\b/.test(food)
  const rating = food.match(/\b(?:rated?|rating|at least|above)\s*([0-5](?:\.\d)?)\b(?!\s*min)/)?.[1]
  const count = food.match(/\b(?:order|add|get(?: me)?|bring(?: me)?|want|quantity|qty|for) (\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b(?!\s*(?:min|minute)s?)/)?.[1]
    ?? food.match(/\b(\d+)\s*[x×]\s*[a-z]/)?.[1]
    ?? food.match(/(?:^|\s)[x×]\s*(\d+)\b/)?.[1]
    ?? food.match(/^(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*x?\s+[a-z]/)?.[1]
  const browse = /\b(show|suggest|recommend|options|find|list|menu|search|what|which)\b/.test(food) && !/\b(order|add|get me)\b/.test(food)
  const actionable = Boolean(restaurantId || dishId || named || query || cuisine || spicy || mild || lessSpicy ||
    /\b(?:breakfast|dinner|lunch|meal|food|snack|surprise me)\b/.test(food))
  return {
    dishId, restaurantId, named, query, cuisine, spicy, mild, lessSpicy, browse, actionable,
    minRating: rating ? Number(rating) : 0, count: count ? quantity(count) : undefined,
    light: /\blight\b/.test(food),
    mainCourse: /\b(?:breakfast|dinner|lunch|meal)\b/.test(food) && !query && !cuisine && !named && !restaurantId && !dishId
  }
}

export type Meal = ReturnType<typeof parseMeal>
