"use strict";
(() => {
  // plugins/shopping/src/aisles.ts
  var DEFAULT_AISLES = [
    { id: "produce", name: "Fruit & Veg", order: 0, builtIn: true },
    { id: "bakery", name: "Bakery", order: 1, builtIn: true },
    { id: "dairy", name: "Dairy & Eggs", order: 2, builtIn: true },
    { id: "meat", name: "Meat & Fish", order: 3, builtIn: true },
    { id: "chilled", name: "Chilled & Deli", order: 4, builtIn: true },
    { id: "pantry", name: "Cupboard & Tins", order: 5, builtIn: true },
    { id: "frozen", name: "Frozen", order: 6, builtIn: true },
    { id: "drinks", name: "Drinks", order: 7, builtIn: true },
    { id: "snacks", name: "Snacks & Treats", order: 8, builtIn: true },
    { id: "household", name: "Household", order: 9, builtIn: true },
    { id: "health", name: "Health & Personal", order: 10, builtIn: true },
    { id: "other", name: "Other", order: 11, builtIn: true }
  ];
  var BUILTIN_AISLE_KEYWORDS = {
    produce: [
      "apple",
      "apples",
      "banana",
      "bananas",
      "orange",
      "oranges",
      "lemon",
      "lemons",
      "lime",
      "limes",
      "grape",
      "grapes",
      "strawberry",
      "strawberries",
      "blueberry",
      "blueberries",
      "raspberry",
      "raspberries",
      "blackberry",
      "blackberries",
      "pear",
      "pears",
      "peach",
      "peaches",
      "plum",
      "plums",
      "mango",
      "mangoes",
      "pineapple",
      "watermelon",
      "melon",
      "kiwi",
      "avocado",
      "avocados",
      "cherry",
      "cherries",
      "clementine",
      "satsuma",
      "grapefruit",
      "pomegranate",
      "tomato",
      "tomatoes",
      "cherry tomato",
      "potato",
      "potatoes",
      "sweet potato",
      "onion",
      "onions",
      "red onion",
      "spring onion",
      "shallot",
      "garlic",
      "ginger",
      "carrot",
      "carrots",
      "broccoli",
      "cauliflower",
      "cabbage",
      "lettuce",
      "spinach",
      "kale",
      "rocket",
      "arugula",
      "salad",
      "cucumber",
      "pepper",
      "peppers",
      "bell pepper",
      "chilli",
      "chillies",
      "chili",
      "jalapeno",
      "mushroom",
      "mushrooms",
      "courgette",
      "courgettes",
      "zucchini",
      "aubergine",
      "eggplant",
      "celery",
      "leek",
      "leeks",
      "parsnip",
      "beetroot",
      "radish",
      "sweetcorn",
      "corn on the cob",
      "green beans",
      "runner beans",
      "peas",
      "mangetout",
      "sugar snap",
      "asparagus",
      "sprouts",
      "squash",
      "butternut",
      "pumpkin",
      "basil",
      "coriander",
      "cilantro",
      "parsley",
      "mint",
      "rosemary",
      "thyme",
      "chives",
      "dill",
      "fresh herb",
      "herbs",
      "fruit",
      "veg",
      "vegetables"
    ],
    bakery: [
      "bread",
      "loaf",
      "sourdough",
      "baguette",
      "ciabatta",
      "bagel",
      "bagels",
      "roll",
      "rolls",
      "bap",
      "baps",
      "bun",
      "buns",
      "brioche",
      "wrap",
      "wraps",
      "tortilla",
      "tortillas",
      "pitta",
      "pita",
      "naan",
      "flatbread",
      "crumpet",
      "crumpets",
      "muffin",
      "muffins",
      "croissant",
      "croissants",
      "pain au chocolat",
      "pastry",
      "pastries",
      "scone",
      "scones",
      "cake",
      "brownie",
      "doughnut",
      "donut",
      "flapjack",
      "focaccia",
      "pancake",
      "waffle",
      "hot cross"
    ],
    dairy: [
      "milk",
      "semi-skimmed",
      "skimmed",
      "whole milk",
      "oat milk",
      "almond milk",
      "soy milk",
      "soya milk",
      "butter",
      "margarine",
      "spread",
      "lurpak",
      "flora",
      "cheese",
      "cheddar",
      "mozzarella",
      "parmesan",
      "brie",
      "feta",
      "halloumi",
      "halloumi",
      "gouda",
      "camembert",
      "ricotta",
      "mascarpone",
      "cream cheese",
      "philadelphia",
      "cottage cheese",
      "paneer",
      "yoghurt",
      "yogurt",
      "greek yoghurt",
      "kefir",
      "cream",
      "double cream",
      "single cream",
      "whipping cream",
      "sour cream",
      "creme fraiche",
      "egg",
      "eggs",
      "free range eggs",
      "custard"
    ],
    meat: [
      "chicken",
      "chicken breast",
      "chicken thigh",
      "wings",
      "drumsticks",
      "turkey",
      "duck",
      "beef",
      "mince",
      "ground beef",
      "steak",
      "sirloin",
      "ribeye",
      "brisket",
      "roast beef",
      "pork",
      "pork chop",
      "bacon",
      "gammon",
      "sausage",
      "sausages",
      "chorizo",
      "lamb",
      "lamb chop",
      "venison",
      "meatball",
      "meatballs",
      "burger",
      "burgers",
      "salmon",
      "cod",
      "haddock",
      "tuna steak",
      "mackerel",
      "trout",
      "sea bass",
      "prawn",
      "prawns",
      "shrimp",
      "scallop",
      "mussel",
      "squid",
      "fish",
      "fish fillet",
      "smoked salmon",
      "kipper",
      "sardine"
    ],
    chilled: [
      "ham",
      "salami",
      "prosciutto",
      "pepperoni",
      "pastrami",
      "cooked chicken",
      "deli",
      "hummus",
      "houmous",
      "guacamole",
      "salsa",
      "tzatziki",
      "pesto",
      "fresh pasta",
      "gnocchi",
      "ravioli",
      "tortellini",
      "tofu",
      "tempeh",
      "quorn",
      "falafel",
      "quiche",
      "scotch egg",
      "pork pie",
      "coleslaw",
      "potato salad",
      "ready meal",
      "soup",
      "fresh soup",
      "pizza",
      "garlic bread",
      "olives",
      "antipasti",
      "sushi",
      "sandwich",
      "wrap filler"
    ],
    pantry: [
      "pasta",
      "spaghetti",
      "penne",
      "fusilli",
      "macaroni",
      "lasagne",
      "noodle",
      "noodles",
      "ramen",
      "rice",
      "basmati",
      "jasmine rice",
      "risotto",
      "couscous",
      "quinoa",
      "bulgur",
      "lentil",
      "lentils",
      "chickpea",
      "chickpeas",
      "kidney beans",
      "black beans",
      "cannellini",
      "baked beans",
      "beans",
      "chopped tomatoes",
      "tinned tomatoes",
      "passata",
      "tomato puree",
      "tomato paste",
      "tinned tuna",
      "coconut milk",
      "sweetcorn tin",
      "stock",
      "stock cube",
      "gravy",
      "flour",
      "plain flour",
      "self-raising",
      "bread flour",
      "cornflour",
      "baking powder",
      "bicarbonate",
      "yeast",
      "sugar",
      "caster sugar",
      "icing sugar",
      "brown sugar",
      "honey",
      "maple syrup",
      "golden syrup",
      "jam",
      "marmalade",
      "peanut butter",
      "almond butter",
      "nutella",
      "marmite",
      "olive oil",
      "vegetable oil",
      "sunflower oil",
      "rapeseed oil",
      "sesame oil",
      "vinegar",
      "balsamic",
      "soy sauce",
      "fish sauce",
      "oyster sauce",
      "worcestershire",
      "ketchup",
      "mayonnaise",
      "mayo",
      "mustard",
      "bbq sauce",
      "hot sauce",
      "sriracha",
      "curry paste",
      "chutney",
      "relish",
      "pickles",
      "salt",
      "peppercorn",
      "paprika",
      "cumin",
      "turmeric",
      "garam masala",
      "cinnamon",
      "oregano",
      "thyme dried",
      "chilli flakes",
      "spice",
      "seasoning",
      "cereal",
      "oats",
      "porridge",
      "granola",
      "muesli",
      "weetabix",
      "cornflakes",
      "tinned",
      "tin",
      "jar",
      "sauce",
      "condiment"
    ],
    frozen: [
      "frozen",
      "ice cream",
      "sorbet",
      "lolly",
      "lollies",
      "frozen peas",
      "frozen berries",
      "frozen chips",
      "french fries",
      "wedges",
      "hash brown",
      "hash browns",
      "fish finger",
      "fish fingers",
      "chicken nugget",
      "nuggets",
      "frozen pizza",
      "frozen veg",
      "edamame",
      "ice cube",
      "ice cubes",
      "yorkshire pudding",
      "pastry sheet",
      "puff pastry",
      "filo"
    ],
    drinks: [
      "water",
      "sparkling water",
      "still water",
      "tonic",
      "soda",
      "cola",
      "coke",
      "pepsi",
      "lemonade",
      "ginger beer",
      "squash",
      "cordial",
      "juice",
      "orange juice",
      "apple juice",
      "cranberry juice",
      "smoothie",
      "tea",
      "teabags",
      "tea bags",
      "green tea",
      "earl grey",
      "coffee",
      "coffee beans",
      "ground coffee",
      "instant coffee",
      "espresso",
      "hot chocolate",
      "cocoa",
      "beer",
      "lager",
      "ale",
      "ipa",
      "cider",
      "wine",
      "red wine",
      "white wine",
      "prosecco",
      "champagne",
      "gin",
      "vodka",
      "whisky",
      "rum",
      "kombucha",
      "energy drink"
    ],
    snacks: [
      "crisps",
      "chips",
      "tortilla chips",
      "doritos",
      "pringles",
      "popcorn",
      "pretzel",
      "pretzels",
      "nuts",
      "almonds",
      "cashews",
      "peanuts",
      "walnuts",
      "pistachios",
      "raisins",
      "dried fruit",
      "chocolate",
      "chocolate bar",
      "sweets",
      "candy",
      "gummies",
      "haribo",
      "biscuit",
      "biscuits",
      "cookie",
      "cookies",
      "digestive",
      "shortbread",
      "cracker",
      "crackers",
      "oatcake",
      "rice cake",
      "cereal bar",
      "protein bar",
      "granola bar",
      "snack",
      "snacks"
    ],
    household: [
      "toilet roll",
      "toilet paper",
      "loo roll",
      "kitchen roll",
      "paper towel",
      "tissues",
      "tissue",
      "bin bag",
      "bin bags",
      "bin liner",
      "trash bag",
      "foil",
      "tin foil",
      "cling film",
      "baking paper",
      "parchment",
      "sandwich bag",
      "zip bag",
      "freezer bag",
      "washing up liquid",
      "dish soap",
      "dishwasher tablet",
      "dishwasher",
      "rinse aid",
      "laundry detergent",
      "washing powder",
      "washing pods",
      "fabric softener",
      "stain remover",
      "bleach",
      "surface spray",
      "cleaner",
      "disinfectant",
      "sponge",
      "scourer",
      "cloth",
      "microfibre",
      "rubber gloves",
      "mop",
      "battery",
      "batteries",
      "light bulb",
      "lightbulb",
      "candle",
      "matches",
      "air freshener",
      "cat food",
      "dog food",
      "cat litter",
      "pet food"
    ],
    health: [
      "toothpaste",
      "toothbrush",
      "mouthwash",
      "floss",
      "shampoo",
      "conditioner",
      "shower gel",
      "body wash",
      "soap",
      "hand wash",
      "hand soap",
      "deodorant",
      "antiperspirant",
      "razor",
      "blades",
      "shaving foam",
      "moisturiser",
      "lotion",
      "sun cream",
      "sunscreen",
      "spf",
      "lip balm",
      "cotton wool",
      "cotton bud",
      "makeup",
      "cleanser",
      "plaster",
      "plasters",
      "band aid",
      "paracetamol",
      "ibuprofen",
      "aspirin",
      "antihistamine",
      "vitamin",
      "vitamins",
      "medicine",
      "cough syrup",
      "lozenge",
      "sanitary",
      "tampon",
      "pads",
      "nappy",
      "nappies",
      "diaper",
      "baby wipes",
      "wipes"
    ]
  };
  function normaliseNameKey(raw) {
    return String(raw || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
  }
  function sortAisles(aisles) {
    return [...aisles].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }
  function ensureValidAisles(raw) {
    if (!Array.isArray(raw) || raw.length === 0) {
      return DEFAULT_AISLES.map((a) => ({ ...a }));
    }
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const r = item;
      const id = typeof r.id === "string" ? r.id.trim() : "";
      const name = typeof r.name === "string" ? r.name.trim().slice(0, 48) : "";
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        name,
        order: typeof r.order === "number" && Number.isFinite(r.order) ? r.order : out.length,
        builtIn: Boolean(r.builtIn)
      });
    }
    if (!seen.has("other")) {
      out.push({ id: "other", name: "Other", order: out.length, builtIn: true });
    }
    return sortAisles(out).map((a, idx) => ({ ...a, order: idx }));
  }
  function inferAisleId(itemName, aisles, memory = {}, staples = []) {
    const validIds = new Set(aisles.map((a) => a.id));
    const fallback = validIds.has("other") ? "other" : aisles[0]?.id || "other";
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
    let bestAisle = "";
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

  // plugins/shopping/src/icons.ts
  function svg(paths, size = 15, extraClass = "") {
    const cls = extraClass ? `sl-ico ${extraClass}` : "sl-ico";
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }
  var icoCart = (size = 16) => svg('<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.5L22 7H6"/>', size);
  var icoPlus = (size = 15) => svg('<path d="M12 5v14"/><path d="M5 12h14"/>', size);
  var icoCheck = (size = 14) => svg('<path d="M20 6 9 17l-5-5"/>', size);
  var icoStar = (filled = false, size = 14) => filled ? `<svg class="sl-ico sl-star-active" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>` : svg('<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>', size);
  var icoEdit = (size = 14) => svg('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>', size);
  var icoTrash = (size = 14) => svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>', size);
  var icoStore = (size = 14) => svg('<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>', size);
  var icoHistory = (size = 14) => svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>', size);
  var icoSliders = (size = 14) => svg('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>', size);
  var icoList = (size = 14) => svg('<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>', size);
  var icoAlert = (size = 14) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>', size);
  var icoChevronDown = (size = 14) => svg('<path d="m6 9 6 6 6-6"/>', size);
  var icoChevronRight = (size = 14) => svg('<path d="m9 6 6 6-6 6"/>', size);
  var icoArrowUp = (size = 14) => svg('<path d="m18 15-6-6-6 6"/>', size);
  var icoArrowDown = (size = 14) => svg('<path d="m6 9 6 6 6-6"/>', size);
  var icoExternal = (size = 14) => svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', size);
  var icoPackage = (size = 14) => svg('<path d="m16.5 9.4-9-5.2"/><path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/>', size);

  // plugins/shopping/src/parser.ts
  var UNIT_PATTERN = "(?:kg|g|gr|grams?|mg|l|lt|ltr|litres?|liters?|ml|cl|oz|lb|lbs|pt|pints?|gal|packs?|pkts?|packets?|bags?|boxes?|box|tins?|cans?|jars?|bottles?|btls?|cartons?|tubs?|trays?|bunches?|loaves?|loaf|slices?|rolls?|pcs?|pieces?|punnet|punnets|pots?|sachets?|bars?|dozen|doz)";
  var LEADING_QTY_RE = new RegExp(
    `^(?:x\\s*(\\d+(?:\\.\\d+)?)\\s+|(\\d+(?:\\.\\d+)?)\\s*x\\s+|(\\d+(?:\\.\\d+)?|\\d+\\/\\d+)\\s*(${UNIT_PATTERN})\\b\\s*(?:of\\s+)?|(\\d+(?:\\.\\d+)?)\\s+)(.+)$`,
    "i"
  );
  var TRAILING_QTY_RE = new RegExp(
    `^(.+?)\\s+(?:x\\s*(\\d+(?:\\.\\d+)?)|(\\d+(?:\\.\\d+)?)\\s*x|(\\d+(?:\\.\\d+)?|\\d+\\/\\d+)\\s*(${UNIT_PATTERN}))$`,
    "i"
  );
  var UNIT_NORMALISE = {
    kg: "kg",
    g: "g",
    gr: "g",
    gram: "g",
    grams: "g",
    mg: "mg",
    l: "L",
    lt: "L",
    ltr: "L",
    litre: "L",
    litres: "L",
    liter: "L",
    liters: "L",
    ml: "ml",
    cl: "cl",
    oz: "oz",
    lb: "lb",
    lbs: "lb",
    pt: "pt",
    pint: "pt",
    pints: "pt",
    gal: "gal",
    pkt: "pkt",
    pkts: "pkt",
    btl: "bottle",
    btls: "bottle",
    pc: "pcs",
    pcs: "pcs",
    doz: "dozen"
  };
  function escapeHtml(text) {
    return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function parseNumberFraction(raw) {
    const s = raw.trim();
    if (/^\d+\/\d+$/.test(s)) {
      const [a, b] = s.split("/").map(Number);
      if (b > 0) return a / b;
      return null;
    }
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function formatQtyNum(n) {
    const rounded = Math.round(n * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  }
  function normaliseUnit(raw) {
    const low = raw.trim().toLowerCase();
    return UNIT_NORMALISE[low] || low;
  }
  function formatQtyToken(numRaw, unitRaw) {
    const cleanNum = numRaw.trim();
    if (!unitRaw) return cleanNum;
    const unit = normaliseUnit(unitRaw);
    const compact = unit === "kg" || unit === "g" || unit === "mg" || unit === "L" || unit === "ml" || unit === "cl" || unit === "oz" || unit === "lb";
    return compact ? `${cleanNum}${unit}` : `${cleanNum} ${unit}`;
  }
  function parseQuickAddInput(rawInput, currencySymbol = "£") {
    let working = String(rawInput || "").trim();
    if (!working) {
      return { name: "", qty: "", shop: "", price: null, note: "" };
    }
    let note = "";
    let shop = "";
    let price = null;
    let qty = "";
    const slashIdx = working.indexOf("//");
    if (slashIdx > 0) {
      note = working.slice(slashIdx + 2).trim().slice(0, 140);
      working = working.slice(0, slashIdx).trim();
    }
    const parenMatch = /\(([^()]{1,120})\)/.exec(working);
    if (parenMatch) {
      const extracted = parenMatch[1].trim();
      note = note ? `${extracted}; ${note}` : extracted;
      working = `${working.slice(0, parenMatch.index)} ${working.slice(parenMatch.index + parenMatch[0].length)}`.trim();
    }
    const quotedShopRe = /(?:^|\s)@"([^"]{1,36})"(?=\s|$)/;
    const qShopMatch = quotedShopRe.exec(working);
    if (qShopMatch) {
      shop = qShopMatch[1].trim();
      working = `${working.slice(0, qShopMatch.index)} ${working.slice(qShopMatch.index + qShopMatch[0].length)}`.trim();
    } else {
      const bareShopRe = /(?:^|\s)@([A-Za-z0-9][A-Za-z0-9&'.-]{0,31})(?=\s|$)/;
      const bShopMatch = bareShopRe.exec(working);
      if (bShopMatch) {
        shop = bShopMatch[1].trim();
        working = `${working.slice(0, bShopMatch.index)} ${working.slice(bShopMatch.index + bShopMatch[0].length)}`.trim();
      }
    }
    const symbols = Array.from(new Set(["£", "$", "€", "¥", "₹", "A$", "C$", "NZ$", currencySymbol.trim()].filter(Boolean))).sort((a, b) => b.length - a.length).map(escapeRegExp).join("|");
    const prefixPriceRe = new RegExp(`(?:^|\\s)(?:${symbols})\\s*(\\d+(?:\\.\\d{1,2})?)(?=\\s|$)`, "i");
    const suffixPriceRe = new RegExp(`(?:^|\\s)(\\d+(?:\\.\\d{1,2})?)\\s*(?:${symbols})(?=\\s|$)`, "i");
    const prePrice = prefixPriceRe.exec(working);
    if (prePrice) {
      const n = Number(prePrice[1]);
      if (Number.isFinite(n) && n >= 0 && n <= 99999) {
        price = Math.round(n * 100) / 100;
        working = `${working.slice(0, prePrice.index)} ${working.slice(prePrice.index + prePrice[0].length)}`.trim();
      }
    } else {
      const sufPrice = suffixPriceRe.exec(working);
      if (sufPrice) {
        const n = Number(sufPrice[1]);
        if (Number.isFinite(n) && n >= 0 && n <= 99999) {
          price = Math.round(n * 100) / 100;
          working = `${working.slice(0, sufPrice.index)} ${working.slice(sufPrice.index + sufPrice[0].length)}`.trim();
        }
      }
    }
    working = working.replace(/\s+/g, " ").trim();
    const lead = LEADING_QTY_RE.exec(working);
    if (lead) {
      const countA = lead[1] || lead[2] || lead[5];
      const unitNum = lead[3];
      const unit = lead[4];
      const rest = (lead[6] || "").trim();
      if (rest) {
        qty = unitNum && unit ? formatQtyToken(unitNum, unit) : formatQtyToken(countA);
        working = rest;
      }
    } else {
      const trail = TRAILING_QTY_RE.exec(working);
      if (trail) {
        const rest = (trail[1] || "").trim();
        const countB = trail[2] || trail[3];
        const unitNum = trail[4];
        const unit = trail[5];
        if (rest) {
          qty = unitNum && unit ? formatQtyToken(unitNum, unit) : formatQtyToken(countB);
          working = rest;
        }
      }
    }
    const name = working.replace(/\s+/g, " ").trim().slice(0, 120);
    return {
      name,
      qty: qty.slice(0, 24),
      shop: shop.slice(0, 36),
      price,
      note: note.slice(0, 140)
    };
  }
  function splitQty(raw) {
    const s = String(raw || "").trim();
    if (!s) return { value: 1, unit: "" };
    const m = /^(\d+(?:\.\d+)?|\d+\/\d+)\s*([a-zA-Z]*)$/.exec(s);
    if (!m) return null;
    const val = parseNumberFraction(m[1]);
    if (val === null) return null;
    return { value: val, unit: m[2] ? normaliseUnit(m[2]) : "" };
  }
  function mergeQuantities(existingQty, addedQty) {
    const a = splitQty(existingQty);
    const b = splitQty(addedQty);
    if (!a || !b) {
      const left2 = existingQty.trim() || "1";
      const right2 = addedQty.trim() || "1";
      return `${left2} + ${right2}`.slice(0, 24);
    }
    if (a.unit === b.unit) {
      const sum = a.value + b.value;
      if (!a.unit) return formatQtyNum(sum);
      if (a.unit === "g" && sum >= 1e3) return `${formatQtyNum(sum / 1e3)}kg`;
      if (a.unit === "ml" && sum >= 1e3) return `${formatQtyNum(sum / 1e3)}L`;
      return formatQtyToken(formatQtyNum(sum), a.unit);
    }
    if (a.unit === "g" && b.unit === "kg" || a.unit === "kg" && b.unit === "g") {
      const grams = (a.unit === "kg" ? a.value * 1e3 : a.value) + (b.unit === "kg" ? b.value * 1e3 : b.value);
      return grams >= 1e3 ? `${formatQtyNum(grams / 1e3)}kg` : `${formatQtyNum(grams)}g`;
    }
    if (a.unit === "ml" && b.unit === "L" || a.unit === "L" && b.unit === "ml") {
      const ml = (a.unit === "L" ? a.value * 1e3 : a.value) + (b.unit === "L" ? b.value * 1e3 : b.value);
      return ml >= 1e3 ? `${formatQtyNum(ml / 1e3)}L` : `${formatQtyNum(ml)}ml`;
    }
    const left = existingQty.trim() || "1";
    const right = addedQty.trim() || "1";
    return `${left} + ${right}`.slice(0, 24);
  }
  function resolveCurrencySymbol(wsConfig) {
    const custom = typeof wsConfig.currency_custom === "string" ? wsConfig.currency_custom.trim().slice(0, 6) : "";
    if (custom) return custom;
    const preset = typeof wsConfig.currency === "string" ? wsConfig.currency : "£";
    return preset || "£";
  }
  function formatMoney(amount, currencySymbol = "£") {
    const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
    const noDecimals = currencySymbol.trim() === "¥";
    const formatted = noDecimals ? Math.round(safe).toLocaleString() : safe.toFixed(2);
    return `${currencySymbol}${formatted}`;
  }
  function computeBudgetStats(items, budget) {
    let checkedCount = 0;
    let remainingCount = 0;
    let unavailableCount = 0;
    let checkedTotal = 0;
    let remainingTotal = 0;
    let pricedCount = 0;
    for (const item of items) {
      if (item.checked) {
        checkedCount += 1;
        if (item.price !== null) {
          checkedTotal += item.price;
          pricedCount += 1;
        }
      } else if (item.unavailable) {
        unavailableCount += 1;
        if (item.price !== null) {
          remainingTotal += item.price;
          pricedCount += 1;
        }
      } else {
        remainingCount += 1;
        if (item.price !== null) {
          remainingTotal += item.price;
          pricedCount += 1;
        }
      }
    }
    checkedTotal = Math.round(checkedTotal * 100) / 100;
    remainingTotal = Math.round(remainingTotal * 100) / 100;
    const estimatedTotal = Math.round((checkedTotal + remainingTotal) * 100) / 100;
    const validBudget = budget !== null && Number.isFinite(budget) && budget > 0 ? budget : null;
    const overBudget = validBudget !== null && estimatedTotal > validBudget;
    let checkedPct = 0;
    let pendingPct = 0;
    if (validBudget !== null) {
      checkedPct = Math.min(100, Math.round(checkedTotal / validBudget * 100));
      pendingPct = Math.min(100 - checkedPct, Math.round(remainingTotal / validBudget * 100));
    }
    return {
      checkedCount,
      remainingCount,
      unavailableCount,
      totalCount: items.length,
      checkedTotal,
      remainingTotal,
      estimatedTotal,
      pricedCount,
      budget: validBudget,
      overBudget,
      checkedPct,
      pendingPct
    };
  }
  function buildSearchText(items) {
    const parts = [];
    for (const item of items) {
      parts.push(item.name);
      if (item.shop) parts.push(item.shop);
      if (item.note) parts.push(item.note);
    }
    return parts.join(" ").slice(0, 4e4);
  }
  function buildSummary(items, budget, currencySymbol = "£") {
    const stats = computeBudgetStats(items, budget);
    const left = stats.remainingCount + stats.unavailableCount;
    if (stats.totalCount === 0) {
      return "Empty shopping list";
    }
    const bits = [];
    if (left === 0) {
      bits.push(`All ${stats.checkedCount} item${stats.checkedCount === 1 ? "" : "s"} in trolley`);
    } else {
      bits.push(`${left} to buy`);
      if (stats.checkedCount > 0) bits.push(`${stats.checkedCount} in trolley`);
    }
    if (stats.pricedCount > 0) {
      bits.push(formatMoney(stats.estimatedTotal, currencySymbol));
    }
    return bits.join(" · ").slice(0, 240);
  }

  // plugins/shopping/src/store.ts
  var PLUGIN_LIST_KIND = "plugin:org.taro.shopping:list";
  var ITEM_KEY_PREFIX = "i_";
  var MAX_LIST_ITEMS = 220;
  var MAX_TRIP_HISTORY = 40;
  var MAX_MEMORY_ENTRIES = 350;
  var KEY_AISLES = "lib_aisles";
  var KEY_SHOPS = "lib_shops";
  var KEY_STAPLES = "lib_staples";
  var KEY_BUNDLES = "lib_bundles";
  var KEY_MEMORY = "lib_memory";
  function createMountedItemAdapter(taro2) {
    return {
      getData: () => taro2.item.getData(),
      setData: (patch) => taro2.item.setData(patch),
      setMeta: async ({ searchText, summary }) => {
        await Promise.all([
          taro2.item.setSearchText(searchText),
          taro2.item.setSummary(summary)
        ]);
      }
    };
  }
  function createWorkspaceItemAdapter(taro2, itemId) {
    return {
      getData: () => taro2.workspace.pluginItems.getData(itemId),
      setData: (patch) => taro2.workspace.pluginItems.setData(itemId, patch),
      setMeta: async ({ searchText, summary }) => {
        await taro2.workspace.pluginItems.setMeta(itemId, { searchText, summary });
      }
    };
  }
  function makeId(prefix = "id") {
    const rand = Math.random().toString(36).slice(2, 8);
    const ts = Date.now().toString(36).slice(-5);
    return `${prefix}_${ts}${rand}`;
  }
  function cleanPrice(raw) {
    if (raw === null || raw === void 0 || raw === "") return null;
    const n = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 99999) return null;
    return Math.round(n * 100) / 100;
  }
  function itemStorageKey(id) {
    return `${ITEM_KEY_PREFIX}${id}`;
  }
  function parseListState(rawData, aisles) {
    const data = rawData && typeof rawData === "object" ? rawData : {};
    const validAisleIds = new Set(aisles.map((a) => a.id));
    const fallbackAisle = validAisleIds.has("other") ? "other" : aisles[0]?.id || "other";
    const items = [];
    for (const [k, v] of Object.entries(data)) {
      if (!k.startsWith(ITEM_KEY_PREFIX) || !v || typeof v !== "object" || Array.isArray(v)) continue;
      const r = v;
      const id = typeof r.id === "string" && r.id.trim() ? r.id.trim() : k.slice(ITEM_KEY_PREFIX.length);
      const name = typeof r.name === "string" ? r.name.trim().slice(0, 120) : "";
      if (!name) continue;
      const rawAisle = typeof r.aisleId === "string" ? r.aisleId.trim() : "";
      items.push({
        id,
        name,
        qty: typeof r.qty === "string" ? r.qty.trim().slice(0, 24) : "",
        aisleId: validAisleIds.has(rawAisle) ? rawAisle : fallbackAisle,
        shop: typeof r.shop === "string" ? r.shop.trim().slice(0, 36) : "",
        price: cleanPrice(r.price),
        note: typeof r.note === "string" ? r.note.trim().slice(0, 140) : "",
        checked: Boolean(r.checked),
        unavailable: Boolean(r.unavailable) && !Boolean(r.checked),
        createdAt: typeof r.createdAt === "string" ? r.createdAt : "",
        updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : ""
      });
    }
    items.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name));
    const rawTrips = Array.isArray(data.trips) ? data.trips : [];
    const trips = [];
    for (const t of rawTrips) {
      if (!t || typeof t !== "object") continue;
      const tr = t;
      const id = typeof tr.id === "string" && tr.id ? tr.id : makeId("trip");
      const finishedAt = typeof tr.finishedAt === "string" ? tr.finishedAt : (/* @__PURE__ */ new Date()).toISOString();
      const tripItems = [];
      if (Array.isArray(tr.items)) {
        for (const ti of tr.items) {
          if (!ti || typeof ti !== "object") continue;
          const r = ti;
          const name = typeof r.name === "string" ? r.name.trim().slice(0, 120) : "";
          if (!name) continue;
          tripItems.push({
            name,
            qty: typeof r.qty === "string" ? r.qty.trim().slice(0, 24) : "",
            aisleId: typeof r.aisleId === "string" && validAisleIds.has(r.aisleId) ? r.aisleId : fallbackAisle,
            shop: typeof r.shop === "string" ? r.shop.trim().slice(0, 36) : "",
            price: cleanPrice(r.price),
            note: typeof r.note === "string" ? r.note.trim().slice(0, 140) : ""
          });
        }
      }
      trips.push({
        id,
        finishedAt,
        shop: typeof tr.shop === "string" ? tr.shop.trim().slice(0, 36) : "",
        itemCount: typeof tr.itemCount === "number" && Number.isFinite(tr.itemCount) ? tr.itemCount : tripItems.length,
        totalSpent: cleanPrice(tr.totalSpent),
        items: tripItems
      });
    }
    const rawMeta = data.meta && typeof data.meta === "object" ? data.meta : {};
    const meta = {
      budget: cleanPrice(rawMeta.budget),
      defaultShop: typeof rawMeta.defaultShop === "string" ? rawMeta.defaultShop.trim().slice(0, 36) : ""
    };
    return { items, trips, meta };
  }
  function cleanShops(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const s of raw) {
      if (typeof s !== "string") continue;
      const trimmed = s.trim().slice(0, 36);
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
    }
    return out;
  }
  function cleanStaples(raw, aisles) {
    if (!Array.isArray(raw)) return [];
    const validAisles = new Set(aisles.map((a) => a.id));
    const fallback = validAisles.has("other") ? "other" : aisles[0]?.id || "other";
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const s of raw) {
      if (!s || typeof s !== "object") continue;
      const r = s;
      const name = typeof r.name === "string" ? r.name.trim().slice(0, 120) : "";
      if (!name) continue;
      const key = normaliseNameKey(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const aisleId = typeof r.aisleId === "string" && validAisles.has(r.aisleId) ? r.aisleId : fallback;
      out.push({
        id: typeof r.id === "string" && r.id ? r.id : makeId("st"),
        name,
        qty: typeof r.qty === "string" ? r.qty.trim().slice(0, 24) : "",
        aisleId,
        shop: typeof r.shop === "string" ? r.shop.trim().slice(0, 36) : "",
        price: cleanPrice(r.price),
        note: typeof r.note === "string" ? r.note.trim().slice(0, 140) : ""
      });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }
  function cleanBundles(raw, aisles) {
    if (!Array.isArray(raw)) return [];
    const validAisles = new Set(aisles.map((a) => a.id));
    const fallback = validAisles.has("other") ? "other" : aisles[0]?.id || "other";
    const out = [];
    for (const b of raw) {
      if (!b || typeof b !== "object") continue;
      const r = b;
      const name = typeof r.name === "string" ? r.name.trim().slice(0, 64) : "";
      if (!name) continue;
      const items = [];
      if (Array.isArray(r.items)) {
        for (const it of r.items) {
          if (!it || typeof it !== "object") continue;
          const ir = it;
          const iName = typeof ir.name === "string" ? ir.name.trim().slice(0, 120) : "";
          if (!iName) continue;
          const aisleId = typeof ir.aisleId === "string" && validAisles.has(ir.aisleId) ? ir.aisleId : fallback;
          items.push({
            name: iName,
            qty: typeof ir.qty === "string" ? ir.qty.trim().slice(0, 24) : "",
            aisleId,
            shop: typeof ir.shop === "string" ? ir.shop.trim().slice(0, 36) : "",
            price: cleanPrice(ir.price),
            note: typeof ir.note === "string" ? ir.note.trim().slice(0, 140) : ""
          });
        }
      }
      out.push({
        id: typeof r.id === "string" && r.id ? r.id : makeId("bnd"),
        name,
        items
      });
    }
    return out;
  }
  function cleanMemory(raw, aisles) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const validAisles = new Set(aisles.map((a) => a.id));
    const fallback = validAisles.has("other") ? "other" : aisles[0]?.id || "other";
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!v || typeof v !== "object") continue;
      const r = v;
      const name = typeof r.name === "string" ? r.name.trim().slice(0, 120) : "";
      const key = normaliseNameKey(name || k);
      if (!key || !name) continue;
      out[key] = {
        name,
        aisleId: typeof r.aisleId === "string" && validAisles.has(r.aisleId) ? r.aisleId : fallback,
        lastPrice: cleanPrice(r.lastPrice),
        lastQty: typeof r.lastQty === "string" ? r.lastQty.trim().slice(0, 24) : "",
        lastShop: typeof r.lastShop === "string" ? r.lastShop.trim().slice(0, 36) : "",
        buyCount: typeof r.buyCount === "number" && Number.isFinite(r.buyCount) ? Math.max(0, Math.floor(r.buyCount)) : 1,
        updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : ""
      };
    }
    return out;
  }
  async function loadWorkspaceLibrary(taro2) {
    const [rawAisles, rawShops, rawStaples, rawBundles, rawMemory] = await Promise.all([
      taro2.storage.workspace.get(KEY_AISLES).catch(() => null),
      taro2.storage.workspace.get(KEY_SHOPS).catch(() => null),
      taro2.storage.workspace.get(KEY_STAPLES).catch(() => null),
      taro2.storage.workspace.get(KEY_BUNDLES).catch(() => null),
      taro2.storage.workspace.get(KEY_MEMORY).catch(() => null)
    ]);
    const aisles = ensureValidAisles(rawAisles);
    return {
      aisles,
      shops: cleanShops(rawShops),
      staples: cleanStaples(rawStaples, aisles),
      bundles: cleanBundles(rawBundles, aisles),
      memory: cleanMemory(rawMemory, aisles)
    };
  }
  async function saveAisles(taro2, aisles) {
    const normalised = sortAisles(aisles).map((a, idx) => ({ ...a, order: idx }));
    await taro2.storage.workspace.set(KEY_AISLES, normalised);
    return normalised;
  }
  async function saveShops(taro2, shops) {
    const cleaned = cleanShops(shops);
    await taro2.storage.workspace.set(KEY_SHOPS, cleaned);
    return cleaned;
  }
  async function saveStaples(taro2, staples, aisles) {
    const cleaned = cleanStaples(staples, aisles);
    await taro2.storage.workspace.set(KEY_STAPLES, cleaned);
    return cleaned;
  }
  async function saveBundles(taro2, bundles, aisles) {
    const cleaned = cleanBundles(bundles, aisles);
    await taro2.storage.workspace.set(KEY_BUNDLES, cleaned);
    return cleaned;
  }
  function matchExistingShop(shopInput, knownShops) {
    const trimmed = shopInput.trim().slice(0, 36);
    if (!trimmed) return "";
    const hit = knownShops.find((s) => s.toLowerCase() === trimmed.toLowerCase());
    return hit || trimmed;
  }
  async function ensureShopKnown(taro2, lib, shopName) {
    const canonical = matchExistingShop(shopName, lib.shops);
    if (!canonical) return "";
    if (!lib.shops.some((s) => s.toLowerCase() === canonical.toLowerCase())) {
      lib.shops = await saveShops(taro2, [...lib.shops, canonical]);
    }
    return canonical;
  }
  async function recordLearnedItems(taro2, lib, entries) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const next = { ...lib.memory };
    let changed = false;
    for (const e of entries) {
      const key = normaliseNameKey(e.name);
      if (!key) continue;
      const prev = next[key];
      next[key] = {
        name: e.name.trim().slice(0, 120),
        aisleId: e.aisleId,
        lastPrice: e.price !== void 0 && e.price !== null ? e.price : prev?.lastPrice ?? null,
        lastQty: e.qty && e.qty.trim() ? e.qty.trim().slice(0, 24) : prev?.lastQty ?? "",
        lastShop: e.shop && e.shop.trim() ? e.shop.trim().slice(0, 36) : prev?.lastShop ?? "",
        buyCount: (prev?.buyCount ?? 0) + (e.incrementBuy ? 1 : 0),
        updatedAt: now
      };
      changed = true;
    }
    if (!changed) return lib.memory;
    const allEntries = Object.entries(next);
    if (allEntries.length > MAX_MEMORY_ENTRIES) {
      allEntries.sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt) || b[1].buyCount - a[1].buyCount);
      const trimmed = {};
      for (const [k, v] of allEntries.slice(0, MAX_MEMORY_ENTRIES)) {
        trimmed[k] = v;
      }
      await taro2.storage.workspace.set(KEY_MEMORY, trimmed);
      lib.memory = trimmed;
      return trimmed;
    }
    await taro2.storage.workspace.set(KEY_MEMORY, next);
    lib.memory = next;
    return next;
  }
  async function addItemsToList(adapter, state, lib, inputs, currencySymbol, opts = {}) {
    const mergeDuplicates = opts.mergeDuplicates !== false;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const working = state.items.map((it) => ({ ...it }));
    const patch = {};
    let added = 0;
    let merged = 0;
    let skippedCap = 0;
    for (const input of inputs) {
      const cleanName = String(input.name || "").trim().slice(0, 120);
      if (!cleanName) continue;
      const key = normaliseNameKey(cleanName);
      const mem = lib.memory[key];
      const staple = lib.staples.find((s) => normaliseNameKey(s.name) === key);
      const shop = matchExistingShop(input.shop ?? "", lib.shops);
      const aisleId = input.aisleId && lib.aisles.some((a) => a.id === input.aisleId) ? input.aisleId : inferAisleId(cleanName, lib.aisles, lib.memory, lib.staples);
      const price = input.price !== void 0 && input.price !== null ? cleanPrice(input.price) : staple?.price ?? mem?.lastPrice ?? null;
      const qty = (input.qty ?? "").trim().slice(0, 24);
      const note = (input.note ?? "").trim().slice(0, 140);
      const existing = mergeDuplicates ? working.find(
        (it) => !it.checked && normaliseNameKey(it.name) === key && (!shop || !it.shop || it.shop.toLowerCase() === shop.toLowerCase())
      ) : void 0;
      if (existing) {
        existing.qty = mergeQuantities(existing.qty, qty);
        if (shop && !existing.shop) existing.shop = shop;
        if (price !== null && existing.price === null) existing.price = price;
        if (note && !existing.note) existing.note = note;
        existing.unavailable = false;
        existing.updatedAt = now;
        patch[itemStorageKey(existing.id)] = existing;
        merged += 1;
        continue;
      }
      if (working.length >= MAX_LIST_ITEMS) {
        skippedCap += 1;
        continue;
      }
      const created = {
        id: makeId("it"),
        name: cleanName,
        qty,
        aisleId,
        shop,
        price,
        note,
        checked: false,
        unavailable: false,
        createdAt: now,
        updatedAt: now
      };
      working.push(created);
      patch[itemStorageKey(created.id)] = created;
      added += 1;
    }
    if (added > 0 || merged > 0) {
      await adapter.setData(patch);
      await adapter.setMeta({
        searchText: buildSearchText(working),
        summary: buildSummary(working, state.meta.budget, currencySymbol)
      });
    }
    return { added, merged, skippedCap, nextItems: working };
  }
  async function updateShoppingItem(adapter, state, itemId, updater, currencySymbol) {
    const idx = state.items.findIndex((it) => it.id === itemId);
    if (idx < 0) return null;
    const updated = {
      ...updater(state.items[idx]),
      id: itemId,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (updated.checked) updated.unavailable = false;
    const nextItems = state.items.map((it, i) => i === idx ? updated : it);
    await adapter.setData({ [itemStorageKey(itemId)]: updated });
    await adapter.setMeta({
      searchText: buildSearchText(nextItems),
      summary: buildSummary(nextItems, state.meta.budget, currencySymbol)
    });
    return updated;
  }
  async function deleteShoppingItem(adapter, state, itemId, currencySymbol) {
    const exists = state.items.some((it) => it.id === itemId);
    if (!exists) return false;
    const nextItems = state.items.filter((it) => it.id !== itemId);
    await adapter.setData({ [itemStorageKey(itemId)]: void 0 });
    await adapter.setMeta({
      searchText: buildSearchText(nextItems),
      summary: buildSummary(nextItems, state.meta.budget, currencySymbol)
    });
    return true;
  }
  async function finishTrip(adapter, state, currencySymbol, shopFilter = "") {
    const checkedItems = state.items.filter((it) => {
      if (!it.checked) return false;
      if (!shopFilter || shopFilter === "__all__") return true;
      if (shopFilter === "__any__") return !it.shop;
      return it.shop.toLowerCase() === shopFilter.toLowerCase();
    });
    if (checkedItems.length === 0) {
      return { trip: null, clearedCount: 0, remainingItems: state.items };
    }
    let pricedAny = false;
    let total = 0;
    const snapshots = checkedItems.map((it) => {
      if (it.price !== null) {
        pricedAny = true;
        total += it.price;
      }
      return {
        name: it.name,
        qty: it.qty,
        aisleId: it.aisleId,
        shop: it.shop,
        price: it.price,
        note: it.note
      };
    });
    const uniqueShops = Array.from(new Set(checkedItems.map((it) => it.shop).filter(Boolean)));
    const tripShop = shopFilter && shopFilter !== "__all__" && shopFilter !== "__any__" ? shopFilter : uniqueShops.length === 1 ? uniqueShops[0] : "";
    const trip = {
      id: makeId("trip"),
      finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
      shop: tripShop,
      itemCount: checkedItems.length,
      totalSpent: pricedAny ? Math.round(total * 100) / 100 : null,
      items: snapshots
    };
    const nextTrips = [trip, ...state.trips].slice(0, MAX_TRIP_HISTORY);
    const clearedIds = new Set(checkedItems.map((it) => it.id));
    const remainingItems = state.items.filter((it) => !clearedIds.has(it.id));
    const patch = { trips: nextTrips };
    for (const id of clearedIds) {
      patch[itemStorageKey(id)] = void 0;
    }
    await adapter.setData(patch);
    await adapter.setMeta({
      searchText: buildSearchText(remainingItems),
      summary: buildSummary(remainingItems, state.meta.budget, currencySymbol)
    });
    return { trip, clearedCount: checkedItems.length, remainingItems };
  }
  async function clearCheckedWithoutHistory(adapter, state, currencySymbol) {
    const checked = state.items.filter((it) => it.checked);
    if (checked.length === 0) return 0;
    const clearedIds = new Set(checked.map((it) => it.id));
    const remaining = state.items.filter((it) => !clearedIds.has(it.id));
    const patch = {};
    for (const id of clearedIds) {
      patch[itemStorageKey(id)] = void 0;
    }
    await adapter.setData(patch);
    await adapter.setMeta({
      searchText: buildSearchText(remaining),
      summary: buildSummary(remaining, state.meta.budget, currencySymbol)
    });
    return checked.length;
  }
  async function setListBudget(adapter, state, budget, currencySymbol) {
    const nextMeta = {
      ...state.meta,
      budget: budget !== null && Number.isFinite(budget) && budget > 0 ? Math.round(budget * 100) / 100 : null
    };
    await adapter.setData({ meta: nextMeta });
    await adapter.setMeta({
      searchText: buildSearchText(state.items),
      summary: buildSummary(state.items, nextMeta.budget, currencySymbol)
    });
  }
  async function deleteTripRecord(adapter, state, tripId) {
    const nextTrips = state.trips.filter((t) => t.id !== tripId);
    await adapter.setData({ trips: nextTrips });
  }
  function getAutocompleteSuggestions(query, lib, limit = 6) {
    const q = normaliseNameKey(query);
    if (!q || q.length < 1) return [];
    const seen = /* @__PURE__ */ new Set();
    const results = [];
    for (const s of lib.staples) {
      const key = normaliseNameKey(s.name);
      if (!key || seen.has(key)) continue;
      if (key.includes(q)) {
        seen.add(key);
        results.push({
          name: s.name,
          qty: s.qty,
          aisleId: s.aisleId,
          shop: s.shop,
          price: s.price,
          note: s.note,
          source: "staple",
          buyCount: lib.memory[key]?.buyCount ?? 0
        });
      }
    }
    for (const [key, m] of Object.entries(lib.memory)) {
      if (!key || seen.has(key)) continue;
      if (key.includes(q)) {
        seen.add(key);
        results.push({
          name: m.name,
          qty: m.lastQty,
          aisleId: m.aisleId,
          shop: m.lastShop,
          price: m.lastPrice,
          note: "",
          source: "memory",
          buyCount: m.buyCount
        });
      }
    }
    results.sort((a, b) => {
      const aStarts = normaliseNameKey(a.name).startsWith(q) ? 1 : 0;
      const bStarts = normaliseNameKey(b.name).startsWith(q) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      if (a.source !== b.source) return a.source === "staple" ? -1 : 1;
      if (a.buyCount !== b.buyCount) return b.buyCount - a.buyCount;
      return a.name.localeCompare(b.name);
    });
    return results.slice(0, limit);
  }
  async function toggleStapleForItem(taro2, lib, item) {
    const key = normaliseNameKey(item.name);
    const exists = lib.staples.some((s) => normaliseNameKey(s.name) === key);
    if (exists) {
      const next = lib.staples.filter((s) => normaliseNameKey(s.name) !== key);
      lib.staples = await saveStaples(taro2, next, lib.aisles);
      return { isStaple: false, staples: lib.staples };
    }
    const created = {
      id: makeId("st"),
      name: item.name,
      qty: item.qty,
      aisleId: item.aisleId,
      shop: item.shop,
      price: item.price,
      note: item.note
    };
    lib.staples = await saveStaples(taro2, [...lib.staples, created], lib.aisles);
    return { isStaple: true, staples: lib.staples };
  }

  // plugins/shopping/src/listView.ts
  var CLEANUP_KEY = "__slItemCleanup";
  function formatTripDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    try {
      return d.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return d.toISOString().slice(0, 16).replace("T", " ");
    }
  }
  async function mountShoppingListView(root, context, taro2) {
    const rootAny = root;
    rootAny[CLEANUP_KEY]?.();
    const adapter = createMountedItemAdapter(taro2);
    const canEdit = Boolean(context.canEdit);
    const embedded = Boolean(context.embedded);
    let unmounted = false;
    let activeTab = "list";
    let shopMode = false;
    let shopFilter = "__all__";
    let checkedExpanded = false;
    let editingItemId = null;
    let expandedTripIds = /* @__PURE__ */ new Set();
    let quickDraft = "";
    let suggestIdx = -1;
    let showBundleForm = false;
    let editingBundleId = null;
    let showStapleForm = false;
    let wsConfig = await taro2.config.getWorkspace().catch(() => ({}));
    let currency = resolveCurrencySymbol(wsConfig);
    let lib = await loadWorkspaceLibrary(taro2);
    let state = parseListState(await adapter.getData().catch(() => ({})), lib.aisles);
    const aisleMap = () => new Map(lib.aisles.map((a) => [a.id, a]));
    const stapleKeySet = () => new Set(lib.staples.map((s) => normaliseNameKey(s.name)));
    const allShopsForFilter = () => {
      const seen = /* @__PURE__ */ new Set();
      const out = [];
      for (const s of [...lib.shops, ...state.items.map((i) => i.shop)]) {
        const trimmed = s.trim();
        if (!trimmed) continue;
        const low = trimmed.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        out.push(trimmed);
      }
      return out;
    };
    const matchesShopFilter = (item) => {
      if (shopFilter === "__all__") return true;
      if (shopFilter === "__any__") return !item.shop;
      return item.shop.toLowerCase() === shopFilter.toLowerCase();
    };
    const filteredItems = () => state.items.filter(matchesShopFilter);
    const groupByAisle = (items) => {
      const byId = /* @__PURE__ */ new Map();
      for (const it of items) {
        const list = byId.get(it.aisleId) || [];
        list.push(it);
        byId.set(it.aisleId, list);
      }
      const groups = [];
      for (const aisle of lib.aisles) {
        const arr = byId.get(aisle.id);
        if (arr && arr.length > 0) {
          groups.push({ aisle, items: arr });
        }
      }
      return groups;
    };
    const handleQuickAddSubmit = async (rawText, override) => {
      if (!canEdit) return;
      const parsed = parseQuickAddInput(rawText, currency);
      const name = (override?.name || parsed.name).trim();
      if (!name) return;
      const chosenShop = override?.shop || parsed.shop || (shopFilter !== "__all__" && shopFilter !== "__any__" ? shopFilter : "");
      if (chosenShop) {
        await ensureShopKnown(taro2, lib, chosenShop);
      }
      const aisleId = override?.aisleId || inferAisleId(name, lib.aisles, lib.memory, lib.staples);
      const qty = parsed.qty || override?.qty || "";
      const price = parsed.price !== null ? parsed.price : override?.price ?? null;
      const note = parsed.note || override?.note || "";
      const res = await addItemsToList(
        adapter,
        state,
        lib,
        [{ name, qty, aisleId, shop: chosenShop, price, note }],
        currency,
        { mergeDuplicates: true }
      );
      if (res.skippedCap > 0) {
        await taro2.ui.toast("List is full (220 items). Finish a trip or clear checked items first.", "error");
        return;
      }
      state = { ...state, items: res.nextItems };
      quickDraft = "";
      suggestIdx = -1;
      await recordLearnedItems(taro2, lib, [
        { name, aisleId, price, qty, shop: chosenShop, incrementBuy: false }
      ]).catch(() => {
      });
      if (res.merged > 0) {
        await taro2.ui.toast(`Updated quantity for ${name}.`, "info");
      }
      render();
      const inputEl = root.querySelector("#sl-quick-input");
      inputEl?.focus();
    };
    const handleToggleChecked = async (itemId) => {
      if (!canEdit) return;
      const target = state.items.find((i) => i.id === itemId);
      if (!target) return;
      const updated = await updateShoppingItem(
        adapter,
        state,
        itemId,
        (it) => ({ ...it, checked: !it.checked, unavailable: false }),
        currency
      );
      if (updated) {
        state = { ...state, items: state.items.map((i) => i.id === itemId ? updated : i) };
        render();
      }
    };
    const handleToggleUnavailable = async (itemId) => {
      if (!canEdit) return;
      const updated = await updateShoppingItem(
        adapter,
        state,
        itemId,
        (it) => ({ ...it, unavailable: !it.unavailable, checked: false }),
        currency
      );
      if (updated) {
        state = { ...state, items: state.items.map((i) => i.id === itemId ? updated : i) };
        render();
      }
    };
    const handleDeleteItem = async (itemId) => {
      if (!canEdit) return;
      const ok = await deleteShoppingItem(adapter, state, itemId, currency);
      if (ok) {
        if (editingItemId === itemId) editingItemId = null;
        state = { ...state, items: state.items.filter((i) => i.id !== itemId) };
        render();
      }
    };
    const handleFinishTrip = async () => {
      if (!canEdit) return;
      const res = await finishTrip(adapter, state, currency, shopFilter);
      if (!res.trip || res.clearedCount === 0) {
        await taro2.ui.toast("Tick off items in your trolley before finishing a trip.", "info");
        return;
      }
      await recordLearnedItems(
        taro2,
        lib,
        res.trip.items.map((it) => ({
          name: it.name,
          aisleId: it.aisleId,
          price: it.price,
          qty: it.qty,
          shop: it.shop,
          incrementBuy: true
        }))
      ).catch(() => {
      });
      state = {
        ...state,
        items: res.remainingItems,
        trips: [res.trip, ...state.trips].slice(0, 40)
      };
      checkedExpanded = false;
      const totalLabel = res.trip.totalSpent !== null ? ` (${formatMoney(res.trip.totalSpent, currency)})` : "";
      await taro2.ui.toast(
        `Trip saved: ${res.clearedCount} item${res.clearedCount === 1 ? "" : "s"}${totalLabel}.`,
        "success"
      );
      render();
    };
    const handleClearChecked = async () => {
      if (!canEdit) return;
      const count = await clearCheckedWithoutHistory(adapter, state, currency);
      if (count === 0) return;
      state = { ...state, items: state.items.filter((i) => !i.checked) };
      checkedExpanded = false;
      await taro2.ui.toast(`Cleared ${count} checked item${count === 1 ? "" : "s"}.`, "info");
      render();
    };
    const renderQuickPreviewAndSuggestions = () => {
      const previewEl = root.querySelector("#sl-quick-preview");
      const suggestHost = root.querySelector("#sl-suggest-host");
      if (previewEl) {
        const parsed = parseQuickAddInput(quickDraft, currency);
        if (!parsed.name) {
          previewEl.innerHTML = "<span>Tip: try <code>2L milk £1.45 @Tesco (green carton)</code></span>";
        } else {
          const inferredAisle = aisleMap().get(
            inferAisleId(parsed.name, lib.aisles, lib.memory, lib.staples)
          );
          const chips = [];
          if (parsed.qty) chips.push(`<span class="sl-chip sl-chip-qty">${escapeHtml(parsed.qty)}</span>`);
          if (inferredAisle) chips.push(`<span class="sl-chip">${escapeHtml(inferredAisle.name)}</span>`);
          const effectiveShop = parsed.shop || (shopFilter !== "__all__" && shopFilter !== "__any__" ? shopFilter : "");
          if (effectiveShop) chips.push(`<span class="sl-chip">@${escapeHtml(effectiveShop)}</span>`);
          if (parsed.price !== null) chips.push(`<span class="sl-chip sl-chip-price">${escapeHtml(formatMoney(parsed.price, currency))}</span>`);
          if (parsed.note) chips.push(`<span class="sl-chip">${escapeHtml(parsed.note)}</span>`);
          previewEl.innerHTML = chips.join("");
        }
      }
      if (suggestHost) {
        const parsed = parseQuickAddInput(quickDraft, currency);
        const suggestions = parsed.name.length >= 1 ? getAutocompleteSuggestions(parsed.name, lib, 5) : [];
        if (suggestions.length === 0) {
          suggestHost.innerHTML = "";
          suggestIdx = -1;
          return;
        }
        if (suggestIdx >= suggestions.length) suggestIdx = suggestions.length - 1;
        const aMap = aisleMap();
        suggestHost.innerHTML = `
        <div class="sl-suggest" role="listbox">
          ${suggestions.map((s, idx) => {
          const aName = aMap.get(s.aisleId)?.name || "Other";
          const metaBits = [escapeHtml(aName)];
          if (s.shop) metaBits.push(`@${escapeHtml(s.shop)}`);
          if (s.price !== null) metaBits.push(escapeHtml(formatMoney(s.price, currency)));
          return `
                <button type="button" class="sl-suggest-item ${idx === suggestIdx ? "is-selected" : ""}" data-suggest-idx="${idx}">
                  <span>${s.source === "staple" ? `${icoStar(true, 12)} ` : ""}${escapeHtml(s.name)}${s.qty ? ` <span class="taro-muted">(${escapeHtml(s.qty)})</span>` : ""}</span>
                  <span class="sl-suggest-meta">${metaBits.join(" · ")}</span>
                </button>
              `;
        }).join("")}
        </div>
      `;
        suggestHost.querySelectorAll("[data-suggest-idx]").forEach((btn) => {
          btn.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
            const idx = Number(btn.dataset.suggestIdx);
            const pick = suggestions[idx];
            if (pick) void handleQuickAddSubmit(quickDraft, pick);
          });
        });
      }
    };
    const renderItemRow = (item, compact = false) => {
      const isStaple = stapleKeySet().has(normaliseNameKey(item.name));
      const isEditing = !compact && !shopMode && editingItemId === item.id;
      if (isEditing) {
        const shopOptions = allShopsForFilter();
        return `
        <div class="sl-editor" data-editor-id="${escapeHtml(item.id)}">
          <div class="sl-form-grid">
            <label class="sl-field">
              <span class="sl-label">Item name</span>
              <input class="sl-input" name="name" value="${escapeHtml(item.name)}" maxlength="120" />
            </label>
            <label class="sl-field">
              <span class="sl-label">Quantity / unit</span>
              <input class="sl-input" name="qty" value="${escapeHtml(item.qty)}" placeholder="e.g. 2L, 500g, 3" maxlength="24" />
            </label>
            <label class="sl-field">
              <span class="sl-label">Aisle</span>
              <select class="sl-select" name="aisleId">
                ${lib.aisles.map(
          (a) => `<option value="${escapeHtml(a.id)}" ${a.id === item.aisleId ? "selected" : ""}>${escapeHtml(a.name)}</option>`
        ).join("")}
              </select>
            </label>
            <label class="sl-field">
              <span class="sl-label">Shop</span>
              <input class="sl-input" name="shop" list="sl-shop-datalist" value="${escapeHtml(item.shop)}" placeholder="Any shop" maxlength="36" />
              <datalist id="sl-shop-datalist">
                ${shopOptions.map((s) => `<option value="${escapeHtml(s)}"></option>`).join("")}
              </datalist>
            </label>
            <label class="sl-field">
              <span class="sl-label">Price (${escapeHtml(currency.trim())})</span>
              <input class="sl-input" name="price" type="number" step="0.01" min="0" value="${item.price !== null ? item.price : ""}" placeholder="Optional" />
            </label>
            <label class="sl-field">
              <span class="sl-label">Short note</span>
              <input class="sl-input" name="note" value="${escapeHtml(item.note)}" placeholder="e.g. green carton" maxlength="140" />
            </label>
          </div>
          <div class="sl-editor-actions">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="sl-btn sl-btn-sm" data-action="toggle-unavail" data-id="${escapeHtml(item.id)}">
                ${icoAlert(13)} ${item.unavailable ? "Mark available" : "Mark unavailable"}
              </button>
              <button type="button" class="sl-btn sl-btn-sm sl-btn-danger" data-action="delete" data-id="${escapeHtml(item.id)}">
                ${icoTrash(13)} Delete
              </button>
            </div>
            <div style="display:flex;gap:6px">
              <button type="button" class="sl-btn sl-btn-sm" data-action="cancel-edit">Cancel</button>
              <button type="button" class="sl-btn sl-btn-sm sl-btn-primary" data-action="save-edit" data-id="${escapeHtml(item.id)}">Save</button>
            </div>
          </div>
        </div>
      `;
      }
      const rowClasses = [
        "sl-row",
        item.checked ? "is-checked" : "",
        item.unavailable ? "is-unavailable" : ""
      ].filter(Boolean).join(" ");
      return `
      <div class="${rowClasses}" data-row-id="${escapeHtml(item.id)}">
        <button
          type="button"
          class="sl-check ${item.checked ? "is-checked" : ""}"
          data-action="toggle"
          data-id="${escapeHtml(item.id)}"
          aria-label="${item.checked ? "Uncheck item" : "Check item"}"
          ${!canEdit ? "disabled" : ""}
        >
          ${item.checked ? icoCheck(14) : ""}
        </button>
        <div class="sl-row-main">
          <div class="sl-row-line">
            <span class="sl-row-name">${escapeHtml(item.name)}</span>
            ${item.qty ? `<span class="sl-chip sl-chip-qty">${escapeHtml(item.qty)}</span>` : ""}
            ${item.unavailable ? `<span class="sl-chip sl-chip-warn">Out of stock</span>` : ""}
            ${item.shop && shopFilter === "__all__" ? `<span class="sl-chip">${escapeHtml(item.shop)}</span>` : ""}
            ${!shopMode && item.price !== null ? `<span class="sl-chip sl-chip-price">${escapeHtml(formatMoney(item.price, currency))}</span>` : ""}
          </div>
          ${item.note ? `<div class="sl-row-note">${escapeHtml(item.note)}</div>` : ""}
        </div>
        ${canEdit && !compact ? shopMode ? `<div class="sl-row-actions">
                  ${!item.checked ? `<button type="button" class="sl-btn sl-btn-sm sl-btn-ghost" data-action="toggle-unavail" data-id="${escapeHtml(item.id)}" title="${item.unavailable ? "Back in stock" : "Mark unavailable / out of stock"}">
                          ${item.unavailable ? "Restore" : "Out"}
                        </button>` : ""}
                </div>` : `<div class="sl-row-actions">
                  <button type="button" class="sl-btn sl-btn-ghost sl-btn-icon" data-action="staple" data-id="${escapeHtml(item.id)}" title="${isStaple ? "Remove from staples" : "Save as staple"}">
                    ${icoStar(isStaple, 14)}
                  </button>
                  <button type="button" class="sl-btn sl-btn-ghost sl-btn-icon" data-action="edit" data-id="${escapeHtml(item.id)}" title="Edit item">
                    ${icoEdit(14)}
                  </button>
                  <button type="button" class="sl-btn sl-btn-ghost sl-btn-icon sl-btn-danger" data-action="delete" data-id="${escapeHtml(item.id)}" title="Delete item">
                    ${icoTrash(14)}
                  </button>
                </div>` : ""}
      </div>
    `;
    };
    const renderShopFilterPills = () => {
      const shops = allShopsForFilter();
      const countFor = (filterVal) => state.items.filter((it) => {
        if (it.checked) return false;
        if (filterVal === "__all__") return true;
        if (filterVal === "__any__") return !it.shop;
        return it.shop.toLowerCase() === filterVal.toLowerCase();
      }).length;
      const anyCount = countFor("__any__");
      const pills = [
        `<button type="button" class="sl-pill ${shopFilter === "__all__" ? "is-active" : ""}" data-shop-filter="__all__">All <span class="sl-pill-count">${countFor("__all__")}</span></button>`
      ];
      if (shops.length > 0 && anyCount > 0) {
        pills.push(
          `<button type="button" class="sl-pill ${shopFilter === "__any__" ? "is-active" : ""}" data-shop-filter="__any__">Any shop <span class="sl-pill-count">${anyCount}</span></button>`
        );
      }
      for (const s of shops) {
        const active = shopFilter.toLowerCase() === s.toLowerCase();
        pills.push(
          `<button type="button" class="sl-pill ${active ? "is-active" : ""}" data-shop-filter="${escapeHtml(s)}">${escapeHtml(s)} <span class="sl-pill-count">${countFor(s)}</span></button>`
        );
      }
      return `<div class="sl-pills">${pills.join("")}</div>`;
    };
    const renderEmbeddedView = () => {
      const visible = filteredItems();
      const pending = visible.filter((i) => !i.checked && !i.unavailable);
      const unavailable = visible.filter((i) => !i.checked && i.unavailable);
      const checked = visible.filter((i) => i.checked);
      const stats = computeBudgetStats(visible, state.meta.budget);
      const groups = groupByAisle(pending);
      const shops = allShopsForFilter();
      root.innerHTML = `
      <div class="sl-embed">
        <div class="sl-embed-head">
          <span class="sl-embed-stats">
            ${stats.remainingCount + stats.unavailableCount} to buy${stats.checkedCount > 0 ? ` · ${stats.checkedCount} in trolley` : ""}${stats.pricedCount > 0 ? ` · ${escapeHtml(formatMoney(stats.estimatedTotal, currency))}` : ""}
          </span>
          <div style="display:flex;align-items:center;gap:6px">
            ${shops.length > 0 ? `<select class="sl-select" id="sl-embed-shop" style="padding:3px 7px;font-size:12px">
                    <option value="__all__" ${shopFilter === "__all__" ? "selected" : ""}>All shops</option>
                    <option value="__any__" ${shopFilter === "__any__" ? "selected" : ""}>Any shop</option>
                    ${shops.map((s) => `<option value="${escapeHtml(s)}" ${shopFilter.toLowerCase() === s.toLowerCase() ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
                  </select>` : ""}
            ${canEdit && checked.length > 0 ? `<button type="button" class="sl-btn sl-btn-sm sl-btn-primary" data-action="finish-trip">Finish</button>` : ""}
          </div>
        </div>
        ${canEdit ? `<div id="sl-quick-form" class="sl-quickadd-row">
                <input id="sl-quick-input" class="sl-input" style="padding:6px 9px;font-size:13px" placeholder="Add item (e.g. 2L milk @Tesco)" value="${escapeHtml(quickDraft)}" autocomplete="off" />
                <button type="button" id="sl-quick-submit" class="sl-btn sl-btn-sm sl-btn-primary" aria-label="Add item">${icoPlus(14)}</button>
              </div>` : ""}
        <div class="sl-embed-list">
          ${groups.length === 0 && unavailable.length === 0 && checked.length === 0 ? `<div class="sl-empty">No items on this list yet.</div>` : `
                ${groups.map(
        (g) => `
                    <div class="sl-group">
                      <div class="sl-group-head"><span>${escapeHtml(g.aisle.name)}</span><span>${g.items.length}</span></div>
                      <div class="sl-group-list">${g.items.map((it) => renderItemRow(it, true)).join("")}</div>
                    </div>
                  `
      ).join("")}
                ${unavailable.length > 0 ? `<div class="sl-group">
                        <div class="sl-group-head"><span>Out of stock</span><span>${unavailable.length}</span></div>
                        <div class="sl-group-list">${unavailable.map((it) => renderItemRow(it, true)).join("")}</div>
                      </div>` : ""}
                ${checked.length > 0 ? `<div class="sl-group">
                        <div class="sl-group-head"><span>In trolley</span><span>${checked.length}</span></div>
                        <div class="sl-group-list">${checked.map((it) => renderItemRow(it, true)).join("")}</div>
                      </div>` : ""}
              `}
        </div>
      </div>
    `;
      bindCommonEvents();
      const shopSel = root.querySelector("#sl-embed-shop");
      shopSel?.addEventListener("change", () => {
        shopFilter = shopSel.value;
        render();
      });
    };
    const renderListTab = () => {
      const visible = filteredItems();
      const pending = visible.filter((i) => !i.checked && !i.unavailable);
      const unavailable = visible.filter((i) => !i.checked && i.unavailable);
      const checked = visible.filter((i) => i.checked);
      const stats = computeBudgetStats(visible, state.meta.budget);
      const groups = groupByAisle(pending);
      const budgetHtml = !shopMode && (stats.budget !== null || stats.pricedCount > 0) ? `
        <div class="sl-budget ${stats.overBudget ? "sl-budget-over" : ""}">
          <div class="sl-budget-top">
            <div class="sl-budget-numbers">
              <span>In trolley: <strong>${escapeHtml(formatMoney(stats.checkedTotal, currency))}</strong></span>
              <span class="taro-muted">Remaining: ${escapeHtml(formatMoney(stats.remainingTotal, currency))}</span>
              <span>Est. total: <strong>${escapeHtml(formatMoney(stats.estimatedTotal, currency))}</strong></span>
            </div>
            ${stats.budget !== null ? `<span class="${stats.overBudget ? "sl-budget-over-text" : "taro-muted"}">
                    ${stats.overBudget ? `Over budget by ${escapeHtml(formatMoney(stats.estimatedTotal - stats.budget, currency))}` : `Budget: ${escapeHtml(formatMoney(stats.budget, currency))}`}
                  </span>` : ""}
          </div>
          ${stats.budget !== null ? `<div class="sl-budget-track">
                  <div class="sl-budget-fill-checked" style="width:${stats.checkedPct}%"></div>
                  <div class="sl-budget-fill-pending" style="width:${stats.pendingPct}%"></div>
                </div>` : ""}
        </div>
      ` : "";
      const quickAddHtml = canEdit ? `
        <div class="sl-quickadd-wrap">
          <div id="sl-quick-form" class="sl-quickadd-row">
            <input
              id="sl-quick-input"
              class="sl-input"
              placeholder="Add item, e.g. 2L milk £1.45 @Tesco (green carton)"
              value="${escapeHtml(quickDraft)}"
              autocomplete="off"
            />
            <button type="button" id="sl-quick-submit" class="sl-btn sl-btn-primary">${icoPlus(15)} Add</button>
          </div>
          <div id="sl-suggest-host"></div>
          ${!shopMode ? `<div id="sl-quick-preview" class="sl-parse-preview"></div>` : ""}
        </div>
      ` : "";
      const emptyHtml = groups.length === 0 && unavailable.length === 0 ? `<div class="sl-empty">
            <div>${checked.length > 0 ? "Everything on this list is in your trolley." : shopFilter === "__all__" ? "Your shopping list is empty. Add an item above or drop in a staple." : `No items left to buy for ${shopFilter === "__any__" ? "Any shop" : escapeHtml(shopFilter)}.`}</div>
            ${checked.length > 0 && canEdit ? `<button type="button" class="sl-btn sl-btn-primary" data-action="finish-trip">${icoCheck(14)} Finish trip &amp; save to history</button>` : ""}
            ${checked.length === 0 && lib.staples.length > 0 && canEdit ? `<button type="button" class="sl-btn sl-btn-sm" data-tab="staples">${icoStar(true, 13)} Browse Staples (${lib.staples.length})</button>` : ""}
          </div>` : "";
      const groupsHtml = groups.map(
        (g) => `
        <div class="sl-group">
          <div class="sl-group-head">
            <span>${escapeHtml(g.aisle.name)}</span>
            <span>${g.items.length}</span>
          </div>
          <div class="sl-group-list">
            ${g.items.map((it) => renderItemRow(it)).join("")}
          </div>
        </div>
      `
      ).join("");
      const unavailableHtml = unavailable.length > 0 ? `
        <div class="sl-group">
          <div class="sl-group-head">
            <span>Out of stock (kept after trip)</span>
            <span>${unavailable.length}</span>
          </div>
          <div class="sl-group-list">
            ${unavailable.map((it) => renderItemRow(it)).join("")}
          </div>
        </div>
      ` : "";
      const checkedHtml = checked.length > 0 ? `
        <div class="sl-checked-box">
          <div class="sl-checked-head">
            <button type="button" class="sl-checked-toggle" data-action="toggle-checked-drawer">
              ${checkedExpanded ? icoChevronDown(15) : icoChevronRight(15)}
              <span>In trolley (${checked.length})${stats.checkedTotal > 0 ? ` · ${escapeHtml(formatMoney(stats.checkedTotal, currency))}` : ""}</span>
            </button>
            ${canEdit ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button type="button" class="sl-btn sl-btn-sm sl-btn-primary" data-action="finish-trip">Finish trip</button>
                    ${!shopMode ? `<button type="button" class="sl-btn sl-btn-sm sl-btn-ghost" data-action="clear-checked">Clear</button>` : ""}
                  </div>` : ""}
          </div>
          ${checkedExpanded ? `<div class="sl-group-list" style="border:none;border-radius:0">${checked.map((it) => renderItemRow(it)).join("")}</div>` : ""}
        </div>
      ` : "";
      return `
      ${budgetHtml}
      ${quickAddHtml}
      ${renderShopFilterPills()}
      <div class="sl-groups">
        ${emptyHtml}
        ${groupsHtml}
        ${unavailableHtml}
      </div>
      ${checkedHtml}
    `;
    };
    const renderStaplesTab = () => {
      const aMap = aisleMap();
      const editingBundle = editingBundleId ? lib.bundles.find((b) => b.id === editingBundleId) || null : null;
      const bundleLinesValue = editingBundle ? editingBundle.items.map((it) => {
        const parts = [it.qty, it.name, it.price !== null ? `${currency}${it.price}` : "", it.shop ? `@${it.shop}` : "", it.note ? `(${it.note})` : ""].filter(Boolean);
        return parts.join(" ");
      }).join("\n") : "";
      return `
      <div class="sl-section">
        <div class="sl-section-head">
          <h3 class="sl-section-title">${icoPackage(15)} Reusable Bundles</h3>
          ${canEdit ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${state.items.length > 0 ? `<button type="button" class="sl-btn sl-btn-sm" data-action="bundle-from-list">Save current list as bundle</button>` : ""}
                  <button type="button" class="sl-btn sl-btn-sm sl-btn-primary" data-action="new-bundle">${icoPlus(14)} New bundle</button>
                </div>` : ""}
        </div>

        ${canEdit && (showBundleForm || editingBundle) ? `
            <div id="sl-bundle-form" class="sl-card">
              <div class="sl-field">
                <label class="sl-label">Bundle name</label>
                <input class="sl-input" name="bundleName" placeholder="e.g. Weekly basics, Taco night" value="${escapeHtml(editingBundle?.name || "")}" maxlength="64" />
              </div>
              <div class="sl-field">
                <label class="sl-label">Items (one per line, supports quantities, prices and @shop)</label>
                <textarea class="sl-input" name="bundleItems" rows="5" placeholder="2L milk @Tesco&#10;6 eggs&#10;Sourdough loaf&#10;500g mince £4.50">${escapeHtml(bundleLinesValue)}</textarea>
              </div>
              <div class="sl-editor-actions">
                <span class="taro-muted" style="font-size:12px">Shared across all Shopping Lists in this workspace.</span>
                <div style="display:flex;gap:6px">
                  <button type="button" class="sl-btn sl-btn-sm" data-action="cancel-bundle">Cancel</button>
                  <button type="button" id="sl-bundle-submit" class="sl-btn sl-btn-sm sl-btn-primary">${editingBundle ? "Update bundle" : "Save bundle"}</button>
                </div>
              </div>
            </div>
          ` : ""}

        ${lib.bundles.length === 0 ? `<div class="sl-empty">No bundles yet. Group repeat buys like "Weekly basics" or "Taco night" to add them in one tap.</div>` : lib.bundles.map(
        (b) => `
                <div class="sl-card">
                  <div class="sl-card-row">
                    <div>
                      <strong>${escapeHtml(b.name)}</strong>
                      <span class="taro-muted" style="font-size:12px;margin-left:6px">${b.items.length} item${b.items.length === 1 ? "" : "s"}</span>
                    </div>
                    ${canEdit ? `<div style="display:flex;gap:6px">
                            <button type="button" class="sl-btn sl-btn-sm sl-btn-primary" data-action="apply-bundle" data-bundle-id="${escapeHtml(b.id)}">${icoPlus(13)} Add to list</button>
                            <button type="button" class="sl-btn sl-btn-sm sl-btn-ghost sl-btn-icon" data-action="edit-bundle" data-bundle-id="${escapeHtml(b.id)}" title="Edit bundle">${icoEdit(14)}</button>
                            <button type="button" class="sl-btn sl-btn-sm sl-btn-ghost sl-btn-icon sl-btn-danger" data-action="delete-bundle" data-bundle-id="${escapeHtml(b.id)}" title="Delete bundle">${icoTrash(14)}</button>
                          </div>` : ""}
                  </div>
                  <div class="sl-staple-chips">
                    ${b.items.map(
          (it) => `<span class="sl-chip">${it.qty ? `<strong>${escapeHtml(it.qty)}</strong> ` : ""}${escapeHtml(it.name)}</span>`
        ).join("")}
                  </div>
                </div>
              `
      ).join("")}
      </div>

      <div class="sl-section">
        <div class="sl-section-head">
          <h3 class="sl-section-title">${icoStar(true, 15)} Workspace Staples (${lib.staples.length})</h3>
          ${canEdit ? `<button type="button" class="sl-btn sl-btn-sm" data-action="toggle-staple-form">${icoPlus(14)} Add staple</button>` : ""}
        </div>

        ${canEdit && showStapleForm ? `
            <div id="sl-staple-form" class="sl-card">
              <div class="sl-form-grid">
                <label class="sl-field">
                  <span class="sl-label">Item (supports quick-add format)</span>
                  <input class="sl-input" name="stapleText" placeholder="e.g. 2L milk £1.45 @Tesco" maxlength="140" />
                </label>
                <label class="sl-field">
                  <span class="sl-label">Aisle (auto if left blank)</span>
                  <select class="sl-select" name="stapleAisle">
                    <option value="">Auto-detect</option>
                    ${lib.aisles.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join("")}
                  </select>
                </label>
              </div>
              <div style="display:flex;justify-content:flex-end;gap:6px">
                <button type="button" class="sl-btn sl-btn-sm" data-action="toggle-staple-form">Cancel</button>
                <button type="button" id="sl-staple-submit" class="sl-btn sl-btn-sm sl-btn-primary">Save staple</button>
              </div>
            </div>
          ` : ""}

        ${lib.staples.length === 0 ? `<div class="sl-empty">Star any item on your shopping list (or click Add staple above) to keep everyday buys one tap away.</div>` : `<div class="sl-group-list">
                ${lib.staples.map((s) => {
        const aName = aMap.get(s.aisleId)?.name || "Other";
        return `
                    <div class="sl-row">
                      <div class="sl-row-main">
                        <div class="sl-row-line">
                          <span class="sl-row-name">${escapeHtml(s.name)}</span>
                          ${s.qty ? `<span class="sl-chip sl-chip-qty">${escapeHtml(s.qty)}</span>` : ""}
                          <span class="sl-chip">${escapeHtml(aName)}</span>
                          ${s.shop ? `<span class="sl-chip">@${escapeHtml(s.shop)}</span>` : ""}
                          ${s.price !== null ? `<span class="sl-chip sl-chip-price">${escapeHtml(formatMoney(s.price, currency))}</span>` : ""}
                        </div>
                        ${s.note ? `<div class="sl-row-note">${escapeHtml(s.note)}</div>` : ""}
                      </div>
                      ${canEdit ? `<div class="sl-row-actions">
                              <button type="button" class="sl-btn sl-btn-sm" data-action="add-staple-to-list" data-staple-id="${escapeHtml(s.id)}">${icoPlus(13)} Add</button>
                              <button type="button" class="sl-btn sl-btn-ghost sl-btn-icon sl-btn-danger" data-action="delete-staple" data-staple-id="${escapeHtml(s.id)}" title="Remove staple">${icoTrash(14)}</button>
                            </div>` : ""}
                    </div>
                  `;
      }).join("")}
              </div>`}
      </div>
    `;
    };
    const renderHistoryTab = () => {
      if (state.trips.length === 0) {
        return `
        <div class="sl-empty">
          <div>No completed trips recorded yet.</div>
          <div style="font-size:12px">Tick off items in your list and press <strong>Finish trip</strong> to save a receipt here.</div>
        </div>
      `;
      }
      const aMap = aisleMap();
      return `
      <div class="sl-section">
        ${state.trips.map((t) => {
        const expanded = expandedTripIds.has(t.id);
        return `
            <div class="sl-card">
              <div class="sl-card-row">
                <button type="button" class="sl-checked-toggle" data-action="toggle-trip" data-trip-id="${escapeHtml(t.id)}">
                  ${expanded ? icoChevronDown(15) : icoChevronRight(15)}
                  <span><strong>${escapeHtml(formatTripDate(t.finishedAt))}</strong></span>
                  ${t.shop ? `<span class="sl-chip">${escapeHtml(t.shop)}</span>` : ""}
                  <span class="taro-muted" style="font-size:12px">${t.itemCount} item${t.itemCount === 1 ? "" : "s"}${t.totalSpent !== null ? ` · ${escapeHtml(formatMoney(t.totalSpent, currency))}` : ""}</span>
                </button>
                ${canEdit ? `<div style="display:flex;gap:6px">
                        <button type="button" class="sl-btn sl-btn-sm" data-action="readd-trip" data-trip-id="${escapeHtml(t.id)}">${icoPlus(13)} Buy all again</button>
                        <button type="button" class="sl-btn sl-btn-ghost sl-btn-icon sl-btn-danger" data-action="delete-trip" data-trip-id="${escapeHtml(t.id)}" title="Delete trip">${icoTrash(14)}</button>
                      </div>` : ""}
              </div>
              ${expanded ? `<div class="sl-group-list">
                      ${t.items.map(
          (it, idx) => `
                        <div class="sl-row">
                          <div class="sl-row-main">
                            <div class="sl-row-line">
                              <span class="sl-row-name">${escapeHtml(it.name)}</span>
                              ${it.qty ? `<span class="sl-chip sl-chip-qty">${escapeHtml(it.qty)}</span>` : ""}
                              <span class="sl-chip">${escapeHtml(aMap.get(it.aisleId)?.name || "Other")}</span>
                              ${it.price !== null ? `<span class="sl-chip sl-chip-price">${escapeHtml(formatMoney(it.price, currency))}</span>` : ""}
                            </div>
                          </div>
                          ${canEdit ? `<button type="button" class="sl-btn sl-btn-sm" data-action="readd-trip-item" data-trip-id="${escapeHtml(t.id)}" data-item-idx="${idx}">${icoPlus(13)} Buy again</button>` : ""}
                        </div>
                      `
        ).join("")}
                    </div>` : ""}
            </div>
          `;
      }).join("")}
      </div>
    `;
    };
    const renderAislesTab = () => {
      const shops = allShopsForFilter();
      return `
      <div class="sl-section">
        <div class="sl-card">
          <h3 class="sl-section-title">Trip budget for this list</h3>
          <p class="taro-muted" style="margin:0;font-size:12.5px">Set an optional spending target to track your trolley total against your budget. Currency (${escapeHtml(currency.trim())}) can be changed in Workspace Plugins settings.</p>
          <div id="sl-budget-form" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <input
              class="sl-input"
              name="budget"
              type="number"
              step="0.01"
              min="0"
              style="max-width:180px"
              placeholder="e.g. 65.00"
              value="${state.meta.budget !== null ? state.meta.budget : ""}"
              ${!canEdit ? "disabled" : ""}
            />
            ${canEdit ? `<button type="button" id="sl-budget-submit" class="sl-btn sl-btn-sm sl-btn-primary">Save budget</button>
                   ${state.meta.budget !== null ? `<button type="button" class="sl-btn sl-btn-sm" data-action="clear-budget">Clear</button>` : ""}` : ""}
          </div>
        </div>

        <div class="sl-card">
          <h3 class="sl-section-title">${icoStore(15)} Workspace Shops</h3>
          <p class="taro-muted" style="margin:0;font-size:12.5px">Tag items with <code>@Tesco</code> or <code>@Costco</code> in quick-add, or manage saved shops here.</p>
          ${canEdit ? `<div id="sl-shop-form" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  <input class="sl-input" name="shopName" style="max-width:240px" placeholder="Add shop name (e.g. Tesco)" maxlength="36" />
                  <button type="button" id="sl-shop-submit" class="sl-btn sl-btn-sm sl-btn-primary">${icoPlus(14)} Add shop</button>
                </div>` : ""}
          <div class="sl-staple-chips">
            ${shops.length === 0 ? `<span class="taro-muted" style="font-size:12.5px">No shops saved yet.</span>` : shops.map(
        (s) => `
                    <span class="sl-chip" style="padding:4px 9px;font-size:12.5px">
                      ${escapeHtml(s)}
                      ${canEdit && lib.shops.some((ls) => ls.toLowerCase() === s.toLowerCase()) ? `<button type="button" class="sl-btn sl-btn-ghost" style="padding:0 2px;font-size:12px" data-action="remove-shop" data-shop-name="${escapeHtml(s)}" title="Remove shop">&times;</button>` : ""}
                    </span>
                  `
      ).join("")}
          </div>
        </div>

        <div class="sl-card">
          <div class="sl-section-head">
            <h3 class="sl-section-title">${icoSliders(15)} Aisle Walk Order</h3>
            ${canEdit ? `<button type="button" class="sl-btn sl-btn-sm sl-btn-ghost" data-action="reset-aisles">Reset defaults</button>` : ""}
          </div>
          <p class="taro-muted" style="margin:0;font-size:12.5px">Arrange aisles to match how you walk round your supermarket. Shared across all lists in this workspace.</p>
          ${canEdit ? `<div id="sl-aisle-form" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  <input class="sl-input" name="aisleName" style="max-width:240px" placeholder="New custom aisle (e.g. World Foods)" maxlength="48" />
                  <button type="button" id="sl-aisle-submit" class="sl-btn sl-btn-sm sl-btn-primary">${icoPlus(14)} Add aisle</button>
                </div>` : ""}
          <div class="sl-group-list">
            ${lib.aisles.map(
        (a, idx) => `
              <div class="sl-row">
                <div class="sl-row-main">
                  <div class="sl-row-line">
                    <span class="sl-row-name">${escapeHtml(a.name)}</span>
                    ${!a.builtIn ? `<span class="sl-chip">Custom</span>` : ""}
                  </div>
                </div>
                ${canEdit ? `<div class="sl-row-actions">
                        <button type="button" class="sl-btn sl-btn-ghost sl-btn-icon" data-action="move-aisle" data-aisle-id="${escapeHtml(a.id)}" data-dir="-1" ${idx === 0 ? "disabled" : ""} title="Move up">${icoArrowUp(14)}</button>
                        <button type="button" class="sl-btn sl-btn-ghost sl-btn-icon" data-action="move-aisle" data-aisle-id="${escapeHtml(a.id)}" data-dir="1" ${idx === lib.aisles.length - 1 ? "disabled" : ""} title="Move down">${icoArrowDown(14)}</button>
                        ${a.id !== "other" ? `<button type="button" class="sl-btn sl-btn-ghost sl-btn-icon sl-btn-danger" data-action="delete-aisle" data-aisle-id="${escapeHtml(a.id)}" title="Remove aisle">${icoTrash(14)}</button>` : ""}
                      </div>` : ""}
              </div>
            `
      ).join("")}
          </div>
        </div>
      </div>
    `;
    };
    const renderFullView = () => {
      const visible = filteredItems();
      const stats = computeBudgetStats(visible, state.meta.budget);
      const remainingTotalCount = stats.remainingCount + stats.unavailableCount;
      root.innerHTML = `
      <div class="sl-shell ${shopMode ? "sl-shop-active" : ""}">
        <div class="sl-header">
          <div class="sl-header-left">
            <div class="sl-title-row">
              <h2 class="sl-title">${icoCart(18)} ${shopMode ? "Shop Mode" : "Shopping List"}</h2>
              ${!canEdit ? `<span class="sl-chip">Read-only</span>` : ""}
            </div>
            <div class="sl-subtitle">
              <span>${remainingTotalCount} to buy</span>
              <span>·</span>
              <span>${stats.checkedCount} in trolley</span>
              ${stats.pricedCount > 0 ? `<span>·</span><span>${escapeHtml(formatMoney(stats.estimatedTotal, currency))}</span>` : ""}
            </div>
          </div>
          <div class="sl-header-actions">
            ${activeTab === "list" ? `<button type="button" class="sl-btn ${shopMode ? "sl-btn-primary" : ""}" data-action="toggle-shop-mode">
                    ${icoCart(14)} ${shopMode ? "Exit shop mode" : "Shop mode"}
                  </button>` : ""}
          </div>
        </div>

        ${!shopMode ? `
            <div class="sl-tabs" role="tablist">
              <button type="button" class="sl-tab ${activeTab === "list" ? "is-active" : ""}" data-tab="list">
                ${icoList(14)} List <span class="sl-tab-count">${state.items.filter((i) => !i.checked).length}</span>
              </button>
              <button type="button" class="sl-tab ${activeTab === "staples" ? "is-active" : ""}" data-tab="staples">
                ${icoStar(false, 14)} Staples &amp; Bundles <span class="sl-tab-count">${lib.staples.length + lib.bundles.length}</span>
              </button>
              <button type="button" class="sl-tab ${activeTab === "history" ? "is-active" : ""}" data-tab="history">
                ${icoHistory(14)} History <span class="sl-tab-count">${state.trips.length}</span>
              </button>
              <button type="button" class="sl-tab ${activeTab === "aisles" ? "is-active" : ""}" data-tab="aisles">
                ${icoSliders(14)} Aisles &amp; Budget
              </button>
            </div>
          ` : ""}

        ${shopMode || activeTab === "list" ? renderListTab() : activeTab === "staples" ? renderStaplesTab() : activeTab === "history" ? renderHistoryTab() : renderAislesTab()}

        ${shopMode ? `
            <div class="sl-shop-footer">
              <div class="sl-shop-footer-stats">
                <strong>${stats.checkedCount} of ${stats.totalCount} in trolley</strong>
                <span class="taro-muted">${stats.checkedTotal > 0 ? `Trolley: ${escapeHtml(formatMoney(stats.checkedTotal, currency))}` : `${remainingTotalCount} left to pick up`}</span>
              </div>
              <div style="display:flex;gap:8px">
                ${canEdit && stats.checkedCount > 0 ? `<button type="button" class="sl-btn sl-btn-primary" data-action="finish-trip">${icoCheck(14)} Finish trip</button>` : ""}
                <button type="button" class="sl-btn" data-action="toggle-shop-mode">Done</button>
              </div>
            </div>
          ` : ""}
      </div>
    `;
      bindCommonEvents();
      renderQuickPreviewAndSuggestions();
    };
    const bindCommonEvents = () => {
      root.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTab = btn.dataset.tab || "list";
          if (activeTab !== "list") shopMode = false;
          editingItemId = null;
          render();
        });
      });
      root.querySelectorAll("[data-shop-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          shopFilter = btn.dataset.shopFilter || "__all__";
          render();
        });
      });
      const quickInput = root.querySelector("#sl-quick-input");
      const quickSubmit = root.querySelector("#sl-quick-submit");
      if (quickInput) {
        quickInput.addEventListener("input", () => {
          quickDraft = quickInput.value;
          suggestIdx = -1;
          renderQuickPreviewAndSuggestions();
        });
        quickInput.addEventListener("keydown", (ev) => {
          const parsed = parseQuickAddInput(quickDraft, currency);
          const suggestions = parsed.name.length >= 1 ? getAutocompleteSuggestions(parsed.name, lib, 5) : [];
          if (ev.key === "ArrowDown" && suggestions.length > 0) {
            ev.preventDefault();
            suggestIdx = (suggestIdx + 1) % suggestions.length;
            renderQuickPreviewAndSuggestions();
          } else if (ev.key === "ArrowUp" && suggestions.length > 0) {
            ev.preventDefault();
            suggestIdx = suggestIdx <= 0 ? suggestions.length - 1 : suggestIdx - 1;
            renderQuickPreviewAndSuggestions();
          } else if (ev.key === "Escape") {
            suggestIdx = -1;
            const host = root.querySelector("#sl-suggest-host");
            if (host) host.innerHTML = "";
          } else if (ev.key === "Enter") {
            ev.preventDefault();
            if (suggestIdx >= 0 && suggestions[suggestIdx]) {
              void handleQuickAddSubmit(quickDraft, suggestions[suggestIdx]);
            } else {
              void handleQuickAddSubmit(quickInput.value);
            }
          }
        });
        quickInput.addEventListener("blur", () => {
          setTimeout(() => {
            const host = root.querySelector("#sl-suggest-host");
            if (host) host.innerHTML = "";
          }, 120);
        });
      }
      quickSubmit?.addEventListener("click", () => {
        void handleQuickAddSubmit(quickInput ? quickInput.value : quickDraft);
      });
      if (shopMode && canEdit) {
        root.querySelectorAll(".sl-row[data-row-id]").forEach((row) => {
          row.addEventListener("click", (ev) => {
            const target = ev.target;
            if (target?.closest('button[data-action="toggle-unavail"]')) return;
            const id = row.dataset.rowId;
            if (id) void handleToggleChecked(id);
          });
        });
      }
      root.querySelectorAll("[data-action]").forEach((btn) => {
        btn.addEventListener("click", async (ev) => {
          const action = btn.dataset.action;
          const id = btn.dataset.id || "";
          if (shopMode && action === "toggle") {
            return;
          }
          ev.stopPropagation();
          if (action === "toggle-shop-mode") {
            shopMode = !shopMode;
            editingItemId = null;
            checkedExpanded = false;
            render();
            return;
          }
          if (action === "toggle-checked-drawer") {
            checkedExpanded = !checkedExpanded;
            render();
            return;
          }
          if (action === "toggle" && id) {
            await handleToggleChecked(id);
            return;
          }
          if (action === "toggle-unavail" && id) {
            await handleToggleUnavailable(id);
            return;
          }
          if (action === "edit" && id) {
            editingItemId = editingItemId === id ? null : id;
            render();
            return;
          }
          if (action === "cancel-edit") {
            editingItemId = null;
            render();
            return;
          }
          if (action === "save-edit" && id) {
            const editor = root.querySelector(`[data-editor-id="${CSS.escape(id)}"]`);
            if (!editor) return;
            const nameVal = editor.querySelector('[name="name"]')?.value.trim() || "";
            if (!nameVal) {
              await taro2.ui.toast("Item name cannot be empty.", "error");
              return;
            }
            const qtyVal = editor.querySelector('[name="qty"]')?.value.trim() || "";
            const aisleVal = editor.querySelector('[name="aisleId"]')?.value || "other";
            const shopValRaw = editor.querySelector('[name="shop"]')?.value.trim() || "";
            const priceRaw = editor.querySelector('[name="price"]')?.value.trim() || "";
            const noteVal = editor.querySelector('[name="note"]')?.value.trim() || "";
            const priceNum = priceRaw === "" ? null : Number(priceRaw);
            const safePrice = priceNum !== null && Number.isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum * 100) / 100 : null;
            const shopVal = shopValRaw ? await ensureShopKnown(taro2, lib, shopValRaw) : "";
            const updated = await updateShoppingItem(
              adapter,
              state,
              id,
              (it) => ({
                ...it,
                name: nameVal.slice(0, 120),
                qty: qtyVal.slice(0, 24),
                aisleId: aisleVal,
                shop: shopVal,
                price: safePrice,
                note: noteVal.slice(0, 140)
              }),
              currency
            );
            if (updated) {
              state = { ...state, items: state.items.map((i) => i.id === id ? updated : i) };
              editingItemId = null;
              await recordLearnedItems(taro2, lib, [
                { name: updated.name, aisleId: updated.aisleId, price: updated.price, qty: updated.qty, shop: updated.shop }
              ]).catch(() => {
              });
              render();
            }
            return;
          }
          if (action === "delete" && id) {
            await handleDeleteItem(id);
            return;
          }
          if (action === "staple" && id) {
            const item = state.items.find((i) => i.id === id);
            if (!item) return;
            const res = await toggleStapleForItem(taro2, lib, item);
            await taro2.ui.toast(
              res.isStaple ? `Saved "${item.name}" to workspace staples.` : `Removed "${item.name}" from staples.`,
              "info"
            );
            render();
            return;
          }
          if (action === "finish-trip") {
            await handleFinishTrip();
            return;
          }
          if (action === "clear-checked") {
            await handleClearChecked();
            return;
          }
          if (action === "toggle-staple-form") {
            showStapleForm = !showStapleForm;
            render();
            return;
          }
          if (action === "add-staple-to-list") {
            const st = lib.staples.find((s) => s.id === btn.dataset.stapleId);
            if (!st) return;
            const res = await addItemsToList(adapter, state, lib, [st], currency, { mergeDuplicates: true });
            state = { ...state, items: res.nextItems };
            await taro2.ui.toast(res.merged > 0 ? `Updated ${st.name} on list.` : `Added ${st.name} to list.`, "success");
            render();
            return;
          }
          if (action === "delete-staple") {
            const stId = btn.dataset.stapleId;
            lib.staples = await saveStaples(taro2, lib.staples.filter((s) => s.id !== stId), lib.aisles);
            render();
            return;
          }
          if (action === "new-bundle") {
            showBundleForm = true;
            editingBundleId = null;
            render();
            return;
          }
          if (action === "cancel-bundle") {
            showBundleForm = false;
            editingBundleId = null;
            render();
            return;
          }
          if (action === "edit-bundle") {
            editingBundleId = btn.dataset.bundleId || null;
            showBundleForm = false;
            render();
            return;
          }
          if (action === "delete-bundle") {
            const bId = btn.dataset.bundleId;
            lib.bundles = await saveBundles(taro2, lib.bundles.filter((b) => b.id !== bId), lib.aisles);
            if (editingBundleId === bId) editingBundleId = null;
            render();
            return;
          }
          if (action === "apply-bundle") {
            const bundle = lib.bundles.find((b) => b.id === btn.dataset.bundleId);
            if (!bundle || bundle.items.length === 0) return;
            const res = await addItemsToList(adapter, state, lib, bundle.items, currency, { mergeDuplicates: true });
            state = { ...state, items: res.nextItems };
            const parts = [];
            if (res.added > 0) parts.push(`${res.added} added`);
            if (res.merged > 0) parts.push(`${res.merged} merged`);
            await taro2.ui.toast(`Bundle "${bundle.name}": ${parts.join(", ") || "nothing added"}.`, "success");
            activeTab = "list";
            render();
            return;
          }
          if (action === "bundle-from-list") {
            const sourceItems = state.items.filter((i) => !i.checked);
            const pick = sourceItems.length > 0 ? sourceItems : state.items;
            if (pick.length === 0) return;
            const newBundle = {
              id: makeId("bnd"),
              name: `Saved list (${(/* @__PURE__ */ new Date()).toLocaleDateString("en-GB", { day: "numeric", month: "short" })})`,
              items: pick.map((it) => ({
                name: it.name,
                qty: it.qty,
                aisleId: it.aisleId,
                shop: it.shop,
                price: it.price,
                note: it.note
              }))
            };
            lib.bundles = await saveBundles(taro2, [newBundle, ...lib.bundles], lib.aisles);
            editingBundleId = newBundle.id;
            await taro2.ui.toast(`Saved ${pick.length} items as a bundle. Rename it if you like.`, "success");
            render();
            return;
          }
          if (action === "toggle-trip") {
            const tripId = btn.dataset.tripId || "";
            if (expandedTripIds.has(tripId)) expandedTripIds.delete(tripId);
            else expandedTripIds.add(tripId);
            render();
            return;
          }
          if (action === "readd-trip") {
            const trip = state.trips.find((t) => t.id === btn.dataset.tripId);
            if (!trip) return;
            const res = await addItemsToList(adapter, state, lib, trip.items, currency, { mergeDuplicates: true });
            state = { ...state, items: res.nextItems };
            await taro2.ui.toast(`Added ${res.added + res.merged} item${res.added + res.merged === 1 ? "" : "s"} back to your list.`, "success");
            activeTab = "list";
            render();
            return;
          }
          if (action === "readd-trip-item") {
            const trip = state.trips.find((t) => t.id === btn.dataset.tripId);
            const idx = Number(btn.dataset.itemIdx);
            const item = trip?.items[idx];
            if (!item) return;
            const res = await addItemsToList(adapter, state, lib, [item], currency, { mergeDuplicates: true });
            state = { ...state, items: res.nextItems };
            await taro2.ui.toast(`Added ${item.name} to list.`, "success");
            render();
            return;
          }
          if (action === "delete-trip") {
            const tripId = btn.dataset.tripId || "";
            await deleteTripRecord(adapter, state, tripId);
            state = { ...state, trips: state.trips.filter((t) => t.id !== tripId) };
            render();
            return;
          }
          if (action === "clear-budget") {
            await setListBudget(adapter, state, null, currency);
            state = { ...state, meta: { ...state.meta, budget: null } };
            await taro2.ui.toast("Cleared trip budget.", "info");
            render();
            return;
          }
          if (action === "remove-shop") {
            const shopName = btn.dataset.shopName || "";
            lib.shops = await saveShops(taro2, lib.shops.filter((s) => s.toLowerCase() !== shopName.toLowerCase()));
            if (shopFilter.toLowerCase() === shopName.toLowerCase()) shopFilter = "__all__";
            render();
            return;
          }
          if (action === "move-aisle") {
            const aisleId = btn.dataset.aisleId || "";
            const dir = Number(btn.dataset.dir || 0);
            const idx = lib.aisles.findIndex((a) => a.id === aisleId);
            const targetIdx = idx + dir;
            if (idx < 0 || targetIdx < 0 || targetIdx >= lib.aisles.length) return;
            const copy = lib.aisles.map((a) => ({ ...a }));
            const [moved] = copy.splice(idx, 1);
            copy.splice(targetIdx, 0, moved);
            lib.aisles = await saveAisles(taro2, copy.map((a, i) => ({ ...a, order: i })));
            render();
            return;
          }
          if (action === "delete-aisle") {
            const aisleId = btn.dataset.aisleId || "";
            if (aisleId === "other") return;
            lib.aisles = await saveAisles(
              taro2,
              lib.aisles.filter((a) => a.id !== aisleId).map((a, i) => ({ ...a, order: i }))
            );
            render();
            return;
          }
          if (action === "reset-aisles") {
            lib.aisles = await saveAisles(taro2, DEFAULT_AISLES.map((a) => ({ ...a })));
            await taro2.ui.toast("Reset aisle walk order to defaults.", "info");
            render();
          }
        });
      });
      const stapleBox = root.querySelector("#sl-staple-form");
      const submitStaple = async () => {
        if (!stapleBox) return;
        const rawText = stapleBox.querySelector('[name="stapleText"]')?.value || "";
        const chosenAisle = stapleBox.querySelector('[name="stapleAisle"]')?.value || "";
        const parsed = parseQuickAddInput(rawText, currency);
        if (!parsed.name) {
          await taro2.ui.toast("Enter an item name for the staple.", "error");
          return;
        }
        const shop = parsed.shop ? await ensureShopKnown(taro2, lib, parsed.shop) : "";
        const aisleId = chosenAisle || inferAisleId(parsed.name, lib.aisles, lib.memory, lib.staples);
        const nextStaple = {
          id: makeId("st"),
          name: parsed.name,
          qty: parsed.qty,
          aisleId,
          shop,
          price: parsed.price,
          note: parsed.note
        };
        const filtered = lib.staples.filter((s) => normaliseNameKey(s.name) !== normaliseNameKey(parsed.name));
        lib.staples = await saveStaples(taro2, [...filtered, nextStaple], lib.aisles);
        showStapleForm = false;
        await taro2.ui.toast(`Saved "${parsed.name}" to workspace staples.`, "success");
        render();
      };
      root.querySelector("#sl-staple-submit")?.addEventListener("click", () => void submitStaple());
      stapleBox?.querySelector('[name="stapleText"]')?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void submitStaple();
        }
      });
      const bundleBox = root.querySelector("#sl-bundle-form");
      const submitBundle = async () => {
        if (!bundleBox) return;
        const nameVal = bundleBox.querySelector('[name="bundleName"]')?.value.trim() || "";
        const rawLines = bundleBox.querySelector('[name="bundleItems"]')?.value || "";
        if (!nameVal) {
          await taro2.ui.toast("Enter a name for the bundle.", "error");
          return;
        }
        const lines = rawLines.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const entries = [];
        for (const line of lines) {
          const parsed = parseQuickAddInput(line, currency);
          if (!parsed.name) continue;
          const shop = parsed.shop ? await ensureShopKnown(taro2, lib, parsed.shop) : "";
          entries.push({
            name: parsed.name,
            qty: parsed.qty,
            aisleId: inferAisleId(parsed.name, lib.aisles, lib.memory, lib.staples),
            shop,
            price: parsed.price,
            note: parsed.note
          });
        }
        if (entries.length === 0) {
          await taro2.ui.toast("Add at least one item to the bundle.", "error");
          return;
        }
        if (editingBundleId) {
          lib.bundles = await saveBundles(
            taro2,
            lib.bundles.map((b) => b.id === editingBundleId ? { ...b, name: nameVal.slice(0, 64), items: entries } : b),
            lib.aisles
          );
        } else {
          lib.bundles = await saveBundles(
            taro2,
            [{ id: makeId("bnd"), name: nameVal.slice(0, 64), items: entries }, ...lib.bundles],
            lib.aisles
          );
        }
        showBundleForm = false;
        editingBundleId = null;
        await taro2.ui.toast(`Saved bundle "${nameVal}".`, "success");
        render();
      };
      root.querySelector("#sl-bundle-submit")?.addEventListener("click", () => void submitBundle());
      const budgetBox = root.querySelector("#sl-budget-form");
      const submitBudget = async () => {
        if (!budgetBox) return;
        const raw = budgetBox.querySelector('[name="budget"]')?.value.trim() || "";
        const val = raw === "" ? null : Number(raw);
        await setListBudget(adapter, state, val, currency);
        state = {
          ...state,
          meta: {
            ...state.meta,
            budget: val !== null && Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : null
          }
        };
        await taro2.ui.toast(state.meta.budget !== null ? `Budget set to ${formatMoney(state.meta.budget, currency)}.` : "Budget cleared.", "success");
        render();
      };
      root.querySelector("#sl-budget-submit")?.addEventListener("click", () => void submitBudget());
      budgetBox?.querySelector('[name="budget"]')?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void submitBudget();
        }
      });
      const shopBox = root.querySelector("#sl-shop-form");
      const submitShop = async () => {
        if (!shopBox) return;
        const inp = shopBox.querySelector('[name="shopName"]');
        const val = inp?.value.trim() || "";
        if (!val) return;
        await ensureShopKnown(taro2, lib, val);
        render();
      };
      root.querySelector("#sl-shop-submit")?.addEventListener("click", () => void submitShop());
      shopBox?.querySelector('[name="shopName"]')?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void submitShop();
        }
      });
      const aisleBox = root.querySelector("#sl-aisle-form");
      const submitAisle = async () => {
        if (!aisleBox) return;
        const inp = aisleBox.querySelector('[name="aisleName"]');
        const val = inp?.value.trim().slice(0, 48) || "";
        if (!val) return;
        const newAisle = {
          id: makeId("aisle"),
          name: val,
          order: Math.max(0, lib.aisles.length - 1),
          builtIn: false
        };
        const otherIdx = lib.aisles.findIndex((a) => a.id === "other");
        const next = [...lib.aisles];
        if (otherIdx >= 0) next.splice(otherIdx, 0, newAisle);
        else next.push(newAisle);
        lib.aisles = await saveAisles(taro2, next.map((a, i) => ({ ...a, order: i })));
        render();
      };
      root.querySelector("#sl-aisle-submit")?.addEventListener("click", () => void submitAisle());
      aisleBox?.querySelector('[name="aisleName"]')?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void submitAisle();
        }
      });
    };
    const render = () => {
      if (unmounted) return;
      if (embedded) renderEmbeddedView();
      else renderFullView();
    };
    const unsubItem = taro2.item.onDataChange((rawData) => {
      if (unmounted) return;
      state = parseListState(rawData, lib.aisles);
      const activeEl = document.activeElement;
      const wasQuickInput = activeEl?.id === "sl-quick-input";
      const selStart = wasQuickInput ? activeEl.selectionStart : null;
      const selEnd = wasQuickInput ? activeEl.selectionEnd : null;
      render();
      if (wasQuickInput) {
        const nextInput = root.querySelector("#sl-quick-input");
        if (nextInput) {
          nextInput.focus();
          if (selStart !== null && selEnd !== null) {
            try {
              nextInput.setSelectionRange(selStart, selEnd);
            } catch {
            }
          }
        }
      }
    });
    const unsubStorage = taro2.storage.onChange(async ({ scope }) => {
      if (unmounted || scope !== "workspace") return;
      lib = await loadWorkspaceLibrary(taro2);
      state = parseListState(await adapter.getData().catch(() => ({})), lib.aisles);
      render();
    });
    const unsubConfig = taro2.config.onChange(async ({ scope }) => {
      if (unmounted || scope !== "workspace") return;
      wsConfig = await taro2.config.getWorkspace().catch(() => ({}));
      currency = resolveCurrencySymbol(wsConfig);
      render();
    });
    rootAny[CLEANUP_KEY] = () => {
      unmounted = true;
      unsubItem();
      unsubStorage();
      unsubConfig();
    };
    render();
  }

  // plugins/shopping/src/widgetView.ts
  var CLEANUP_KEY2 = "__slWidgetCleanup";
  var WIDGET_MAX_VISIBLE = 12;
  async function mountShoppingWidgetView(root, taro2) {
    const rootAny = root;
    rootAny[CLEANUP_KEY2]?.();
    const canEdit = Boolean(taro2.context.canEdit);
    let unmounted = false;
    let lists = [];
    let selectedListId = "";
    let shopFilter = "__all__";
    let quickDraft = "";
    let wsConfig = await taro2.config.getWorkspace().catch(() => ({}));
    let currency = resolveCurrencySymbol(wsConfig);
    let lib = await loadWorkspaceLibrary(taro2);
    let state = { items: [], trips: [], meta: { budget: null, defaultShop: "" } };
    const updateHeight = () => {
      if (unmounted) return;
      requestAnimationFrame(() => {
        if (!unmounted) {
          taro2.ui.setHeight(Math.max(180, Math.min(620, root.scrollHeight + 12)));
        }
      });
    };
    const loadActiveList = async () => {
      lists = await taro2.workspace.listItems({ kind: PLUGIN_LIST_KIND }).catch(() => []);
      const defaultFromCfg = typeof wsConfig.default_list === "string" ? wsConfig.default_list : "";
      if (selectedListId && lists.some((l) => l.id === selectedListId)) {
      } else if (defaultFromCfg && lists.some((l) => l.id === defaultFromCfg)) {
        selectedListId = defaultFromCfg;
      } else {
        selectedListId = lists[0]?.id || "";
      }
      if (selectedListId) {
        const raw = await taro2.workspace.pluginItems.getData(selectedListId).catch(() => ({}));
        state = parseListState(raw, lib.aisles);
      } else {
        state = { items: [], trips: [], meta: { budget: null, defaultShop: "" } };
      }
    };
    const refreshAll = async () => {
      if (unmounted) return;
      wsConfig = await taro2.config.getWorkspace().catch(() => ({}));
      currency = resolveCurrencySymbol(wsConfig);
      lib = await loadWorkspaceLibrary(taro2);
      await loadActiveList();
      render();
    };
    const render = () => {
      if (unmounted) return;
      if (!selectedListId) {
        root.innerHTML = `
        <div class="sl-widget">
          <div class="sl-empty">
            <div>${icoCart(20)}</div>
            <div>No Shopping List in this workspace yet.</div>
            ${canEdit ? `<button type="button" class="sl-btn sl-btn-sm sl-btn-primary" id="sl-widget-create">${icoPlus(14)} Create Shopping List</button>` : ""}
          </div>
        </div>
      `;
        root.querySelector("#sl-widget-create")?.addEventListener("click", async () => {
          const created = await taro2.workspace.createItem({ kind: "list", title: "Shopping List" });
          selectedListId = created.id;
          await loadActiveList();
          render();
        });
        updateHeight();
        return;
      }
      const activeMeta = lists.find((l) => l.id === selectedListId);
      const shops = Array.from(
        new Set([...lib.shops, ...state.items.map((i) => i.shop)].map((s) => s.trim()).filter(Boolean))
      );
      const visibleAll = state.items.filter((it) => {
        if (shopFilter === "__all__") return true;
        if (shopFilter === "__any__") return !it.shop;
        return it.shop.toLowerCase() === shopFilter.toLowerCase();
      });
      const stats = computeBudgetStats(visibleAll, state.meta.budget);
      const aisleOrder = new Map(lib.aisles.map((a, idx) => [a.id, idx]));
      const aisleNames = new Map(lib.aisles.map((a) => [a.id, a.name]));
      const toBuy = visibleAll.filter((i) => !i.checked).sort((a, b) => {
        if (a.unavailable !== b.unavailable) return a.unavailable ? 1 : -1;
        const ao = aisleOrder.get(a.aisleId) ?? 999;
        const bo = aisleOrder.get(b.aisleId) ?? 999;
        return ao - bo || a.name.localeCompare(b.name);
      });
      const shown = toBuy.slice(0, WIDGET_MAX_VISIBLE);
      const overflow = Math.max(0, toBuy.length - shown.length);
      root.innerHTML = `
      <div class="sl-widget">
        <div class="sl-widget-head">
          <div class="sl-widget-title-wrap">
            ${lists.length > 1 ? `<select id="sl-widget-list-select" class="sl-select" style="padding:4px 8px;font-size:13px;font-weight:600">
                    ${lists.map((l) => `<option value="${escapeHtml(l.id)}" ${l.id === selectedListId ? "selected" : ""}>${escapeHtml(l.title || "Shopping List")}</option>`).join("")}
                  </select>` : `<strong style="display:inline-flex;align-items:center;gap:6px;font-size:14px">${icoCart(15)} ${escapeHtml(activeMeta?.title || "Shopping List")}</strong>`}
            <span class="taro-muted" style="font-size:12px">
              ${toBuy.length} to buy${stats.pricedCount > 0 ? ` · ${escapeHtml(formatMoney(stats.estimatedTotal, currency))}` : ""}
            </span>
          </div>
          <button type="button" class="sl-btn sl-btn-sm sl-btn-ghost" id="sl-widget-open">
            Open ${icoExternal(13)}
          </button>
        </div>

        ${canEdit ? `<div id="sl-widget-form" class="sl-quickadd-row">
                <input id="sl-widget-input" class="sl-input" style="padding:6px 10px" placeholder="Quick add (e.g. 2L milk @Tesco)" value="${escapeHtml(quickDraft)}" autocomplete="off" />
                <button type="button" id="sl-widget-submit" class="sl-btn sl-btn-sm sl-btn-primary">${icoPlus(14)} Add</button>
              </div>` : ""}

        ${shops.length > 0 ? `<div class="sl-pills">
                <button type="button" class="sl-pill ${shopFilter === "__all__" ? "is-active" : ""}" data-w-shop="__all__">All</button>
                ${shops.map(
        (s) => `<button type="button" class="sl-pill ${shopFilter.toLowerCase() === s.toLowerCase() ? "is-active" : ""}" data-w-shop="${escapeHtml(s)}">${escapeHtml(s)}</button>`
      ).join("")}
              </div>` : ""}

        ${shown.length === 0 ? `<div class="sl-empty" style="padding:14px">
                ${stats.checkedCount > 0 ? `All ${stats.checkedCount} item${stats.checkedCount === 1 ? "" : "s"} ticked off.` : "Nothing on the list right now."}
              </div>` : `<div class="sl-widget-rows">
                ${shown.map(
        (it) => `
                  <div class="sl-row ${it.unavailable ? "is-unavailable" : ""}">
                    <button type="button" class="sl-check" data-w-toggle="${escapeHtml(it.id)}" aria-label="Tick off item" ${!canEdit ? "disabled" : ""}></button>
                    <div class="sl-row-main">
                      <div class="sl-row-line">
                        <span class="sl-row-name">${escapeHtml(it.name)}</span>
                        ${it.qty ? `<span class="sl-chip sl-chip-qty">${escapeHtml(it.qty)}</span>` : ""}
                        ${it.unavailable ? `<span class="sl-chip sl-chip-warn">Out of stock</span>` : ""}
                        <span class="sl-chip">${escapeHtml(aisleNames.get(it.aisleId) || "Other")}</span>
                        ${it.shop && shopFilter === "__all__" ? `<span class="sl-chip">@${escapeHtml(it.shop)}</span>` : ""}
                        ${it.price !== null ? `<span class="sl-chip sl-chip-price">${escapeHtml(formatMoney(it.price, currency))}</span>` : ""}
                      </div>
                    </div>
                  </div>
                `
      ).join("")}
              </div>`}

        ${overflow > 0 || stats.checkedCount > 0 ? `<div class="sl-widget-footer">
                <span>${overflow > 0 ? `+${overflow} more item${overflow === 1 ? "" : "s"}` : `${stats.checkedCount} in trolley`}</span>
                ${stats.checkedCount > 0 ? `<span style="display:inline-flex;align-items:center;gap:4px">${icoCheck(13)} ${stats.checkedCount} ticked</span>` : ""}
              </div>` : ""}
      </div>
    `;
      root.querySelector("#sl-widget-list-select")?.addEventListener("change", async (ev) => {
        selectedListId = ev.target.value;
        await loadActiveList();
        render();
      });
      root.querySelector("#sl-widget-open")?.addEventListener("click", () => {
        if (selectedListId) void taro2.ui.openItem(selectedListId);
      });
      root.querySelectorAll("[data-w-shop]").forEach((btn) => {
        btn.addEventListener("click", () => {
          shopFilter = btn.dataset.wShop || "__all__";
          render();
        });
      });
      const wInput = root.querySelector("#sl-widget-input");
      const submitWidgetQuickAdd = async () => {
        if (!canEdit || !selectedListId) return;
        const parsed = parseQuickAddInput(wInput ? wInput.value : quickDraft, currency);
        if (!parsed.name) return;
        const chosenShop = parsed.shop || (shopFilter !== "__all__" && shopFilter !== "__any__" ? shopFilter : "");
        if (chosenShop) await ensureShopKnown(taro2, lib, chosenShop);
        const aisleId = inferAisleId(parsed.name, lib.aisles, lib.memory, lib.staples);
        const adapter = createWorkspaceItemAdapter(taro2, selectedListId);
        const res = await addItemsToList(
          adapter,
          state,
          lib,
          [{ name: parsed.name, qty: parsed.qty, aisleId, shop: chosenShop, price: parsed.price, note: parsed.note }],
          currency,
          { mergeDuplicates: true }
        );
        if (res.skippedCap > 0) {
          await taro2.ui.toast("List is full (220 items). Finish a trip first.", "error");
          return;
        }
        state = { ...state, items: res.nextItems };
        quickDraft = "";
        await recordLearnedItems(taro2, lib, [
          { name: parsed.name, aisleId, price: parsed.price, qty: parsed.qty, shop: chosenShop }
        ]).catch(() => {
        });
        render();
        root.querySelector("#sl-widget-input")?.focus();
      };
      wInput?.addEventListener("input", () => {
        quickDraft = wInput.value;
      });
      wInput?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void submitWidgetQuickAdd();
        }
      });
      root.querySelector("#sl-widget-submit")?.addEventListener("click", () => {
        void submitWidgetQuickAdd();
      });
      root.querySelectorAll("[data-w-toggle]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!canEdit || !selectedListId) return;
          const itemId = btn.dataset.wToggle || "";
          const adapter = createWorkspaceItemAdapter(taro2, selectedListId);
          const updated = await updateShoppingItem(
            adapter,
            state,
            itemId,
            (it) => ({ ...it, checked: !it.checked, unavailable: false }),
            currency
          );
          if (updated) {
            state = { ...state, items: state.items.map((i) => i.id === itemId ? updated : i) };
            render();
          }
        });
      });
      updateHeight();
    };
    const unsubStorage = taro2.storage.onChange(async ({ scope }) => {
      if (unmounted || scope !== "workspace") return;
      await refreshAll();
    });
    const unsubConfig = taro2.config.onChange(async ({ scope }) => {
      if (unmounted || scope !== "workspace") return;
      await refreshAll();
    });
    rootAny[CLEANUP_KEY2] = () => {
      unmounted = true;
      unsubStorage();
      unsubConfig();
    };
    await loadActiveList();
    render();
  }

  // plugins/shopping/src/index.ts
  var taro = window.taro;
  taro.register.onCommand("new_shopping_list", async () => {
    const created = await taro.workspace.createItem({ kind: "list", title: "Shopping List" });
    await taro.ui.openItem(created.id);
    return created;
  });
  taro.register.onCommand("open_active_list", async () => {
    const wsCfg = await taro.config.getWorkspace().catch(() => ({}));
    const lists = await taro.workspace.listItems({ kind: PLUGIN_LIST_KIND }).catch(() => []);
    const defaultId = typeof wsCfg.default_list === "string" ? wsCfg.default_list : "";
    const target = lists.find((l) => l.id === defaultId) || lists[0];
    if (target) {
      await taro.ui.openItem(target.id);
      return target;
    }
    const created = await taro.workspace.createItem({ kind: "list", title: "Shopping List" });
    await taro.ui.openItem(created.id);
    return created;
  });
  taro.register.onRender(async ({ root, context }) => {
    if (context.mode === "widget") {
      await mountShoppingWidgetView(root, taro);
      return;
    }
    if (context.mode === "item") {
      await mountShoppingListView(root, context, taro);
    }
  });
})();
