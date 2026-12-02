// ui.js - рендер и взаимодействие.
// Зависит от: config, menu, cart, order. Ничего не хранит сам, кроме состояния
// открытой модалки блюда; всё остальное читает через функции модулей.
// Наружу: init({ onOrderSent }) и toast().

import { CONFIG } from './config.js';
import * as menu from './menu.js';
import * as cart from './cart.js';
import * as order from './order.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const price = order.formatPrice;
const icon = (id, cls = 'ico') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const mqDesktop = matchMedia('(min-width: 1024px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const BADGE = { hit: ['Хит', 'bdg--hit'], spicy: ['Острое 🌶', 'bdg--spicy'], new: ['Новинка', 'bdg--new'] };
const catEmoji = new Map(menu.getCategories().map((c) => [c.id, c.emoji]));

let hooks = {};
let modal = null; // { itemId, variantId, qty }

// =========================================================
// init
// =========================================================

export function init(options = {}) {
  hooks = options;
  renderStatic();
  renderCategories();
  renderHits();
  renderSections();
  renderStatus();
  renderAll();
  bindEvents();
  setupScrollSpy();
  cart.subscribe(onCartEvent);
  setInterval(renderStatus, 60_000);
  // Ярлык «Корзина» из установленного приложения.
  if (location.hash === '#cart' && !mqDesktop.matches) openDialog($('#dlg-cart'));
}

// =========================================================
// подсказки улиц (streets.js грузится при первом фокусе на поле)
// =========================================================

function setupStreetSuggest() {
  const input = form().elements.street;
  const list = $('#street-list');
  let streets = null; // Promise модуля streets.js
  let active = -1;

  const load = () => (streets ||= import('./streets.js'));
  const options = () => $$('[role="option"]', list);
  const close = () => {
    list.hidden = true;
    list.innerHTML = '';
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const highlight = (i) => {
    const opts = options();
    active = (i + opts.length) % opts.length;
    opts.forEach((o, k) => o.setAttribute('aria-selected', String(k === active)));
    input.setAttribute('aria-activedescendant', opts[active].id);
  };
  const pick = (label) => {
    input.value = label;
    input.dispatchEvent(new Event('input', { bubbles: true })); // снимает ошибку поля
    close();
    form().elements.house.focus();
  };
  const render = async () => {
    const found = (await load()).suggestStreets(input.value);
    if (document.activeElement !== input) return;
    if (!found.length || (found.length === 1 && found[0] === input.value)) { close(); return; }
    list.innerHTML = found.map((s, i) =>
      `<li id="st-${i}" role="option" aria-selected="false">${icon('pin')}<span>${esc(s)}</span></li>`).join('');
    list.hidden = false;
    active = -1;
    input.setAttribute('aria-expanded', 'true');
  };

  input.addEventListener('focus', load, { once: true });
  input.addEventListener('input', (e) => { if (e.isTrusted) render(); });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      highlight(active + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      pick(options()[active].textContent);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // не закрываем всю шторку
      close();
    }
  });
  list.addEventListener('pointerdown', (e) => e.preventDefault()); // фокус остаётся в поле
  list.addEventListener('click', (e) => {
    const o = e.target.closest('[role="option"]');
    if (o) pick(o.textContent);
  });
}

// =========================================================
// рендер меню
// =========================================================

function mediaHTML(item, eager = false) {
  const badges = item.badges.map((b) => `<span class="bdg ${BADGE[b][1]}">${BADGE[b][0]}</span>`).join('');
  const img = item.photo
    ? `<img src="${esc(item.photo)}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="640" height="480">`
    : `<span class="media__emoji" aria-hidden="true">${catEmoji.get(item.cat)}</span>`;
  return `${img}${badges ? `<div class="badges">${badges}</div>` : ''}`;
}

