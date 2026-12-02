// order.js - всё про оформление: время работы, слоты, проверка формы,
// текст заказа, ссылки WhatsApp/Telegram, память клиента и прошлого заказа.
// Зависит только от config. Сводку корзины получает аргументом (не импортирует cart).

import { CONFIG } from './config.js';

const KEYS = CONFIG.storage;
const SLOT_STEP = 30; // мин
const PREP_TIME = 60; // мин - раньше этого «ко времени» не предлагаем

// ---------- время (всегда по Якутску) ----------

const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toHHMM = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const OPEN = toMin(CONFIG.hours.open);
const CLOSE_RAW = toMin(CONFIG.hours.close);
const CLOSE = CLOSE_RAW <= OPEN ? CLOSE_RAW + 24 * 60 : CLOSE_RAW; // поддержка работы после полуночи

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: CONFIG.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function localMinutes(now) {
  const [h, m] = timeFmt.format(now).split(':').map(Number);
  return h * 60 + m;
}

function isOpenAt(min) {
  return (min >= OPEN && min < CLOSE) || (min + 1440 >= OPEN && min + 1440 < CLOSE);
}

/** Статус заведения для шапки и корзины. */
export function getStoreStatus(now = new Date()) {
  const m = localMinutes(now);
  if (isOpenAt(m)) {
    return { open: true, label: `Открыто до ${CONFIG.hours.close}` };
  }
  const today = m < OPEN;
  return {
    open: false,
    label: today ? `Откроемся в ${CONFIG.hours.open}` : `Откроемся завтра в ${CONFIG.hours.open}`,
  };
}

/** Слоты «ко времени»: остаток сегодняшнего дня + завтра. */
export function getTimeSlots(now = new Date()) {
  const m = localMinutes(now);
  const slots = [];
  const earliest = Math.ceil((m + PREP_TIME) / SLOT_STEP) * SLOT_STEP;
  const lastSlot = CLOSE - SLOT_STEP;
  for (let t = Math.max(earliest, OPEN); t <= lastSlot; t += SLOT_STEP) {
    slots.push(`Сегодня, ${toHHMM(t)}`);
  }
  for (let t = OPEN; t <= lastSlot; t += SLOT_STEP) {
    slots.push(`Завтра, ${toHHMM(t)}`);
  }
  return slots;
}

// ---------- форматирование ----------

const nf = new Intl.NumberFormat('ru-RU');
export function formatPrice(n) {
  return `${nf.format(n)} ₽`;
}

export function pluralDishes(n) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return `${n} блюдо`;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return `${n} блюда`;
  return `${n} блюд`;
}

/** Маска телефона: +7 (914) 274-47-78. */
export function maskPhone(raw) {
  let d = String(raw).replace(/\D/g, '');
  // «+7 (» уже стоит, а человек по привычке набрал 8… или вставил +7…/8… поверх
  if ((d.length === 2 && d === '78') || (d.length > 11 && /^7[78]/.test(d))) d = d.slice(1);
  if (d.startsWith('8')) d = `7${d.slice(1)}`;
  if (d && !d.startsWith('7')) d = `7${d}`;
  d = d.slice(0, 11);
  const p = d.slice(1);
  let out = '+7';
  if (p.length) out += ` (${p.slice(0, 3)}`;
  if (p.length >= 3) out += ')';
  if (p.length > 3) out += ` ${p.slice(3, 6)}`;
  if (p.length > 6) out += `-${p.slice(6, 8)}`;
  if (p.length > 8) out += `-${p.slice(8, 10)}`;
  return out;
}

// ---------- доставка и итог ----------

/** Итог с учётом доставки. fee = null → «уточнит оператор». */
export function getTotals(summary, mode) {
  const { fee, freeFrom } = CONFIG.delivery;
  let deliveryFee = 0;
  let deliveryNote = '';
  if (mode === 'delivery') {
    if (fee == null) {
      deliveryNote = 'уточнит оператор';
    } else if (freeFrom != null && summary.subtotal >= freeFrom) {
      deliveryNote = 'бесплатно';
    } else {
      deliveryFee = fee;
      deliveryNote = formatPrice(fee);
    }
  }
  return { deliveryFee, deliveryNote, total: summary.total + deliveryFee };
}

