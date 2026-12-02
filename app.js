// app.js - точка входа: запуск интерфейса, service worker, баннер установки.
// Зависит от: config, ui. Сам рендерит только баннер установки и окно «Как добавить на экран „Домой“».

import { CONFIG } from './config.js';
import { init, openDialog, closeDialog } from './ui.js';

const KEY = CONFIG.storage.install;
const banner = document.getElementById('install');
const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const UA = navigator.userAgent;
const isIOS = /iphone|ipad|ipod/i.test(UA)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(UA);
// Встроенные браузеры соцсетей и мессенджеров: оттуда на экран «Домой» не добавить.
const isInApp = /FBAN|FBAV|Instagram|VKAndroidApp|vkclient|Line\/|MicroMessenger|Telegram|OKApp|WhatsApp/i.test(UA);
const SESSION_KEY = 'izi.install.hidden'; // «✕» прячет баннер до следующего открытия сайта

let deferredPrompt = null;

const readState = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
const writeState = (patch) => {
  try { localStorage.setItem(KEY, JSON.stringify({ ...readState(), ...patch })); } catch { /* ignore */ }
};
const hiddenThisVisit = () => {
  try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch { return false; }
};

// Chrome, Firefox, Edge на iPhone: «Поделиться» у них в адресной строке, а не внизу, как в Safari.
const isIOSOtherBrowser = /CriOS|FxiOS|EdgiOS|YaBrowser/i.test(UA);
const guide = document.getElementById('dlg-install');

/** Кнопка браузера, как она выглядит на экране, - чтобы шаг было легко узнать. */
const key = (icon) => `<span class="gi-key"><svg class="ico" aria-hidden="true"><use href="#i-${icon}"/></svg></span>`;

/** Шаги «как добавить на экран „Домой“» - под конкретный телефон и браузер. */
function installSteps() {
  if (deferredPrompt) {
    return [
      'Нажмите <b>«Установить»</b> ниже',
      'Подтвердите в&nbsp;окне браузера',
      'Иконка izi появится на&nbsp;экране - заказ в&nbsp;одно касание',
    ];
  }
  const add = isIOS
    ? [
      `Пролистайте вниз и&nbsp;выберите ${key('add-square')} <b>«На&nbsp;экран „Домой“»</b>`,
      'Нажмите <b>«Добавить»</b> - готово',
    ]
    : [
      'Выберите <b>«Добавить на&nbsp;главный экран»</b> или&nbsp;<b>«Установить приложение»</b>',
      'Подтвердите - <b>«Добавить»</b>',
    ];
  if (isInApp) {
    return isIOS
      ? [`Откройте сайт в&nbsp;${key('compass')} <b>Safari</b>: меню ${key('dots-h')} → «Открыть в&nbsp;Safari»`,
        `Нажмите ${key('share')} <b>«Поделиться»</b>`, ...add]
      : [`Откройте сайт в&nbsp;браузере: меню ${key('dots-v')} → <b>«Открыть в&nbsp;браузере»</b>`,
        `Там откройте меню ${key('dots-v')}`, ...add];
  }
  if (isIOS) {
    return [
      isIOSOtherBrowser
        ? `Нажмите ${key('share')} <b>«Поделиться»</b> в&nbsp;адресной строке`
        : `Нажмите ${key('share')} <b>«Поделиться»</b> внизу экрана. Не&nbsp;видно - сначала&nbsp;${key('dots-h')}`,
      ...add,
    ];
  }
  return [`Откройте меню браузера ${key('dots-v')} - вверху или внизу справа`, ...add];
}

function renderGuide() {
  const steps = installSteps();
  document.getElementById('gi-steps').innerHTML = steps.map((s) => `<li><span>${s}</span></li>`).join('');
  document.getElementById('gi-install').hidden = !deferredPrompt;
  return steps.length;
}

// Баннер «Добавьте izi на экран „Домой“» - сразу при открытии сайта на телефоне (iOS и Android, любой браузер).
function maybeShowInstall() {
  if (!(isIOS || isAndroid) || isStandalone() || readState().installed || hiddenThisVisit()) return;
  const n = renderGuide();
  // Есть кнопка «Установить» - места мало: короткий заголовок, без иконки (см. styles.css).
  banner.querySelector('.install__title').textContent = deferredPrompt ? 'Приложение izi' : 'Добавьте izi на телефон';
  banner.querySelector('.install__link').firstChild.textContent = deferredPrompt ? 'Подробнее' : `Как добавить - ${n} шага`;
  document.getElementById('install-btn').hidden = !deferredPrompt; // кнопка - только где браузер умеет ставить сам
  banner.hidden = false;
}

function hideInstall({ installed = false } = {}) {
  banner.hidden = true;
  if (guide.open) closeDialog(guide, installed);
  if (installed) writeState({ installed: true });
  else try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // вместо системного окна - наш баннер с кнопкой
  deferredPrompt = e;
  maybeShowInstall();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  hideInstall({ installed: true });
});

async function promptInstall() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  if (outcome === 'accepted') hideInstall({ installed: true });
  else maybeShowInstall(); // отказались - остаётся подсказка с ручными шагами, без кнопки
}
document.getElementById('install-btn').addEventListener('click', promptInstall);
document.getElementById('gi-install').addEventListener('click', promptInstall);
// Тап в любом месте баннера (кроме «Установить» и «✕») - открыть пошаговую инструкцию.
banner.addEventListener('click', (e) => {
  if (e.target.closest('#install-btn, #install-close')) return;
  renderGuide();
  openDialog(guide);
});
document.getElementById('install-close').addEventListener('click', () => hideInstall());

init();

setTimeout(maybeShowInstall, 600); // чуть позже первого кадра - чтобы баннер «въехал», а не мелькнул
hideSplash();

// Заставка (только в установленном приложении): держим не меньше 1,2 с от запуска,
// чтобы логотип успел «вдохнуть», ждём шрифт (но не дольше 1,5 с) и плавно убираем.
function hideSplash() {
  const el = document.getElementById('splash');
  if (!el) return;
  const done = () => {
    el.classList.add('is-hidden');
    document.querySelector('meta[name="theme-color"]').content = '#FC5D02';
    setTimeout(() => el.remove(), 600);
  };
  if (!document.documentElement.classList.contains('is-pwa')) { el.remove(); return; }
  if (location.hash === '#cart') { done(); return; } // ярлык «Корзина» - сразу к делу
  const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
  Promise.all([
    sleep(Math.max(0, 1200 - performance.now())),
    Promise.race([document.fonts?.ready, sleep(1500)]),
  ]).then(done);
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW:', err));
  });
}