function ctlHTML(item) {
  if (item.variants) {
    const n = cart.getItemQty(item.id);
    return `<button class="add" type="button" data-action="open" data-id="${item.id}" aria-label="Выбрать: ${esc(item.title)}">${icon('plus')}${n ? `<span class="badge">${n}</span>` : ''}</button>`;
  }
  const n = cart.getQty(item.id);
  if (!n) {
    return `<button class="add" type="button" data-action="add" data-id="${item.id}" aria-label="Добавить: ${esc(item.title)}">${icon('plus')}</button>`;
  }
  return stepperHTML(item.id, null, n, item.title);
}

function stepperHTML(id, variantId, n, title, light = false) {
  const v = variantId ? ` data-variant="${variantId}"` : '';
  return `<div class="stepper${light ? ' stepper--light' : ''}" role="group" aria-label="${esc(title)}: ${n} шт.">
    <button type="button" data-action="dec" data-id="${id}"${v} aria-label="Убрать одну">${icon('minus')}</button>
    <span class="stepper__n" aria-hidden="true">${n}</span>
    <button type="button" data-action="inc" data-id="${id}"${v} aria-label="Добавить ещё">${icon('plus')}</button>
  </div>`;
}

function cardHTML(item, eager = false) {
  const priceLabel = item.variants ? `от ${price(menu.getMinPrice(item))}` : price(item.price);
  return `<article class="card">
    <div class="card__media">${mediaHTML(item, eager)}</div>
    <div class="card__body">
      <h3 class="card__title"><button class="card__link" type="button" data-action="open" data-id="${item.id}">${esc(item.title)}</button></h3>
      <p class="card__desc">${esc(item.desc)}</p>
      <div class="card__foot">
        <span class="card__price">${priceLabel}</span>
        <div class="card__ctl" data-ctl="${item.id}">${ctlHTML(item)}</div>
      </div>
    </div>
  </article>`;
}

function renderCategories() {
  // Первый чипс - «Хиты»: блок хитов стоит над меню.
  const cats = [{ id: 'hits', title: 'Хиты', emoji: '🔥' }, ...menu.getCategories()];
  $('#catnav').innerHTML = cats.map((c, i) =>
    `<li><a class="chip" href="#cat-${c.id}" data-action="cat" data-cat="${c.id}"${i === 0 ? ' aria-current="true"' : ''}><span aria-hidden="true">${c.emoji}</span>${esc(c.title)}</a></li>`,
  ).join('');
}

function renderHits() {
  $('#hits').innerHTML = menu.getHits().map((it, i) => cardHTML(it, i < 2)).join('');
}

function renderSections() {
  $('#sections').innerHTML = menu.getCategories().map((c) => {
    const items = menu.getItems(c.id);
    if (!items.length) return '';
    return `<section class="menu-section" id="cat-${c.id}" data-cat="${c.id}" aria-labelledby="h-${c.id}">
      <h2 class="section-title" id="h-${c.id}">${esc(c.title)}</h2>
      <div class="grid">${items.map((it) => cardHTML(it)).join('')}</div>
    </section>`;
  }).join('');
}

function renderStatic() {
  const wa = `https://wa.me/${CONFIG.whatsapp}`;
  $('#hdr-wa').href = wa;
  $('#hdr-phone').href = CONFIG.phoneHref;
  $('#hdr-phone').textContent = CONFIG.phone;
  $('#footer-info').innerHTML = contactsHTML();
  $('#send-tg').hidden = !CONFIG.telegram;
  $('#pay').innerHTML = CONFIG.payments.map((p) =>
    `<label><input type="radio" name="payment" value="${esc(p)}"><span>${esc(p)}</span></label>`).join('');
}

