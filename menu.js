// menu.js - данные меню и поиск по ним.
// Без зависимостей. Наружу отдаются только замороженные объекты через функции.
//
// Как редактировать меню: правьте массивы CATEGORIES и ITEMS ниже.
//   id      - уникальный, латиницей, не меняйте у существующих (по нему живёт корзина);
//   desc    - описание (взято из меню izi на 2ГИС);
//   photo   - путь к WebP 640×480 (4:3), null = заглушка-эмодзи.
//             Фото вырезаны из постеров меню izi в 2ГИС; свои снимки кладите в img/ с тем же именем;
//   badges  - 'hit' | 'spicy' | 'new';
//   variants - [{ id, label, price }] если у блюда есть размеры/объёмы.

const CATEGORIES = [
  // Порядок здесь = порядок на сайте (перед ними всегда идут «Хиты»).
  { id: 'pizza', title: 'Пицца 33 см', emoji: '🍕' },
  { id: 'cold-rolls', title: 'Холодные роллы', emoji: '🍣' },
  { id: 'baked-rolls', title: 'Запечённые роллы', emoji: '🍱' },
  { id: 'envelopes', title: 'Конверты', emoji: '🌯' },
  { id: 'wings', title: 'Крылышки', emoji: '🍗' },
  { id: 'hot', title: 'Горячее', emoji: '🍛' },
  { id: 'soups', title: 'Супы', emoji: '🍜' },
  { id: 'snacks', title: 'Салаты и закуски', emoji: '🍟' },
  { id: 'drinks', title: 'Напитки', emoji: '🥤' },
  // Соусов в меню пока нет. Когда появятся - раскомментируйте и добавьте позиции:
  // { id: 'sauces', title: 'Соусы', emoji: '🥫' },
];

const wingSizes = (base) => [
  { id: '6', label: '6 шт', price: 349 },
  { id: '12', label: '12 шт', price: 649 },
  { id: '24', label: '24 шт', price: 1249 },
].map((v) => ({ ...v, id: `${base}-${v.id}` }));

const sodaSizes = (base) => [
  { id: `${base}-03`, label: '0,3 л', price: 125 },
  { id: `${base}-1`, label: '1 л', price: 239 },
];

