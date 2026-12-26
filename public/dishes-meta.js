export const CUISINES = [
  { name: 'All', value: '', img: '/art/veg-thali.jpg', tagline: 'Curated kitchens across your city' },
  { name: 'South Indian', value: 'South Indian', img: '/art/masala-dosa.jpg', tagline: 'Crisp dosas, idlis & coastal spice' },
  { name: 'North Indian', value: 'North Indian', img: '/art/butter-chicken.jpg', tagline: 'Slow-simmered gravies & tandoor' },
  { name: 'Biryani', value: 'Biryani', img: '/art/hyderabadi-biryani.jpg', tagline: 'Saffron dum pots & aromatic rice' },
  { name: 'Chinese', value: 'Chinese', img: '/art/hakka-noodles.jpg', tagline: 'Wok-tossed noodles & fiery sauces' },
  { name: 'Street Food', value: 'Street Food', img: '/art/pani-puri.jpg', tagline: 'Tangy chaat, crisp puris & pav' },
  { name: 'Healthy', value: 'Healthy', img: '/art/quinoa-salad.jpg', tagline: 'Fresh bowls, sprouts & grains' },
  { name: 'Seafood', value: 'Seafood', img: '/art/prawn-curry.jpg', tagline: 'Coastal curries & crispy catch' },
  { name: 'Desserts', value: 'Desserts', img: '/art/gulab-jamun.jpg', tagline: 'Warm mithai & rich sweets' }
]

const cuisineArt = {
  'South Indian': '/art/masala-dosa.jpg',
  'North Indian': '/art/butter-chicken.jpg',
  Chinese: '/art/hakka-noodles.jpg',
  Biryani: '/art/hyderabadi-biryani.jpg',
  'Street Food': '/art/pani-puri.jpg',
  Seafood: '/art/prawn-curry.jpg',
  Healthy: '/art/quinoa-salad.jpg',
  Desserts: '/art/gulab-jamun.jpg'
}

const photoCache = new Map()
export function dishPhoto(name, cuisine = '') {
  const key = (name || '') + '|' + (cuisine || '')
  const cached = photoCache.get(key)
  if (cached) return cached
  const url = resolveDishPhoto(name, cuisine)
  if (photoCache.size > 500) photoCache.clear()
  photoCache.set(key, url)
  return url
}

function resolveDishPhoto(name, cuisine = '') {
  const n = (name || '').toLowerCase()
  if (n.includes('mysore masala dosa')) return '/art/mysore-masala-dosa.jpg'
  if (n.includes('masala dosa') || n.includes('dosa')) return '/art/masala-dosa.jpg'
  if (n.includes('idli')) return '/art/idli.jpg'
  if (n.includes('medu vada') || (n.includes('vada') && !n.includes('pav'))) return '/art/vada.jpg'
  if (n.includes('upma')) return '/art/rava-upma.jpg'
  if (n.includes('aloo paratha') || n.includes('paratha')) return '/art/aloo-paratha.jpg'
  if (n.includes('bhel puri')) return '/art/bhel-puri.jpg'
  if (n.includes('pani puri')) return '/art/pani-puri.jpg'
  if (n.includes('pav bhaji')) return '/art/pav-bhaji.jpg'
  if (n.includes('vada pav')) return '/art/vada-pav.jpg'
  if (n.includes('dabeli')) return '/art/dabeli.jpg'
  if (n.includes('kathi roll')) return '/art/kathi-roll.jpg'
  if (n.includes('butter chicken')) return '/art/butter-chicken.jpg'
  if (n.includes('chettinad')) return '/art/chettinad-chicken.jpg'
  if (n.includes('chilli paneer')) return '/art/chilli-paneer.jpg'
  if (n.includes('brownie')) return '/art/brownie.jpg'
  if (n.includes('chole bhature')) return '/art/chole-bhature.jpg'
  if (n.includes('crab')) return '/art/crab-masala.jpg'
  if (n.includes('dal makhani')) return '/art/dal-makhani.jpg'
  if (n.includes('egg biryani')) return '/art/egg-biryani.jpg'
  if (n.includes('mutton biryani')) return '/art/mutton-biryani.jpg'
  if (n.includes('paneer biryani')) return '/art/paneer-biryani.jpg'
  if (n.includes('veg dum biryani') || n.includes('veg biryani')) return '/art/veg-biryani.jpg'
  if (n.includes('biryani')) return '/art/hyderabadi-biryani.jpg'
  if (n.includes('fried rice')) return '/art/fried-rice.jpg'
  if (n.includes('fish fry')) return '/art/fish-fry.jpg'
  if (n.includes('custard')) return '/art/custard.jpg'
  if (n.includes('grilled chicken bowl')) return '/art/grilled-chicken-bowl.jpg'
  if (n.includes('gulab jamun')) return '/art/gulab-jamun.jpg'
  if (n.includes('rasmalai')) return '/art/rasmalai.jpg'
  if (n.includes('chikki')) return '/art/peanut-chikki.jpg'
  if (n.includes('jeera rice')) return '/art/jeera-rice.jpg'
  if (n.includes('lemon rice')) return '/art/lemon-rice.jpg'
  if (n.includes('kadai paneer')) return '/art/kadai-paneer.jpg'
  if (n.includes('kung pao')) return '/art/kung-pao-chicken.jpg'
  if (n.includes('khichdi')) return '/art/millet-khichdi.jpg'
  if (n.includes('paneer butter masala')) return '/art/paneer-butter-masala.jpg'
  if (n.includes('paneer tikka')) return '/art/paneer-tikka.jpg'
  if (n.includes('prawn')) return '/art/prawn-curry.jpg'
  if (n.includes('quinoa')) return '/art/quinoa-salad.jpg'
  if (n.includes('rogan josh')) return '/art/rogan-josh.jpg'
  if (n.includes('sprouts')) return '/art/sprouts-chaat.jpg'
  if (n.includes('hakka') || n.includes('noodles')) return '/art/hakka-noodles.jpg'
  if (n.includes('manchurian')) return '/art/manchurian.jpg'
  if (n.includes('thali')) return '/art/veg-thali.jpg'
  return cuisineArt[cuisine] || '/art/hyderabadi-biryani.jpg'
}