function contactsHTML() {
  const d = CONFIG.delivery;
  const rows = [
    `<a class="info__row" href="${CONFIG.mapUrl}" target="_blank" rel="noopener">${icon('pin')}<span><small>Адрес и самовывоз</small><b>${esc(CONFIG.address)}</b></span></a>`,
    `<a class="info__row" href="${CONFIG.phoneHref}">${icon('phone')}<span><small>Телефон</small><b>${esc(CONFIG.phone)}</b></span></a>`,
    `<a class="info__row" href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener">${icon('wa')}<span><small>WhatsApp</small><b>Написать нам</b></span></a>`,
    `<a class="info__row" href="mailto:${CONFIG.email}"><span class="info__emoji" aria-hidden="true">✉️</span><span><small>Почта</small><b>${esc(CONFIG.email)}</b></span></a>`,
    `<div class="info__row"><span class="info__emoji" aria-hidden="true">🕐</span><span><small>Работаем каждый день</small><b>${CONFIG.hours.open}-${CONFIG.hours.close}</b></span></div>`,
    `<div class="info__row"><span class="info__emoji" aria-hidden="true">🚚</span><span><small>Доставка · ${esc(d.eta)}</small><b>${d.fee == null ? 'Стоимость уточнит оператор' : price(d.fee)}${d.minOrder ? ` · от ${price(d.minOrder)}` : ''}</b></span></div>`,
    `<div class="info__row"><span class="info__emoji" aria-hidden="true">💳</span><span><small>Оплата</small><b>${CONFIG.payments.map(esc).join(', ')}</b></span></div>`,
  ];
  return `<div class="info">${rows.join('')}</div>`;
}

function renderStatus() {
  const s = order.getStoreStatus();
  const el = $('#status');
  el.classList.toggle('is-closed', !s.open);
  $('.status__text', el).textContent = s.label;
}

// =========================================================
// рендер корзины (в боковую панель ПК и в шторку телефона)
// =========================================================

function promoHTML(p) {
  if (p.claimed) {
    const opts = p.flavors.map((f) => `<option value="${esc(f)}"${f === p.flavor ? ' selected' : ''}>${esc(f)}</option>`).join('');
    return `<div class="promo promo-line">
      <span aria-hidden="true">🎁</span>
      <span class="promo-line__title">6 крылышек - ${price(p.price)}</span>
      <label class="visually-hidden" for="pf-${uid}">Вкус крылышек</label>
      <select id="pf-${uid++}" data-action="promo-flavor">${opts}</select>
      <button class="icon-btn" type="button" data-action="unclaim" aria-label="Убрать акцию">${icon('close')}</button>
    </div>`;
  }
  if (p.eligible) {
    return `<div class="promo promo--ready">
      <span class="promo__text">🎁 6 крылышек за 1 ₽ - ваши!</span>
      <button class="btn btn--sm" style="background:var(--c-ink);color:#fff" type="button" data-action="claim">Забрать</button>
    </div>`;
  }
  return `<div class="promo">
    <p class="promo__text">Добавьте ещё ${price(p.remaining)} - и 6 крылышек за 1 ₽</p>
    <div class="promo__bar" role="progressbar" aria-label="До акции" aria-valuemin="0" aria-valuemax="${p.threshold}" aria-valuenow="${p.threshold - p.remaining}">
      <div class="promo__fill" style="transform:scaleX(${p.progress.toFixed(3)})"></div>
    </div>
  </div>`;
}
let uid = 0;

function repeatHTML() {
  const last = order.getLastOrder();
  if (!last) return '';
  return `<button class="repeat" type="button" data-action="repeat">${icon('repeat')}
    <span class="repeat__text"><strong>Повторить прошлый заказ</strong><span>${order.pluralDishes(last.count)} · ${price(last.total)}</span></span>
  </button>`;
}