const ITEMS = [
  // Салаты и закуски
  { id: 'bites', cat: 'snacks', photo: 'img/bites.webp', title: 'Байтсы 12 шт', desc: 'Нежные кусочки куриного филе в золотистой хрустящей панировке.', price: 469, badges: ['hit'] },
  { id: 'nuggets', cat: 'snacks', photo: 'img/nuggets.webp', title: 'Наггетсы 6 шт', desc: 'Аппетитные куриные наггетсы с хрустящей корочкой.', price: 299 },
  { id: 'fries', cat: 'snacks', photo: 'img/fries.webp', title: 'Картофель фри 100 г', desc: 'Золотистый картофель с хрустящей корочкой и нежной серединкой.', price: 199 },
  { id: 'caesar', cat: 'snacks', photo: 'img/caesar.webp', title: 'Цезарь с курицей', desc: 'Свежие листья салата, нежная курица, томаты черри, хрустящие сухарики, пармезан и соус Цезарь.', price: 449 },

  // Пицца
  { id: 'pizza-hawaii', cat: 'pizza', photo: 'img/pizza-hawaii.webp', title: 'Гавайская', desc: 'Нежная курица, сочные ананасы, болгарский перец, белый соус и моцарелла.', price: 789 },
  { id: 'pizza-pepperoni', cat: 'pizza', photo: 'img/pizza-pepperoni.webp', title: 'Пепперони', desc: 'Пикантная пепперони, томатный соус и тягучая моцарелла.', price: 789, badges: ['hit'] },
  { id: 'pizza-cheese', cat: 'pizza', photo: 'img/pizza-cheese.webp', title: 'Сырная', desc: 'Нежный сырный соус, тягучая моцарелла и ароматный пармезан.', price: 769 },
  { id: 'pizza-signature', cat: 'pizza', title: 'Фирменная', desc: 'Сочная курочка, тягучая моцарелла, ароматный пармезан, сладкий перец и красный лук. Нежная сливочная основа и пикантный горчичный соус - наше фирменное сочетание.', price: 789 },

  // Холодные роллы
  { id: 'hoso-cucumber', cat: 'cold-rolls', photo: 'img/hoso-cucumber.webp', title: 'Хосомаки с огурцом', desc: 'Лёгкие классические роллы со свежим хрустящим огурцом.', price: 189 },
  { id: 'hoso-salmon', cat: 'cold-rolls', photo: 'img/hoso-salmon.webp', title: 'Хосомаки с сёмгой', desc: 'Классические мини-роллы с нежной сёмгой.', price: 249 },
  { id: 'roll-caesar', cat: 'cold-rolls', title: 'Цезарь ролл', desc: 'Сочная курочка, свежие томаты, хрустящий лист салата и нежный соус Цезарь. Любимый вкус классического салата в необычном исполнении.', price: 399 },
  { id: 'roll-chicken', cat: 'cold-rolls', title: 'Чикен ролл', desc: 'Сочная курочка, хрустящий свежий огурец и нежный творожный сыр. Лёгкое и сливочное сочетание вкусов.', price: 379 },
  { id: 'roll-philadelphia', cat: 'cold-rolls', photo: 'img/roll-philadelphia.webp', title: 'Филадельфия классическая', desc: 'Нежная сёмга, сливочный творожный сыр и свежий огурец.', price: 599, badges: ['hit'] },

  // Запечённые роллы
  { id: 'baked-chicken', cat: 'baked-rolls', photo: 'img/baked-chicken.webp', title: 'Запечённый с курицей', desc: 'Курица, сливочный сыр и свежий огурец под золотистой сырной шапочкой.', price: 469 },
  { id: 'baked-salmon', cat: 'baked-rolls', photo: 'img/baked-salmon.webp', title: 'Запечённый с сёмгой', desc: 'Нежная сёмга, сливочный сыр и огурец под аппетитной запечённой сырной шапочкой.', price: 579 },

  // Конверты
  { id: 'envelope-salmon', cat: 'envelopes', photo: 'img/envelope-salmon.webp', title: 'Конверт с сёмгой', desc: 'Сёмга, сливочный сыр, рис и свежий огурец в хрустящей золотистой панировке.', price: 529, badges: ['new'] },
  { id: 'envelope-chicken', cat: 'envelopes', photo: 'img/envelope-chicken.webp', title: 'Конверт с курицей', desc: 'Нежная курица, сливочный сыр, рис и огурец в хрустящей золотистой панировке.', price: 448, badges: ['new'] },

  // Горячее
  { id: 'sweet-sour', cat: 'hot', photo: 'img/sweet-sour.webp', title: 'Курица в кисло-сладком соусе с рисом', desc: 'Аппетитные кусочки курицы в кисло-сладком соусе с гарниром из риса.', price: 599 },
  { id: 'fries-chicken', cat: 'hot', photo: 'img/fries-chicken.webp', title: 'Фри с хрустящей курицей и сырным соусом', desc: 'Золотистый картофель фри, хрустящие кусочки куриного филе и нежный сырный соус.', price: 439 },
  { id: 'udon', cat: 'hot', photo: 'img/udon.webp', title: 'Удон с курицей', desc: 'Пшеничная лапша с курицей и овощами в ароматном соусе терияки.', price: 399 },
  { id: 'rice-chicken', cat: 'hot', photo: 'img/rice-chicken.webp', title: 'Рис с курицей', desc: 'Рис с нежной курицей, овощами и насыщенным соусом.', price: 375 },

  // Супы
  { id: 'tom-yum', cat: 'soups', photo: 'img/tom-yum.webp', title: 'Том ям с курицей', desc: 'Ароматный тайский суп с нежной курицей, грибами и томатами черри на кокосовом молоке. Насыщенный остро-кислый вкус с нотками лемонграсса и имбиря. Подаётся с рисом.', price: 569, badges: ['hit', 'spicy'] },
  { id: 'ramen', cat: 'soups', photo: 'img/ramen.webp', title: 'Рамен с курицей', desc: 'Ароматный куриный бульон, пшеничная лапша, нежное куриное филе, томаты черри и половинка варёного яйца. Сытный суп в азиатском стиле.', price: 399 },

  // Крылышки
  { id: 'wings-bbq', cat: 'wings', photo: 'img/wings-bbq.webp', title: 'Крылышки барбекю', desc: 'Сочные куриные крылышки в насыщенном соусе барбекю с дымными нотками.', price: 349, variants: wingSizes('wings-bbq'), badges: ['hit'] },
  { id: 'wings-spicy', cat: 'wings', photo: 'img/wings-spicy.webp', title: 'Крылышки в остром соусе', desc: 'Сочные маринованные крылышки в пикантном остром соусе.', price: 349, variants: wingSizes('wings-spicy'), badges: ['spicy'] },
  { id: 'wings-crispy', cat: 'wings', photo: 'img/wings-crispy.webp', title: 'Хрустящие крылышки', desc: 'Сочные внутри, золотистые и хрустящие снаружи.', price: 349, variants: wingSizes('wings-crispy') },
  { id: 'wings-teriyaki', cat: 'wings', photo: 'img/wings-teriyaki.webp', title: 'Крылышки терияки', desc: 'Сочные маринованные крылышки в ароматном сладко-солёном соусе терияки.', price: 349, variants: wingSizes('wings-teriyaki') },

  // Напитки
  { id: 'cola', cat: 'drinks', title: 'Кола', desc: 'Газированный напиток', price: 125, variants: sodaSizes('cola') },
  { id: 'pepsi', cat: 'drinks', title: 'Пепси', desc: 'Газированный напиток', price: 125, variants: sodaSizes('pepsi') },
  { id: 'fanta', cat: 'drinks', title: 'Фанта', desc: 'Газированный напиток', price: 125, variants: sodaSizes('fanta') },
  { id: 'juice', cat: 'drinks', title: 'Сок натуральный 1 л', desc: 'В ассортименте - вкус напишите в комментарии.', price: 219 },
];

