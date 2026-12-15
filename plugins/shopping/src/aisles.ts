import type { AisleDef, LearnedItem, StapleItem } from './types';

export const DEFAULT_AISLES: readonly AisleDef[] = [
  { id: 'produce', name: 'Fruit & Veg', order: 0, builtIn: true },
  { id: 'bakery', name: 'Bakery', order: 1, builtIn: true },
  { id: 'dairy', name: 'Dairy & Eggs', order: 2, builtIn: true },
  { id: 'meat', name: 'Meat & Fish', order: 3, builtIn: true },
  { id: 'chilled', name: 'Chilled & Deli', order: 4, builtIn: true },
  { id: 'pantry', name: 'Cupboard & Tins', order: 5, builtIn: true },
  { id: 'frozen', name: 'Frozen', order: 6, builtIn: true },
  { id: 'drinks', name: 'Drinks', order: 7, builtIn: true },
  { id: 'snacks', name: 'Snacks & Treats', order: 8, builtIn: true },
  { id: 'household', name: 'Household', order: 9, builtIn: true },
  { id: 'health', name: 'Health & Personal', order: 10, builtIn: true },
  { id: 'other', name: 'Other', order: 11, builtIn: true },
];

export const BUILTIN_AISLE_KEYWORDS: Record<string, readonly string[]> = {
  produce: [
    'apple', 'apples', 'banana', 'bananas', 'orange', 'oranges', 'lemon', 'lemons', 'lime', 'limes',
    'grape', 'grapes', 'strawberry', 'strawberries', 'blueberry', 'blueberries', 'raspberry', 'raspberries',
    'blackberry', 'blackberries', 'pear', 'pears', 'peach', 'peaches', 'plum', 'plums', 'mango', 'mangoes',
    'pineapple', 'watermelon', 'melon', 'kiwi', 'avocado', 'avocados', 'cherry', 'cherries', 'clementine',
    'satsuma', 'grapefruit', 'pomegranate', 'tomato', 'tomatoes', 'cherry tomato', 'potato', 'potatoes',
    'sweet potato', 'onion', 'onions', 'red onion', 'spring onion', 'shallot', 'garlic', 'ginger',
    'carrot', 'carrots', 'broccoli', 'cauliflower', 'cabbage', 'lettuce', 'spinach', 'kale', 'rocket',
    'arugula', 'salad', 'cucumber', 'pepper', 'peppers', 'bell pepper', 'chilli', 'chillies', 'chili',
    'jalapeno', 'mushroom', 'mushrooms', 'courgette', 'courgettes', 'zucchini', 'aubergine', 'eggplant',
    'celery', 'leek', 'leeks', 'parsnip', 'beetroot', 'radish', 'sweetcorn', 'corn on the cob',
    'green beans', 'runner beans', 'peas', 'mangetout', 'sugar snap', 'asparagus', 'sprouts', 'squash',
    'butternut', 'pumpkin', 'basil', 'coriander', 'cilantro', 'parsley', 'mint', 'rosemary', 'thyme',
    'chives', 'dill', 'fresh herb', 'herbs', 'fruit', 'veg', 'vegetables',
  ],
  bakery: [
    'bread', 'loaf', 'sourdough', 'baguette', 'ciabatta', 'bagel', 'bagels', 'roll', 'rolls', 'bap',
    'baps', 'bun', 'buns', 'brioche', 'wrap', 'wraps', 'tortilla', 'tortillas', 'pitta', 'pita',
    'naan', 'flatbread', 'crumpet', 'crumpets', 'muffin', 'muffins', 'croissant', 'croissants',
    'pain au chocolat', 'pastry', 'pastries', 'scone', 'scones', 'cake', 'brownie', 'doughnut', 'donut',
    'flapjack', 'focaccia', 'pancake', 'waffle', 'hot cross',
  ],
  dairy: [
    'milk', 'semi-skimmed', 'skimmed', 'whole milk', 'oat milk', 'almond milk', 'soy milk', 'soya milk',
    'butter', 'margarine', 'spread', 'lurpak', 'flora', 'cheese', 'cheddar', 'mozzarella', 'parmesan',
    'brie', 'feta', 'halloumi', 'halloumi', 'gouda', 'camembert', 'ricotta', 'mascarpone', 'cream cheese',
    'philadelphia', 'cottage cheese', 'paneer', 'yoghurt', 'yogurt', 'greek yoghurt', 'kefir',
    'cream', 'double cream', 'single cream', 'whipping cream', 'sour cream', 'creme fraiche',
    'egg', 'eggs', 'free range eggs', 'custard',
  ],
  meat: [
    'chicken', 'chicken breast', 'chicken thigh', 'wings', 'drumsticks', 'turkey', 'duck',
    'beef', 'mince', 'ground beef', 'steak', 'sirloin', 'ribeye', 'brisket', 'roast beef',
    'pork', 'pork chop', 'bacon', 'gammon', 'sausage', 'sausages', 'chorizo', 'lamb', 'lamb chop',
    'venison', 'meatball', 'meatballs', 'burger', 'burgers', 'salmon', 'cod', 'haddock', 'tuna steak',
    'mackerel', 'trout', 'sea bass', 'prawn', 'prawns', 'shrimp', 'scallop', 'mussel', 'squid',
    'fish', 'fish fillet', 'smoked salmon', 'kipper', 'sardine',
  ],
  chilled: [
    'ham', 'salami', 'prosciutto', 'pepperoni', 'pastrami', 'cooked chicken', 'deli',
    'hummus', 'houmous', 'guacamole', 'salsa', 'tzatziki', 'pesto', 'fresh pasta', 'gnocchi',
    'ravioli', 'tortellini', 'tofu', 'tempeh', 'quorn', 'falafel', 'quiche', 'scotch egg',
    'pork pie', 'coleslaw', 'potato salad', 'ready meal', 'soup', 'fresh soup', 'pizza', 'garlic bread',
    'olives', 'antipasti', 'sushi', 'sandwich', 'wrap filler',
  ],
  pantry: [
    'pasta', 'spaghetti', 'penne', 'fusilli', 'macaroni', 'lasagne', 'noodle', 'noodles', 'ramen',
    'rice', 'basmati', 'jasmine rice', 'risotto', 'couscous', 'quinoa', 'bulgur', 'lentil', 'lentils',
    'chickpea', 'chickpeas', 'kidney beans', 'black beans', 'cannellini', 'baked beans', 'beans',
    'chopped tomatoes', 'tinned tomatoes', 'passata', 'tomato puree', 'tomato paste', 'tinned tuna',
    'coconut milk', 'sweetcorn tin', 'stock', 'stock cube', 'gravy', 'flour', 'plain flour',
    'self-raising', 'bread flour', 'cornflour', 'baking powder', 'bicarbonate', 'yeast',
    'sugar', 'caster sugar', 'icing sugar', 'brown sugar', 'honey', 'maple syrup', 'golden syrup',
    'jam', 'marmalade', 'peanut butter', 'almond butter', 'nutella', 'marmite',
    'olive oil', 'vegetable oil', 'sunflower oil', 'rapeseed oil', 'sesame oil', 'vinegar', 'balsamic',
    'soy sauce', 'fish sauce', 'oyster sauce', 'worcestershire', 'ketchup', 'mayonnaise', 'mayo',
    'mustard', 'bbq sauce', 'hot sauce', 'sriracha', 'curry paste', 'chutney', 'relish', 'pickles',
    'salt', 'peppercorn', 'paprika', 'cumin', 'turmeric', 'garam masala', 'cinnamon', 'oregano',
    'thyme dried', 'chilli flakes', 'spice', 'seasoning', 'cereal', 'oats', 'porridge', 'granola',
    'muesli', 'weetabix', 'cornflakes', 'tinned', 'tin', 'jar', 'sauce', 'condiment',
  ],
  frozen: [
    'frozen', 'ice cream', 'sorbet', 'lolly', 'lollies', 'frozen peas', 'frozen berries',
    'frozen chips', 'french fries', 'wedges', 'hash brown', 'hash browns', 'fish finger', 'fish fingers',
    'chicken nugget', 'nuggets', 'frozen pizza', 'frozen veg', 'edamame', 'ice cube', 'ice cubes',
    'yorkshire pudding', 'pastry sheet', 'puff pastry', 'filo',
  ],
  drinks: [
    'water', 'sparkling water', 'still water', 'tonic', 'soda', 'cola', 'coke', 'pepsi', 'lemonade',
    'ginger beer', 'squash', 'cordial', 'juice', 'orange juice', 'apple juice', 'cranberry juice',
    'smoothie', 'tea', 'teabags', 'tea bags', 'green tea', 'earl grey', 'coffee', 'coffee beans',
    'ground coffee', 'instant coffee', 'espresso', 'hot chocolate', 'cocoa', 'beer', 'lager', 'ale',
    'ipa', 'cider', 'wine', 'red wine', 'white wine', 'prosecco', 'champagne', 'gin', 'vodka',
    'whisky', 'rum', 'kombucha', 'energy drink',
  ],
  snacks: [
    'crisps', 'chips', 'tortilla chips', 'doritos', 'pringles', 'popcorn', 'pretzel', 'pretzels',
    'nuts', 'almonds', 'cashews', 'peanuts', 'walnuts', 'pistachios', 'raisins', 'dried fruit',
    'chocolate', 'chocolate bar', 'sweets', 'candy', 'gummies', 'haribo', 'biscuit', 'biscuits',
    'cookie', 'cookies', 'digestive', 'shortbread', 'cracker', 'crackers', 'oatcake', 'rice cake',
    'cereal bar', 'protein bar', 'granola bar', 'snack', 'snacks',
  ],
  household: [
    'toilet roll', 'toilet paper', 'loo roll', 'kitchen roll', 'paper towel', 'tissues', 'tissue',
    'bin bag', 'bin bags', 'bin liner', 'trash bag', 'foil', 'tin foil', 'cling film', 'baking paper',
    'parchment', 'sandwich bag', 'zip bag', 'freezer bag', 'washing up liquid', 'dish soap',
    'dishwasher tablet', 'dishwasher', 'rinse aid', 'laundry detergent', 'washing powder', 'washing pods',
    'fabric softener', 'stain remover', 'bleach', 'surface spray', 'cleaner', 'disinfectant', 'sponge',
    'scourer', 'cloth', 'microfibre', 'rubber gloves', 'mop', 'battery', 'batteries', 'light bulb',
    'lightbulb', 'candle', 'matches', 'air freshener', 'cat food', 'dog food', 'cat litter', 'pet food',
  ],
  health: [
    'toothpaste', 'toothbrush', 'mouthwash', 'floss', 'shampoo', 'conditioner', 'shower gel',
    'body wash', 'soap', 'hand wash', 'hand soap', 'deodorant', 'antiperspirant', 'razor', 'blades',
    'shaving foam', 'moisturiser', 'lotion', 'sun cream', 'sunscreen', 'spf', 'lip balm', 'cotton wool',
    'cotton bud', 'makeup', 'cleanser', 'plaster', 'plasters', 'band aid', 'paracetamol', 'ibuprofen',
    'aspirin', 'antihistamine', 'vitamin', 'vitamins', 'medicine', 'cough syrup', 'lozenge',
    'sanitary', 'tampon', 'pads', 'nappy', 'nappies', 'diaper', 'baby wipes', 'wipes',
  ],
};