function cartPanelHTML() {
  const s = cart.getSummary();
  const st = order.getStoreStatus();
  const closed = st.open ? '' : `<p class="notice notice--closed">Сейчас закрыто - оформите ко времени, от ${CONFIG.hours.open}.</p>`;
  if (!s.count) {
    return `<div class="cart-empty"><div class="cart-empty__emoji" aria-hidden="true">🛵</div>
      <strong>Пока пусто</strong><p>Добавьте что-нибудь вкусное из меню</p></div>${repeatHTML()}${closed}`;
  }
  const lines = s.lines.map((l) => `<li class="line">
      <span class="line__title">${esc(l.title)}</span>
      <span class="line__right">${stepperHTML(l.itemId, l.variantId, l.qty, l.title, true)}<span class="line__sum">${price(l.sum)}</span></span>
      <span class="line__price">${price(l.price)}</span>
    </li>`).join('');
  const ups = menu.getUpsell(s.lines.map((l) => l.itemId));
  const upsell = ups.length ? `<div class="upsell"><p class="upsell__title">Добавить к заказу</p><div class="upsell__row">${ups.map((u) => `
      <div class="up"><span class="up__emoji" aria-hidden="true">${catEmoji.get(u.item.cat)}</span>
        <span class="up__text"><strong>${esc(u.title)}</strong><span>${price(u.price)}</span></span>
        <button class="add" type="button" data-action="add" data-id="${u.item.id}"${u.variant ? ` data-variant="${u.variant.id}"` : ''} aria-label="Добавить: ${esc(u.title)}">${icon('plus')}</button>
      </div>`).join('')}</div></div>` : '';
  const promoRow = s.promoLine ? `<div class="totals__row"><span>🎁 Акция</span><span>${price(s.promoLine.price)}</span></div>` : '';
  return `${closed}${promoHTML(s.promo)}
    <div class="lines-head"><span>Ваш заказ</span>
      <button class="lines-clear" type="button" data-action="clear-cart">${icon('trash')}<span>Очистить</span></button></div>
    <ul class="lines">${lines}</ul>
    ${upsell}
    <div class="totals">
      <div class="totals__row"><span>${order.pluralDishes(s.count)}</span><span>${price(s.subtotal)}</span></div>
      ${promoRow}
      <div class="totals__row totals__row--total"><span>Итого</span><span>${price(s.total)}</span></div>
    </div>
    <div class="cart-cta"><button class="btn btn--primary btn--block btn--lg" type="button" data-action="checkout">Оформить · ${price(s.total)}</button></div>`;
}

function renderCart() {
  $$('[data-cart-panel]').forEach((el) => { el.innerHTML = cartPanelHTML(); });
}

function renderBars() {
  const s = cart.getSummary();
  const bar = $('#cartbar');
  bar.hidden = !s.count;
  $('#cartbar-sum').textContent = `${order.pluralDishes(s.count)} · ${price(s.total)}`;
  const badge = $('#tab-badge');
  badge.hidden = !s.count;
  badge.textContent = s.count;
  $('#repeat-slot').innerHTML = s.count ? '' : repeatHTML();
}

/** Обновить кнопки «+»/степперы на карточках, сохранив фокус клавиатуры. */
function renderControls() {
  const active = document.activeElement;
  const activeCtl = active?.closest?.('[data-ctl]');
  const activeAction = active?.dataset?.action;
  let restore = null;
  $$('[data-ctl]').forEach((el) => {
    el.innerHTML = ctlHTML(menu.getItem(el.dataset.ctl));
    if (el === activeCtl) restore = el;
  });
  if (restore) {
    const target = $(`[data-action="${activeAction}"]`, restore) || $('[data-action="inc"], [data-action="add"], [data-action="open"]', restore);
    target?.focus({ preventScroll: true });
  }
}

function renderAll() {
  renderCart();
  renderBars();
  renderControls();
}

function onCartEvent(e) {
  renderAll();
  if (e.type === 'add') bump();
  if (e.type === 'promo-lost') toast(`Акция снята: сумма меньше ${price(CONFIG.promo.threshold)}`);
  if (e.type === 'promo-claimed') toast('🎁 6 крылышек за 1 ₽ - в корзине');
}

function bump() {
  [$('#tab-badge'), $('#cartbar .cartbar__btn')].forEach((el) => {
    if (!el) return;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  });
}

// =========================================================
// модалка блюда
// =========================================================