// Что предлагать «к заказу» в корзине: [itemId, variantId | null].
const UPSELL = [
  ['cola', 'cola-03'],
  ['fries', null],
  ['nuggets', null],
  ['juice', null],
  ['fanta', 'fanta-03'],
];

// ---------- внутреннее ----------

const deepFreeze = (o) => {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
};

// Типографика: неразрывный пробел после коротких слов и чисел («в корзине», «100 г»)
// и перед дефисом-тире, чтобы они не повисали в конце или начале строки.
const typo = (s) => s
  .replace(/(^|[\s(«])([а-яёА-ЯЁ]{1,2}|\d+) (?=\S)/g, '$1$2 ')
  .replace(/ - /g, ' - ');

const categories = deepFreeze(CATEGORIES.map((c) => ({ ...c, title: typo(c.title) })));
const items = deepFreeze(ITEMS.map((i) => ({ photo: null, badges: [], variants: null, ...i, title: typo(i.title), desc: typo(i.desc) })));
const byId = new Map(items.map((i) => [i.id, i]));
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е');

// ---------- публичный интерфейс ----------

export function getCategories() {
  return categories;
}

export function getItems(categoryId) {
  return categoryId ? items.filter((i) => i.cat === categoryId) : items;
}

export function getItem(id) {
  return byId.get(id) || null;
}

export function getHits() {
  return items.filter((i) => i.badges.includes('hit'));
}

/** Минимальная цена блюда (для «от 349 ₽»). */
export function getMinPrice(item) {
  return item.variants ? Math.min(...item.variants.map((v) => v.price)) : item.price;
}

/**
 * Разрешает позицию корзины в название и цену.
 * Возвращает null, если блюда/варианта больше нет в меню.
 */
export function resolve(itemId, variantId = null) {
  const item = byId.get(itemId);
  if (!item) return null;
  if (item.variants) {
    const v = item.variants.find((x) => x.id === variantId);
    if (!v) return null;
    return { item, variant: v, title: `${item.title} ${v.label}`, price: v.price };
  }
  if (variantId) return null;
  return { item, variant: null, title: item.title, price: item.price };
}

export function search(query) {
  const q = norm(query.trim());
  if (!q) return [];
  return items.filter((i) => norm(`${i.title} ${i.desc}`).includes(q));
}

/** Допродажа: позиции, которых ещё нет в корзине. */
export function getUpsell(excludeItemIds = [], limit = 4) {
  const ex = new Set(excludeItemIds);
  return UPSELL.filter(([id]) => !ex.has(id))
    .map(([id, vid]) => resolve(id, vid))
    .filter(Boolean)
    .slice(0, limit);
}
