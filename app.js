// app.js - точка входа: запуск интерфейса, service worker, баннер установки.
// Зависит от: config, ui. Сам ничего не рендерит, кроме баннера установки.

import { CONFIG } from './config.js';
import { init } from './ui.js';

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

/** Что делать, чтобы добавить сайт на экран «Домой», - под конкретный телефон и браузер. */
function installHint() {
  if (deferredPrompt) return 'Иконка на экране - заказ в одно касание';
  if (isInApp) {
    return isIOS
      ? 'Откройте сайт в Safari, затем «Поделиться» → «На экран „Домой“»'
      : 'Откройте сайт в браузере (⋮ → «Открыть в браузере»), затем «Добавить на главный экран»';
  }
  if (isIOS) return 'Нажмите «Поделиться» → «На экран „Домой“»';
  return 'Меню браузера ⋮ → «Добавить на главный экран»';
}

// Баннер «Добавьте izi на экран „Домой“» - сразу при открытии сайта на телефоне (iOS и Android, любой браузер).
function maybeShowInstall() {
  if (!(isIOS || isAndroid) || isStandalone() || readState().installed || hiddenThisVisit()) return;
  document.getElementById('install-hint').textContent = installHint();
  document.getElementById('install-btn').hidden = !deferredPrompt; // кнопка - только где браузер умеет ставить сам
  banner.hidden = false;
}

function hideInstall({ installed = false } = {}) {
  banner.hidden = true;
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

document.getElementById('install-btn').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  if (outcome === 'accepted') hideInstall({ installed: true });
  else maybeShowInstall(); // отказались - остаётся подсказка без кнопки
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