function openItem(id) {
  const item = menu.getItem(id);
  if (!item) return;
  modal = { itemId: id, variantId: item.variants ? item.variants[0].id : null, qty: 1 };
  const variants = item.variants ? `<fieldset class="variants"><legend>${item.cat === 'drinks' ? 'Объём' : 'Сколько штук'}</legend>
    ${item.variants.map((v, i) => `<label class="variant"><input type="radio" name="variant" value="${v.id}"${i === 0 ? ' checked' : ''}><span>${esc(v.label)}</span><span>${price(v.price)}</span></label>`).join('')}
  </fieldset>` : '';
  const dlg = $('#dlg-item');
  dlg.innerHTML = `<button class="icon-btn sheet__close" type="button" data-action="close" aria-label="Закрыть">${icon('close')}</button>
    <div class="item">
      <div class="media">${mediaHTML(item, true)}</div>
      <div class="item__body">
        <h2 class="item__title" id="item-title">${esc(item.title)}</h2>
        <p class="item__desc">${esc(item.desc)}</p>
        ${variants}
        <div class="item__foot">
          <div class="stepper stepper--light" role="group" aria-label="Количество">
            <button type="button" data-action="mqty" data-delta="-1" aria-label="Меньше">${icon('minus')}</button>
            <span class="stepper__n" id="m-qty" aria-live="polite">1</span>
            <button type="button" data-action="mqty" data-delta="1" aria-label="Больше">${icon('plus')}</button>
          </div>
          <button class="btn btn--primary btn--lg" type="button" data-action="modal-add" id="m-add"></button>
        </div>
      </div>
    </div>`;
  updateModal();
  openDialog(dlg);
}

function updateModal() {
  const r = menu.resolve(modal.itemId, modal.variantId);
  $('#m-qty').textContent = modal.qty;
  $('#m-add').textContent = `Добавить · ${price(r.price * modal.qty)}`;
}

// =========================================================
// оформление
// =========================================================

function form() { return $('#checkout-form'); }

function openCheckout() {
  const s = cart.getSummary();
  if (!s.count) return;
  const f = form();
  const c = order.loadCustomer();
  for (const [k, v] of Object.entries(c)) {
    if (!v) continue;
    const radios = $$(`input[type="radio"][name="${k}"]`, f);
    if (radios.length) radios.forEach((r) => { r.checked = r.value === v; });
    else if (f.elements[k]) f.elements[k].value = v;
  }
  // Оплата по умолчанию - первая, чтобы не тратить касание.
  const pay = $$('input[name="payment"]', f);
  if (!pay.some((r) => r.checked) && pay[0]) pay[0].checked = true;

  // время
  const st = order.getStoreStatus();
  const slots = order.getTimeSlots();
  f.elements.slot.innerHTML = slots.map((t) => `<option>${esc(t)}</option>`).join('');
  const asap = f.querySelector('input[name="when"][value="asap"]');
  asap.disabled = !st.open;
  asap.nextElementSibling.textContent = st.open ? 'Как можно скорее' : `Как можно скорее (с ${CONFIG.hours.open})`;
  if (!st.open) f.querySelector('input[name="when"][value="later"]').checked = true;
  const note = $('#co-closed');
  note.hidden = st.open;
  note.textContent = `Сейчас закрыто. Примем заказ ко времени - от ${CONFIG.hours.open}.`;
  $('#pickup-note').textContent = `Заберите заказ: ${CONFIG.address}`;

  clearErrors();
  syncForm();
  $('#co-done').hidden = true;
  f.hidden = false;
  const cartDlg = $('#dlg-cart');
  if (cartDlg.open) closeDialog(cartDlg, true);
  openDialog($('#dlg-checkout'));
  if (mqDesktop.matches) {
    const firstEmpty = ['name', 'phone'].map((n) => f.elements[n]).find((el) => !el.value);
    firstEmpty?.focus();
  }
}

function syncForm() {
  const f = form();
  const delivery = f.elements.mode.value === 'delivery';
  $('#addr').hidden = !delivery;
  $('#pickup-note').hidden = delivery;
  $('#slot-wrap').hidden = f.elements.when.value !== 'later';
  const s = cart.getSummary();
  const t = order.getTotals(s, f.elements.mode.value);
  $('#co-total').innerHTML = `<div class="totals">
    <div class="totals__row"><span>${order.pluralDishes(s.count)}${s.promoLine ? ' + 🎁 акция' : ''}</span><span>${price(s.total)}</span></div>
    ${delivery ? `<div class="totals__row"><span>Доставка</span><span>${esc(t.deliveryNote)}</span></div>` : ''}
    <div class="totals__row totals__row--total"><span>Итого</span><span>${price(t.total)}</span></div>
  </div>`;
}

