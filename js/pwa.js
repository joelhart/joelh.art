(function () {
  // Register Service Worker for offline play
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function (err) {
        console.warn('Service worker registration failed:', err);
      });
    });
  }

  // Offline status indicator
  function createOfflineBanner() {
    var existing = document.getElementById('pwa-offline-banner');
    if (existing) return existing;

    var banner = document.createElement('div');
    banner.id = 'pwa-offline-banner';
    banner.className = 'fixed bottom-4 left-4 z-50 hidden items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-amber-500/20 safe-bottom';
    banner.innerHTML =
      '<span class="h-2 w-2 rounded-full bg-slate-950 animate-pulse"></span>' +
      '<span>Offline Mode &mdash; Playing from cached library</span>';
    document.body.appendChild(banner);
    return banner;
  }

  function updateOnlineStatus() {
    var banner = createOfflineBanner();
    if (navigator.onLine) {
      banner.classList.add('hidden');
      banner.classList.remove('flex');
    } else {
      banner.classList.remove('hidden');
      banner.classList.add('flex');
    }
  }

  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);

  // Install prompt & iOS Safari Add-to-Home-Screen guide
  var deferredPrompt = null;
  var isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  var isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  function renderInstallUI() {
    var slot = document.getElementById('pwa-install-slot');
    if (!slot) return;

    if (isStandalone) {
      slot.innerHTML = '';
      return;
    }

    if (deferredPrompt) {
      slot.innerHTML =
        '<button id="pwa-install-btn" type="button" class="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-amber-500/15 hover:bg-amber-400 transition-colors cursor-pointer">' +
        '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>' +
        '<span>Install App</span>' +
        '</button>';
      var btn = document.getElementById('pwa-install-btn');
      if (btn) {
        btn.addEventListener('click', function () {
          if (!deferredPrompt) return;
          deferredPrompt.prompt();
          deferredPrompt.userChoice.then(function (choice) {
            if (choice && choice.outcome === 'accepted') {
              deferredPrompt = null;
              isStandalone = true;
              renderInstallUI();
            }
          });
        });
      }
      return;
    }

    if (isIOS) {
      slot.innerHTML =
        '<button id="pwa-ios-install-btn" type="button" class="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer">' +
        '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>' +
        '<span>Install on iPhone</span>' +
        '</button>';

      var iosBtn = document.getElementById('pwa-ios-install-btn');
      if (iosBtn) {
        iosBtn.addEventListener('click', openIOSModal);
      }
      return;
    }

    slot.innerHTML = '';
  }

  function openIOSModal() {
    var existing = document.getElementById('pwa-ios-modal');
    if (existing) {
      existing.classList.remove('hidden');
      existing.classList.add('flex');
      return;
    }

    var modal = document.createElement('div');
    modal.id = 'pwa-ios-modal';
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4';
    modal.innerHTML =
      '<div class="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl text-left">' +
      '  <div class="flex items-center justify-between mb-3">' +
      '    <h3 class="text-lg font-bold text-white">Install on iPhone</h3>' +
      '    <button id="pwa-ios-close-x" type="button" class="text-slate-400 hover:text-white p-1 cursor-pointer" aria-label="Close">' +
      '      <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>' +
      '    </button>' +
      '  </div>' +
      '  <p class="text-sm text-slate-300 mb-4">Add the Game Library to your Home Screen to play offline anytime without an internet connection:</p>' +
      '  <ol class="space-y-3 text-sm text-slate-300 mb-5">' +
      '    <li class="flex items-start gap-2.5">' +
      '      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-400 text-xs font-bold">1</span>' +
      '      <span>Open this page in <strong>Safari</strong>, then tap the <strong>Share</strong> button <span class="inline-flex items-center align-middle text-amber-400"><svg class="w-4 h-4 inline" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg></span> at the bottom of the screen.</span>' +
      '    </li>' +
      '    <li class="flex items-start gap-2.5">' +
      '      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-400 text-xs font-bold">2</span>' +
      '      <span>Scroll down and tap <strong>Add to Home Screen</strong>.</span>' +
      '    </li>' +
      '    <li class="flex items-start gap-2.5">' +
      '      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-400 text-xs font-bold">3</span>' +
      '      <span>Tap <strong>Add</strong>, then open the app once from your Home Screen while online so all games finish caching for offline play.</span>' +
      '    </li>' +
      '  </ol>' +
      '  <button id="pwa-ios-close-btn" type="button" class="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer">Got it</button>' +
      '</div>';

    document.body.appendChild(modal);

    function closeModal() {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
    document.getElementById('pwa-ios-close-x').addEventListener('click', closeModal);
    document.getElementById('pwa-ios-close-btn').addEventListener('click', closeModal);
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    renderInstallUI();
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    isStandalone = true;
    renderInstallUI();
  });

  document.addEventListener('DOMContentLoaded', function () {
    updateOnlineStatus();
    renderInstallUI();
  });
})();
