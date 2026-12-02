// app.js - точка входа: запуск интерфейса, service worker, баннер установки.
// Зависит от: config, ui. Сам ничего не рендерит, кроме баннера установки.

import { CONFIG } from './config.js';
import { init } from './ui.js';

const KEY = CONFIG.storage.install;
const banner = document.getElementById('install');
const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let deferredPrompt = null;

const readState = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
const writeState = (patch) => {
  try { localStorage.setItem(KEY, JSON.stringify({ ...readState(), ...patch })); } catch { /* ignore */ }
};

// Баннер «Установите izi» - только после первого заказа, не при входе.
function maybeShowInstall() {
  const st = readState();
  if (!st.ordered || st.dismissed || isStandalone()) return;
  if (!deferredPrompt && !isIOS) return;
  const btn = document.getElementById('install-btn');
  if (isIOS && !deferredPrompt) {
    document.getElementById('install-hint').textContent = 'Нажмите «Поделиться» → «На экран Домой»';
    btn.hidden = true;
  } else {
    btn.hidden = false;
  }
  banner.hidden = false;
}

function hideInstall(dismiss) {
  banner.hidden = true;
  if (dismiss) writeState({ dismissed: true });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // не показываем системное предложение при входе
  deferredPrompt = e;
  maybeShowInstall();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  hideInstall(true);
});

document.getElementById('install-btn').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  hideInstall(outcome === 'accepted');
});
document.getElementById('install-close').addEventListener('click', () => hideInstall(true));

init({
  onOrderSent() {
    writeState({ ordered: true });
    // Показать после закрытия окна «Заказ собран», чтобы не перекрывать его.
    document.getElementById('dlg-checkout')
      .addEventListener('close', () => setTimeout(maybeShowInstall, 400), { once: true });
  },
});

maybeShowInstall();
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
