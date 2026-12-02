// cart.js - состояние корзины, итоги и акция.
// Зависит от: config (акция, ключ хранилища), menu (цены и названия).
// Состояние приватно: снаружи только функции ниже. Цены всегда берутся из меню,
// а не из localStorage - подменить цену через хранилище нельзя.

import { CONFIG } from './config.js';
import { resolve } from './menu.js';

const { promo: PROMO, storage: KEYS } = CONFIG;
const MAX_QTY = 99;

/** @type {{ lines: {itemId:string, variantId:string|null, qty:number}[], promo: {claimed:boolean, flavor:string} }} */
let state = load();
const listeners = new Set();

// ---------- внутреннее ----------

function keyOf(itemId, variantId) {
  return `${itemId}|${variantId || ''}`;
}

function sanitize(raw) {
  const out = { lines: [], promo: { claimed: false, flavor: PROMO.flavors[0] } };
  if (!raw || !Array.isArray(raw.lines)) return out;
  const seen = new Set();
  for (const l of raw.lines) {
    const qty = Math.min(MAX_QTY, Math.floor(Number(l?.qty)));
    const variantId = l?.variantId || null;
    if (!qty || qty < 1 || !resolve(l?.itemId, variantId)) continue;
    const k = keyOf(l.itemId, variantId);
    if (seen.has(k)) continue;
    seen.add(k);
    out.lines.push({ itemId: l.itemId, variantId, qty });
  }
  if (raw.promo && PROMO.flavors.includes(raw.promo.flavor)) out.promo.flavor = raw.promo.flavor;
  out.promo.claimed = Boolean(raw.promo?.claimed) && subtotalOf(out.lines) >= PROMO.threshold;
  return out;
}

function load() {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEYS.cart)));
  } catch {
    return sanitize(null);
  }
}

function subtotalOf(lines) {
  return lines.reduce((s, l) => s + (resolve(l.itemId, l.variantId)?.price || 0) * l.qty, 0);
}

function commit(event = { type: 'change' }) {
  // Акция снимается, если сумма упала ниже порога.
  if (state.promo.claimed && subtotalOf(state.lines) < PROMO.threshold) {
    state.promo.claimed = false;
    event = { type: 'promo-lost' };
  }
  try {
    localStorage.setItem(KEYS.cart, JSON.stringify(state));
  } catch { /* приватный режим / переполнение - корзина живёт в памяти */ }
  emit(event);
}

function emit(event) {
  listeners.forEach((fn) => {
    try { fn(event); } catch (e) { console.error(e); }
  });
}

// Синхронизация между вкладками.
window.addEventListener('storage', (e) => {
  if (e.key !== KEYS.cart) return;
  state = load();
  emit({ type: 'change' });
});

// ---------- публичный интерфейс ----------

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function add(itemId, variantId = null, qty = 1) {
  if (!resolve(itemId, variantId)) return;
  const k = keyOf(itemId, variantId);
  const line = state.lines.find((l) => keyOf(l.itemId, l.variantId) === k);
  if (line) line.qty = Math.min(MAX_QTY, line.qty + qty);
  else state.lines.push({ itemId, variantId: variantId || null, qty: Math.min(MAX_QTY, qty) });
  commit({ type: 'add', itemId });
}

/** Изменить количество на delta (+1 / −1). При 0 позиция удаляется. */
export function change(itemId, variantId, delta) {
  const k = keyOf(itemId, variantId);
  const line = state.lines.find((l) => keyOf(l.itemId, l.variantId) === k);
  if (!line) {
    if (delta > 0) add(itemId, variantId, delta);
    return;
  }
  line.qty = Math.min(MAX_QTY, line.qty + delta);
  if (line.qty <= 0) state.lines = state.lines.filter((l) => l !== line);
  commit();
}

export function remove(itemId, variantId = null) {
  const k = keyOf(itemId, variantId);
  state.lines = state.lines.filter((l) => keyOf(l.itemId, l.variantId) !== k);
  commit();
}

export function clear() {
  state = sanitize(null);
  commit();
}

/** Заменить корзину набором позиций (повтор прошлого заказа). Возвращает число восстановленных позиций. */
export function replaceWith(lines, promoFlavor) {
  state = sanitize({ lines, promo: { claimed: false, flavor: promoFlavor } });
  commit({ type: 'replace' });
  return state.lines.length;
}

export function getQty(itemId, variantId = null) {
  const k = keyOf(itemId, variantId);
  return state.lines.find((l) => keyOf(l.itemId, l.variantId) === k)?.qty || 0;
}

/** Сколько штук блюда в корзине по всем вариантам. */
export function getItemQty(itemId) {
  return state.lines.filter((l) => l.itemId === itemId).reduce((s, l) => s + l.qty, 0);
}

export function getPromo() {
  const subtotal = subtotalOf(state.lines);
  const remaining = Math.max(0, PROMO.threshold - subtotal);
  return {
    threshold: PROMO.threshold,
    price: PROMO.price,
    flavors: PROMO.flavors,
    remaining,
    progress: Math.min(1, subtotal / PROMO.threshold),
    eligible: remaining === 0,
    claimed: state.promo.claimed,
    flavor: state.promo.flavor,
  };
}

export function claimPromo() {
  if (subtotalOf(state.lines) < PROMO.threshold || state.promo.claimed) return false;
  state.promo.claimed = true;
  commit({ type: 'promo-claimed' });
  return true;
}

export function unclaimPromo() {
  if (!state.promo.claimed) return;
  state.promo.claimed = false;
  commit();
}

export function setPromoFlavor(flavor) {
  if (!PROMO.flavors.includes(flavor)) return;
  state.promo.flavor = flavor;
  commit();
}

/** Полная сводка для рендера и для сборки заказа. Значения - копии. */
export function getSummary() {
  const lines = state.lines.map((l) => {
    const r = resolve(l.itemId, l.variantId);
    return {
      itemId: l.itemId,
      variantId: l.variantId,
      title: r.title,
      price: r.price,
      qty: l.qty,
      sum: r.price * l.qty,
    };
  });
  const subtotal = lines.reduce((s, l) => s + l.sum, 0);
  const promo = getPromo();
  const promoLine = promo.claimed
    ? { title: `${PROMO.itemTitle} (${promo.flavor})`, price: PROMO.price }
    : null;
  return {
    lines,
    count: lines.reduce((s, l) => s + l.qty, 0),
    subtotal,
    promo,
    promoLine,
    total: subtotal + (promoLine ? promoLine.price : 0),
  };
}
