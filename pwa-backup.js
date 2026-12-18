/* =====================================================================
   PWA: تسجيل Service Worker + زر التثبيت + نسخة أمان ثانية (IndexedDB)
   ===================================================================== */
(function () {
  const LS_KEY = 'dental_lab_pro_v4';
  const toast = (m, t) => { try { if (typeof showToast === 'function') showToast(m, t); } catch (e) {} };

  /* ---------- 1) Service Worker (يعمل على HTTPS أو localhost فقط) ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'activated' && navigator.serviceWorker.controller) toast('تم تحديث التطبيق. أعد فتحه للحصول على آخر نسخة');
          });
        });
      }).catch(e => console.warn('SW:', e));
    });
  }

  /* ---------- 2) زر التثبيت ---------- */
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  let deferred = null;
  const dismissed = () => { try { return localStorage.getItem('pwa_install_dismissed') === '1'; } catch (e) { return false; } };
  function bar(html, onInstall) {
    if (document.getElementById('pwa-install-bar') || standalone() || dismissed()) return;
    const b = document.createElement('div');
    b.id = 'pwa-install-bar';
    b.setAttribute('dir', 'rtl');
    b.style.cssText = 'position:fixed;z-index:9999;right:12px;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));max-width:420px;margin:auto;' +
      'background:#0f766e;color:#fff;border-radius:16px;padding:10px 12px;display:flex;align-items:center;gap:8px;font:700 12px Cairo,Tahoma,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25)';
    b.innerHTML = '<span style="flex:1;line-height:1.6">' + html + '</span>' +
      (onInstall ? '<button id="pwa-do" style="background:#fff;color:#0f766e;border:0;border-radius:10px;padding:6px 12px;font:800 12px Cairo,Tahoma,sans-serif">تثبيت</button>' : '') +
      '<button id="pwa-x" aria-label="إغلاق" style="background:transparent;color:#fff;border:0;font-size:18px;padding:0 4px">✕</button>';
    document.body.appendChild(b);
    b.querySelector('#pwa-x').onclick = () => { try { localStorage.setItem('pwa_install_dismissed', '1'); } catch (e) {} b.remove(); };
    if (onInstall) b.querySelector('#pwa-do').onclick = () => { b.remove(); onInstall(); };
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferred = e;
    bar('ثبّت النظام كتطبيق على جهازك ليعمل بملء الشاشة وبدون إنترنت', async () => {
      deferred.prompt(); try { await deferred.userChoice; } catch (x) {} deferred = null;
    });
  });
  window.addEventListener('appinstalled', () => { const b = document.getElementById('pwa-install-bar'); if (b) b.remove(); toast('تم تثبيت التطبيق'); });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone()) {
    window.addEventListener('load', () => setTimeout(() => bar('للتثبيت على الآيفون: اضغط زر المشاركة <b>⎋</b> ثم «إضافة إلى الشاشة الرئيسية»', null), 2500));
  }

  /* ---------- 3) نسخة أمان ثانية في IndexedDB (إضافة إلى localStorage) ---------- */
  const DB = 'lab_safety_mirror', ST = 'kv';
  function idb() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbGet(k) { const db = await idb(); return new Promise((res, rej) => { const q = db.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
  async function idbSet(k, v) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(ST, 'readwrite'); t.objectStore(ST).put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }

  let lastMirrored = null, mirrorReady = false;
  async function mirrorNow() {
    if (!mirrorReady) return;
    try {
      const raw = (window.LabStore && window.LabStore.mode === 'idb') ? window.LabStore.lastText : localStorage.getItem(LS_KEY);
      if (!raw || raw === lastMirrored) return;
      const prev = await idbGet('latest');
      // نسخة سابقة تُحفظ مرة كل ساعة على الأكثر للتراجع عند الحاجة
      if (prev && (!(await idbGet('prev')) || Date.now() - (prev.at || 0) > 3600000)) await idbSet('prev', prev);
      await idbSet('latest', { at: Date.now(), raw });
      lastMirrored = raw;
    } catch (e) { /* التخزين الاحتياطي اختياري */ }
  }
  setInterval(mirrorNow, 5000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') mirrorNow(); });
  window.addEventListener('pagehide', mirrorNow);

  async function checkRestore() {
    try {
      if (window.__lsWasEmpty) {
        const snap = await idbGet('latest');
        if (snap && snap.raw) {
          const parsed = JSON.parse(snap.raw);
          if (parsed && parsed.settings && Array.isArray(parsed.doctors)) {
            const when = new Date(snap.at).toLocaleString('ar-YE');
            const n = (parsed.cases || []).length, m = (parsed.transactions || []).length;
            if (typeof askConfirmation === 'function') {
              askConfirmation('استرجاع نسخة الأمان',
                `تم العثور على نسخة أمان محفوظة في هذا الجهاز بتاريخ ${when} (${n} حالة، ${m} حركة مالية) بينما بيانات التطبيق الحالية فارغة. هل تريد استرجاعها؟`,
                () => {
                  appData = parsed; auditBaseline('استرجاع'); saveData();
                  try { applyCustomization(); renderLabLogoInUI(); renderLabContactInUI(); switchTab('home'); } catch (e) {}
                  toast('تم استرجاع نسخة الأمان');
                });
            }
          }
        }
      }
    } catch (e) { console.warn('restore check', e); }
    mirrorReady = true;
  }
  const start = () => setTimeout(checkRestore, 800);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