function readForm() {
  const f = form();
  const v = (n) => (f.elements[n]?.value || '').trim();
  return {
    name: v('name'), phone: v('phone'), mode: v('mode'), street: v('street'), house: v('house'),
    flat: v('flat'), entrance: v('entrance'), floor: v('floor'), when: v('when'), slot: v('slot'),
    payment: v('payment'), comment: v('comment'),
  };
}

function clearErrors() {
  $$('.field__err', form()).forEach((e) => { e.textContent = ''; });
  $$('[aria-invalid]', form()).forEach((e) => e.removeAttribute('aria-invalid'));
}

function showErrors(errors) {
  clearErrors();
  let first = null;
  for (const [k, msg] of Object.entries(errors)) {
    const box = $(`#e-${k}`);
    if (box) box.textContent = msg;
    const input = form().elements[k];
    if (input && !(input instanceof RadioNodeList)) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', `e-${k}`);
      first ||= input;
    } else if (input) first ||= input[0];
  }
  (first || $('#e-form'))?.focus?.();
  first?.scrollIntoView?.({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}

function prepareOrder() {
  const c = readForm();
  const s = cart.getSummary();
  const errors = order.validate(c, s);
  if (Object.keys(errors).length) {
    showErrors(errors);
    return null;
  }
  order.saveCustomer(c);
  const text = order.buildMessage(s, c);
  return { s, text, links: order.buildLinks(text) };
}

function finishOrder(s, waUrl) {
  order.saveLastOrder(s);
  $('#done-wa').href = waUrl;
  form().hidden = true;
  $('#co-done').hidden = false;
  form().elements.comment.value = '';
  cart.clear();
  hooks.onOrderSent?.();
}

function openExternal(url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
}

function onSubmit(e) {
  e.preventDefault();
  const o = prepareOrder();
  if (!o) return;
  openExternal(o.links.whatsapp);
  finishOrder(o.s, o.links.whatsapp);
}

async function onSendTelegram() {
  const o = prepareOrder();
  if (!o || !o.links.telegram) return;
  try {
    await navigator.clipboard.writeText(o.text);
    toast('Текст заказа скопирован - вставьте его в чат');
  } catch {
    toast('Не удалось скопировать - отправьте заказ через WhatsApp');
    return;
  }
  openExternal(o.links.telegram);
  finishOrder(o.s, o.links.whatsapp);
}

// =========================================================
// инфо-шторка: контакты / акции
// =========================================================

function openInfo(view) {
  const dlg = $('#dlg-info');
  const head = (title) => `<div class="sheet__head"><span class="sheet__grip" aria-hidden="true"></span>
    <h2 class="sheet__title" id="info-title">${title}</h2>
    <button class="icon-btn" type="button" data-action="close" aria-label="Закрыть">${icon('close')}</button></div>`;
  if (view === 'promo') {
    const p = cart.getPromo();
    dlg.innerHTML = `${head('Акции')}<div class="sheet__body" style="display:grid;gap:16px">
      <div class="promo-banner"><img class="promo-banner__img" src="img/promo-crispy.webp" alt="" width="96" height="96" decoding="async">
        <div><h2>6 крылышек за 1 ₽</h2><p>При заказе от ${price(p.threshold)}. Вкус - на выбор.</p></div></div>
      ${p.claimed ? '<p class="notice">🎁 Акция уже в корзине</p>' : promoHTML(p)}
      <button class="btn btn--primary btn--block btn--lg" type="button" data-action="${p.eligible && !p.claimed ? 'claim' : 'close'}">${p.eligible && !p.claimed ? 'Забрать крылышки' : 'К меню'}</button>
    </div>`;
  } else {
    dlg.innerHTML = `${head('Контакты')}<div class="sheet__body">${contactsHTML()}</div>`;
  }
  openDialog(dlg);
}

// =========================================================
// диалоги
// =========================================================

let openerStack = [];

export function openDialog(dlg) {
  if (dlg.open) return;
  openerStack.push(document.activeElement);
  dlg.classList.remove('is-closing');
  dlg.showModal();
  setTab(dlg.id === 'dlg-cart' ? 'cart' : dlg.id === 'dlg-info' && $('#info-title')?.textContent === 'Акции' ? 'promo' : dlg.id === 'dlg-info' ? 'contacts' : null);
}

export function closeDialog(dlg, instant = false) {
  if (!dlg.open) return;
  const done = () => {
    dlg.classList.remove('is-closing');
    dlg.style.transform = '';
    dlg.close();
    if (!document.querySelector('dialog[open]')) setTab('menu');
    const opener = openerStack.pop();
    if (!instant && opener?.isConnected) opener.focus({ preventScroll: true });
  };
  if (instant || reducedMotion.matches) return done();
  dlg.classList.add('is-closing');
  dlg.addEventListener('animationend', done, { once: true });
  setTimeout(() => dlg.open && dlg.classList.contains('is-closing') && done(), 300);
}

function setTab(tab) {
  if (!tab) return;
  $$('.tabbar__btn').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

/** Свайп вниз по шапке шторки - закрыть (только телефон). */
function enableSwipe(dlg) {
  let startY = null;
  let dy = 0;
  dlg.addEventListener('pointerdown', (e) => {
    if (innerWidth >= 768 || !e.target.closest('.sheet__head, .sheet__grip, .item .media')) return;
    startY = e.clientY; dy = 0;
    dlg.style.transition = 'none';
  });
  dlg.addEventListener('pointermove', (e) => {
    if (startY == null) return;
    dy = Math.max(0, e.clientY - startY);
    dlg.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (startY == null) return;
    startY = null;
    dlg.style.transition = '';
    if (dy > 90) closeDialog(dlg, true);
    dlg.style.transform = '';
  };
  dlg.addEventListener('pointerup', end);
  dlg.addEventListener('pointercancel', end);
}

// =========================================================
// события
// =========================================================

function scrollToEl(el) {
  el?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
}

/** «Очистить» - в два касания: первое просит подтвердить (3 с), второе очищает. */
function onClearCart(btn) {
  if (btn.dataset.armed) {
    cart.clear();
    toast('Корзина очищена');
    return;
  }
  btn.dataset.armed = '1';
  btn.lastElementChild.textContent = 'Точно очистить?';
  setTimeout(() => {
    if (!btn.isConnected) return;
    delete btn.dataset.armed;
    btn.lastElementChild.textContent = 'Очистить';
  }, 3000);
}

function onClick(e) {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const { action, id } = t.dataset;
  const variant = t.dataset.variant || null;
  switch (action) {
    case 'add': cart.add(id, variant); break;
    case 'inc': cart.change(id, variant, 1); break;
    case 'dec': cart.change(id, variant, -1); break;
    case 'open': openItem(id); break;
    case 'claim':
      cart.claimPromo();
      if (t.closest('#dlg-info')) closeDialog($('#dlg-info'));
      break;
    case 'unclaim': cart.unclaimPromo(); break;
    case 'clear-cart': onClearCart(t); break;
    case 'repeat': {
      const last = order.getLastOrder();
      if (!last) break;
      const n = cart.replaceWith(last.lines, last.flavor);
      if (n && !mqDesktop.matches && !$('#dlg-cart').open) openDialog($('#dlg-cart'));
      toast(n ? 'Вернули прошлый заказ в корзину' : 'Этих блюд больше нет в меню');
      break;
    }
    case 'open-cart': openDialog($('#dlg-cart')); break;
    case 'checkout': openCheckout(); break;
    case 'checkout-back':
      closeDialog($('#dlg-checkout'), true);
      if (!mqDesktop.matches && cart.getSummary().count) openDialog($('#dlg-cart'));
      break;
    case 'close': closeDialog(t.closest('dialog')); break;
    case 'mqty':
      modal.qty = Math.max(1, Math.min(99, modal.qty + Number(t.dataset.delta)));
      updateModal();
      break;
    case 'modal-add': {
      const r = menu.resolve(modal.itemId, modal.variantId);
      cart.add(modal.itemId, modal.variantId, modal.qty);
      closeDialog($('#dlg-item'));
      toast(`Добавили: ${r.title}${modal.qty > 1 ? ` ×${modal.qty}` : ''}`);
      break;
    }
    case 'cat':
      e.preventDefault();
      scrollToEl($(`#cat-${t.dataset.cat}`));
      setActiveCat(t.dataset.cat);
      break;
    case 'tab': onTab(t.dataset.tab); break;
    case 'info': openInfo(t.dataset.view); break;
    case 'send-tg': onSendTelegram(); break;
    default: break;
  }
}

function onTab(tab) {
  $$('dialog[open]').forEach((d) => closeDialog(d, true));
  if (tab === 'menu') {
    setTab('menu');
    scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  } else if (tab === 'cart') {
    openDialog($('#dlg-cart'));
  } else {
    openInfo(tab);
  }
}

function bindEvents() {
  document.addEventListener('click', onClick);

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-action="promo-flavor"]')) cart.setPromoFlavor(t.value);
    if (t.name === 'variant' && modal) { modal.variantId = t.value; updateModal(); }
    if (t.form === form()) {
      syncForm();
      if (['mode', 'payment', 'when'].includes(t.name)) $(`#e-${t.name}`) && ($(`#e-${t.name}`).textContent = '');
    }
  });

  // Маска телефона
  const phone = form().elements.phone;
  phone.addEventListener('focus', () => { if (!phone.value) phone.value = '+7 ('; });
  phone.addEventListener('blur', () => { if (phone.value.replace(/\D/g, '') === '7') phone.value = ''; });
  phone.addEventListener('input', (e) => {
    if (e.inputType?.startsWith('delete') && /\D$/.test(phone.value)) return; // даём стирать скобки/дефисы
    phone.value = order.maskPhone(phone.value);
  });

  form().addEventListener('input', (e) => {
    if (e.target.getAttribute('aria-invalid')) {
      e.target.removeAttribute('aria-invalid');
      const err = $(`#e-${e.target.name}`);
      if (err) err.textContent = '';
    }
  });
  form().addEventListener('submit', onSubmit);
  setupStreetSuggest();

  $$('dialog').forEach((d) => {
    d.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(d); });
    d.addEventListener('click', (e) => { if (e.target === d) closeDialog(d); }); // клик по фону
    enableSwipe(d);
  });

  // Если перешли на ПК-ширину с открытой шторкой корзины - закрыть её (корзина видна сбоку).
  mqDesktop.addEventListener('change', () => { if (mqDesktop.matches) closeDialog($('#dlg-cart'), true); });

  // Вернулись из WhatsApp - освежить статус.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderStatus(); });
}