export function normaliseNameKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sortAisles(aisles: readonly AisleDef[]): AisleDef[] {
  return [...aisles].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function ensureValidAisles(raw: unknown): AisleDef[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_AISLES.map((a) => ({ ...a }));
  }
  const seen = new Set<string>();
  const out: AisleDef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id.trim() : '';
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 48) : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      order: typeof r.order === 'number' && Number.isFinite(r.order) ? r.order : out.length,
      builtIn: Boolean(r.builtIn),
    });
  }
  if (!seen.has('other')) {
    out.push({ id: 'other', name: 'Other', order: out.length, builtIn: true });
  }
  return sortAisles(out).map((a, idx) => ({ ...a, order: idx }));
}

/**
 * Infers the best aisle for a grocery item using:
 * 1. Exact workspace learned memory match
 * 2. Exact workspace staple match
 * 3. Built-in offline grocery keyword dictionary (longest phrase match wins)
 * 4. Fallback to 'other'
 */
export function inferAisleId(
  itemName: string,
  aisles: readonly AisleDef[],
  memory: Record<string, LearnedItem> = {},
  staples: readonly StapleItem[] = []
): string {
  const validIds = new Set(aisles.map((a) => a.id));
  const fallback = validIds.has('other') ? 'other' : aisles[0]?.id || 'other';
  const key = normaliseNameKey(itemName);
  if (!key) return fallback;

  const mem = memory[key];
  if (mem && validIds.has(mem.aisleId)) {
    return mem.aisleId;
  }

  const stapleMatch = staples.find((s) => normaliseNameKey(s.name) === key);
  if (stapleMatch && validIds.has(stapleMatch.aisleId)) {
    return stapleMatch.aisleId;
  }

  let bestAisle = '';
  let bestLen = 0;
  const padded = ` ${key} `;

  for (const [aisleId, keywords] of Object.entries(BUILTIN_AISLE_KEYWORDS)) {
    if (!validIds.has(aisleId)) continue;
    for (const kw of keywords) {
      if (kw.length <= bestLen) continue;
      if (key === kw || padded.includes(` ${kw} `) || padded.includes(` ${kw}s `)) {
        bestAisle = aisleId;
        bestLen = kw.length;
      }
    }
  }

  return bestAisle || fallback;
}
