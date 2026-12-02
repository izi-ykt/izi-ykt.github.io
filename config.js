// config.js — все константы бизнеса в одном месте.
// Модуль без зависимостей. Меняйте значения здесь, код трогать не нужно.
// Пометка [ЗАГЛУШКА] — данные, которые нужно уточнить у izi.

export const CONFIG = Object.freeze({
  brand: 'izi',
  tagline: 'Доставка еды в Якутске',

  // WhatsApp: только цифры, с кодом страны, без «+».
  // [ЗАГЛУШКА] для демо — номер izi; поставьте свой для теста, потом верните.
  whatsapp: '79142744778',

  // Telegram: username без «@». Пустая строка — кнопка скрыта.
  telegram: '', // [ЗАГЛУШКА]

  phone: '+7 914 274 47 78',
  phoneHref: 'tel:+79142744778',
  email: 'iziykt.2026@yandex.ru',
  address: 'Якутск, ул. Петра Алексеева, 77',
  mapUrl: 'https://2gis.ru/yakutsk/firm/70000001119443291',

  // Время работы по Якутску (UTC+9) — считается в этом поясе на любом устройстве.
  timezone: 'Asia/Yakutsk',
  hours: { open: '11:00', close: '23:00' }, // по табличке на фото в 2ГИС

  // Доставка. null = «уточнит оператор».
  delivery: {
    minOrder: null, // [ЗАГЛУШКА] ₽
    fee: null,      // [ЗАГЛУШКА] ₽
    freeFrom: null, // [ЗАГЛУШКА] ₽
    zone: 'Якутск — зону уточнит оператор', // [ЗАГЛУШКА]
    eta: '60–90 мин', // [ЗАГЛУШКА]
  },

  // По карточке 2ГИС: карта, наличные, перевод, QR-код.
  payments: ['Наличные', 'Картой', 'Перевод', 'QR-код'],

  // Акция: 6 крылышек за 1 ₽ от суммы заказа.
  promo: Object.freeze({
    threshold: 1200,
    price: 1,
    title: '6 крылышек за 1 ₽',
    itemTitle: 'Акция: 6 крылышек',
    flavors: Object.freeze(['барбекю', 'острые', 'хрустящие', 'терияки']),
  }),

  // Ключи localStorage (версия в имени — чтобы безопасно менять формат).
  storage: Object.freeze({
    cart: 'izi.cart.v1',
    customer: 'izi.customer.v1',
    lastOrder: 'izi.lastOrder.v1',
    install: 'izi.install.v1',
  }),
});