// =========================================================
// подсветка текущей категории
// =========================================================

function setActiveCat(id) {
  $$('#catnav .chip').forEach((c) => {
    const on = c.dataset.cat === id;
    if (on) {
      c.setAttribute('aria-current', 'true');
      const list = $('#catnav');
      if (list.scrollWidth > list.clientWidth) {
        list.scrollTo({ left: c.offsetLeft - 16, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      }
    } else c.removeAttribute('aria-current');
  });
}

function setupScrollSpy() {
  const sections = $$('#cat-hits, .menu-section');
  let current = null;
  const update = () => {
    const line = $('.topbar').offsetHeight + 120; // линия чуть ниже шапки и чипсов
    let id = sections[0]?.dataset.cat;
    for (const s of sections) {
      if (s.getBoundingClientRect().top <= line) id = s.dataset.cat;
      else break;
    }
    if (id && id !== current) { current = id; setActiveCat(id); }
  };
  // 9 замеров на событие - дёшево, троттлинг не нужен.
  addEventListener('scroll', update, { passive: true });
  update();
}

// =========================================================
// тост
// =========================================================

let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  clearTimeout(toastTimer);
  if (el.showPopover) {
    // Переоткрываем, чтобы тост оказался поверх последней открытой шторки.
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
    toastTimer = setTimeout(() => el.hidePopover(), 2600);
  } else {
    el.style.display = 'block';
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
  }
}