// Typical recipe ingredients for display only (safety checks always use server-listed allergens).
const BASE_INGREDIENTS = [
  ['mysore masala dosa', ['Fermented Rice Batter', 'Red Garlic Chutney', 'Spiced Potato Masala', 'Clarified Ghee', 'Curry Leaves']],
  ['masala dosa', ['Rice & Lentil Batter', 'Potato Masala', 'Mustard Seeds', 'Coconut Chutney', 'Sambar']],
  ['idli sambar', ['Steamed Rice Cakes', 'Toor Dal Sambar', 'Tamarind', 'Coconut Chutney', 'Curry Leaves']],
  ['medu vada', ['Urad Dal Fritter', 'Black Pepper', 'Green Chilli', 'Ginger', 'Coconut Chutney']],
  ['rava upma', ['Roasted Semolina', 'Mustard Seeds', 'Cashew & Peas', 'Ginger', 'Lemon Juice']],
  ['aloo paratha', ['Whole Wheat Dough', 'Spiced Potato', 'Cumin & Coriander', 'Fresh Mint', 'Butter']],
  ['bhel puri', ['Puffed Rice', 'Sev Crunch', 'Tamarind Chutney', 'Mint Chutney', 'Onion & Tomato']],
  ['pani puri', ['Crisp Semolina Shells', 'Spiced Mint Water', 'Tamarind Date Dip', 'Boiled Potato', 'Chickpeas']],
  ['pav bhaji', ['Mashed Veg Bhaji', 'Toasted Butter Pav', 'Kashmiri Chilli', 'Red Onion', 'Fresh Lime']],
  ['vada pav', ['Spiced Potato Fritter', 'Soft Ladi Pav', 'Garlic Dry Chutney', 'Green Chilli', 'Tamarind Dip']],
  ['dabeli', ['Sweet-Spiced Potato', 'Toasted Bun', 'Pomegranate Seeds', 'Masala Peanuts', 'Nylon Sev']],
  ['kathi roll', ['Flaky Paratha Wrap', 'Charred Chicken', 'Pickled Onions', 'Mint Chutney', 'Chaat Masala']],
  ['butter chicken', ['Tandoori Chicken', 'Velvet Tomato Gravy', 'Butter & Cream', 'Kasuri Methi', 'Cardamom']],
  ['chettinad chicken', ['Free-Range Chicken', 'Roasted Peppercorns', 'Star Anise', 'Curry Leaves', 'Shallots']],
  ['chilli paneer', ['Crispy Paneer Cubes', 'Bell Peppers', 'Soy & Garlic Glaze', 'Spring Onion', 'Green Chilli']],
  ['brownie', ['Dark Cocoa', 'Melted Butter', 'Brown Sugar', 'Flour', 'Vanilla Bean']],
  ['chole bhature', ['Slow-Cooked Chickpeas', 'Fluffy Fried Bhature', 'Amchur Spice', 'Pickled Onion', 'Ginger Juliennes']],
  ['crab masala', ['Coastal Crab', 'Fresh Coconut', 'Byadgi Chilli', 'Curry Leaves', 'Kokum']],
  ['dal makhani', ['Black Urad Lentils', 'Red Kidney Beans', 'Slow-Simmered Butter', 'Cream Swirl', 'Smoked Ginger']],
  ['egg biryani', ['Basmati Rice', 'Spiced Boiled Eggs', 'Saffron Milk', 'Fried Onions', 'Mint & Coriander']],
  ['mutton biryani', ['Tender Mutton', 'Aged Basmati', 'Saffron & Rose Water', 'Caramelised Onion', 'Whole Spices']],
  ['paneer biryani', ['Saffron Basmati', 'Marinated Paneer', 'Mint Leaves', 'Ghee', 'Fried Shallots']],
  ['veg dum biryani', ['Long-Grain Basmati', 'Seasonal Vegetables', 'Saffron Threads', 'Mint & Cilantro', 'Kewra Essence']],
  ['hyderabadi chicken biryani', ['Bone-In Chicken', 'Aged Basmati Rice', 'Saffron & Ghee', 'Birista Onions', 'Fresh Mint']],
  ['egg fried rice', ['Wok-Tossed Rice', 'Scrambled Egg', 'Spring Onion', 'Light Soy', 'White Pepper']],
  ['schezwan fried rice', ['Smoky Rice', 'Schezwan Chilli Paste', 'Crunchy Cabbage', 'Burnt Garlic', 'Spring Onion']],
  ['fish fry', ['Marinated Fish Fillet', 'Red Chilli Paste', 'Turmeric & Lime', 'Curry Leaves', 'Rice Flour Crisp']],
  ['fruit custard', ['Vanilla Custard', 'Seasonal Mango', 'Pomegranate', 'Apple & Banana', 'Cardamom']],
  ['grilled chicken bowl', ['Herb-Grilled Chicken', 'Quinoa & Greens', 'Roasted Peppers', 'Citrus Dressing', 'Cherry Tomato']],
  ['gulab jamun', ['Milk Solids (Khoya)', 'Rose Sugar Syrup', 'Green Cardamom', 'Saffron Strands', 'Pistachio Sliver']],
  ['rasmalai', ['Soft Paneer Discs', 'Saffron Rabri Milk', 'Cardamom Pods', 'Almond Flakes', 'Pistachio']],
  ['peanut chikki', ['Roasted Peanuts', 'Caramelised Jaggery', 'Cardamom', 'Sea Salt Pinch', 'Ghee Glaze']],
  ['jeera rice', ['Fluffy Basmati', 'Roasted Cumin Seeds', 'Clarified Ghee', 'Bay Leaf', 'Coriander']],
  ['lemon rice', ['Tempered Rice', 'Fresh Lemon Juice', 'Mustard Seeds', 'Curry Leaves', 'Roasted Peanuts']],
  ['kadai paneer', ['Charred Paneer', 'Bell Pepper & Onion', 'Crushed Coriander', 'Tomato Masala', 'Kasuri Methi']],
  ['kung pao chicken', ['Diced Chicken', 'Dried Red Chillies', 'Roasted Peanuts', 'Garlic Ginger Sauce', 'Scallion']],
  ['millet khichdi', ['Foxtail Millet', 'Yellow Moong Dal', 'Turmeric & Cumin', 'Seasonal Veggies', 'Desi Ghee']],
  ['paneer butter masala', ['Soft Paneer Cubes', 'Cashew Tomato Gravy', 'Cream & Butter', 'Fenugreek Leaf', 'Cardamom']],
  ['paneer tikka', ['Char-Grilled Paneer', 'Spiced Hung Curd', 'Capsicum & Onion', 'Chaat Masala', 'Mint Chutney']],
  ['prawn curry', ['Coastal Prawns', 'Coconut Milk', 'Tamarind Tang', 'Curry Leaves', 'Mustard Oil']],
  ['quinoa salad', ['Tri-Color Quinoa', 'Crisp Cucumber', 'Avocado & Herbs', 'Pomegranate', 'Lemon Olive Oil']],
  ['rogan josh', ['Braised Lamb', 'Kashmiri Chilli', 'Fennel & Dry Ginger', 'Yoghurt Base', 'Black Cardamom']],
  ['sprouts chaat', ['Steamed Moong Sprouts', 'Diced Tomato & Onion', 'Raw Mango', 'Fresh Lime', 'Roasted Cumin']],
  ['vada pav', ['Potato Batata Vada', 'Soft Pav Bread', 'Garlic Chutney', 'Fried Green Chilli', 'Mint Dip']],
  ['veg hakka noodles', ['Wok Noodles', 'Julienne Bell Pepper', 'Carrot & Cabbage', 'Burnt Garlic', 'Soy Glaze']],
  ['veg manchurian', ['Crispy Veg Dumplings', 'Dark Soy & Ginger', 'Green Chilli', 'Spring Onion', 'Coriander']],
  ['veg thali', ['Coastal Curry', 'Steamed Rice', 'Crisp Papad', 'Poriyal Stir-Fry', 'Payasam Sweet']]
]

export function getIngredients(dishName) {
  const n = (dishName || '').toLowerCase()
  for (const [key, list] of BASE_INGREDIENTS) {
    if (n.includes(key)) return list
  }
  return ['Chef Spice Blend', 'Fresh Herbs', 'Seasonal Produce', 'Signature Sauce']
}