// ---------- проверка ----------

/** Возвращает объект ошибок { поле: текст }. Пустой - всё хорошо. */
export function validate(c, summary) {
  const e = {};
  if (!summary.count) e.form = 'Корзина пустая';
  if (!c.name || c.name.trim().length < 2) e.name = 'Как к вам обращаться?';
  if (String(c.phone).replace(/\D/g, '').length !== 11) e.phone = 'Нужен номер целиком';
  if (c.mode === 'delivery') {
    if (!c.street?.trim()) e.street = 'Укажите улицу';
    if (!c.house?.trim()) e.house = 'Укажите дом';
    const min = CONFIG.delivery.minOrder;
    if (min != null && summary.subtotal < min) e.form = `Доставка от ${formatPrice(min)}`;
  }
  if (c.when === 'later' && !c.slot) e.slot = 'Выберите время';
  if (!c.payment) e.payment = 'Выберите оплату';
  return e;
}

// ---------- текст и ссылки ----------

function addressLine(c) {
  return [
    c.street && c.street.trim(),
    c.house && `д. ${c.house.trim()}`,
    c.flat && `кв. ${c.flat.trim()}`,
    c.entrance && `подъезд ${c.entrance.trim()}`,
    c.floor && `этаж ${c.floor.trim()}`,
  ].filter(Boolean).join(', ');
}

export function buildMessage(summary, c) {
  const { deliveryNote, total } = getTotals(summary, c.mode);
  const rows = ['🛵 Новый заказ izi', ''];
  summary.lines.forEach((l) => rows.push(`- ${l.title} ×${l.qty} - ${formatPrice(l.sum)}`));
  if (summary.promoLine) rows.push(`- 🎁 ${summary.promoLine.title} - ${formatPrice(summary.promoLine.price)}`);
  rows.push('');
  if (c.mode === 'delivery') rows.push(`Доставка: ${deliveryNote}`);
  rows.push(`Итого: ${formatPrice(total)}`);
  rows.push('');
  rows.push(`👤 Имя: ${c.name.trim()}`);
  rows.push(`📞 Телефон: ${c.phone}`);
  if (c.mode === 'delivery') {
    rows.push('🚚 Доставка');
    rows.push(`📍 Адрес: ${addressLine(c)}`);
  } else {
    rows.push(`🏃 Самовывоз: ${CONFIG.address}`);
  }
  rows.push(`🕐 Время: ${c.when === 'later' ? c.slot : 'как можно скорее'}`);
  rows.push(`💳 Оплата: ${c.payment}`);
  if (c.comment?.trim()) rows.push(`💬 Комментарий: ${c.comment.trim()}`);
  return rows.join('\n');
}

export function buildLinks(text) {
  return {
    whatsapp: `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`,
    // Telegram не умеет подставлять текст в чат по username - текст копируем в буфер.
    telegram: CONFIG.telegram ? `https://t.me/${CONFIG.telegram}` : null,
  };
}

// ---------- память ----------

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* нет места */ } };

const CUSTOMER_FIELDS = ['name', 'phone', 'mode', 'street', 'house', 'flat', 'entrance', 'floor', 'payment'];

export function loadCustomer() {
  const c = read(KEYS.customer) || {};
  return Object.fromEntries(CUSTOMER_FIELDS.map((f) => [f, typeof c[f] === 'string' ? c[f] : '']));
}

export function saveCustomer(c) {
  write(KEYS.customer, Object.fromEntries(CUSTOMER_FIELDS.map((f) => [f, c[f] || ''])));
}

export function saveLastOrder(summary) {
  write(KEYS.lastOrder, {
    date: Date.now(),
    count: summary.count,
    total: summary.subtotal, // без акции: при повторе её нужно забрать заново
    flavor: summary.promo.flavor,
    lines: summary.lines.map(({ itemId, variantId, qty }) => ({ itemId, variantId, qty })),
  });
}

export function getLastOrder() {
  const o = read(KEYS.lastOrder);
  return o && Array.isArray(o.lines) && o.lines.length ? o : null;
}
