/*!
 * ============================================================================
 *  حقوق الملكية © 2026 — جميع الحقوق محفوظة للمالك: aalnhmy176@gmail.com
 * ============================================================================
 */
(function () {
  'use strict';
  var OWNER = 'aalnhmy176@gmail.com';
  var PRODUCT = 'Dental Lab Pro';
  var YEAR = '2026';
  /* الدومينات المسموح بتشغيل النظام عليها عند تفعيل القفل */
  var ALLOWED_HOSTS = [
    'dental-lab-2dc84.web.app',
    'dental-lab-2dc84.firebaseapp.com',
    'localhost',
    '127.0.0.1'
  ];
  /* اجعلها false أثناء التطوير أو العرض داخل المنصة، واجعلها true عند النشر على الدومين المخصص لقفل التشغيل عليه */
  var ENFORCE_DOMAIN_LOCK = false;

  var host = location.hostname;
  var okHost = ALLOWED_HOSTS.indexOf(host) !== -1 || /\.github\.io$/.test(host);
  if (ENFORCE_DOMAIN_LOCK && !okHost) {
    document.documentElement.innerHTML =
      '<body style="font-family:sans-serif;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;direction:rtl">' +
      '<div><h2>نسخة غير مصرّح بها</h2><p>هذا النظام محمي بحقوق الملكية © ' +
      YEAR +
      '.<br>تواصل مع المالك للحصول على ترخيص.</p></div></body>';
    throw new Error('Unauthorized host');
  }

  if (!Object.getOwnPropertyDescriptor(window, '__COPYRIGHT__')) {
    Object.defineProperty(window, '__COPYRIGHT__', {
      value: Object.freeze({ owner: OWNER, product: PRODUCT, year: YEAR }),
      writable: false,
      configurable: false
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.querySelector('meta[name="copyright"]')) {
      var m = document.createElement('meta');
      m.name = 'copyright';
      m.content = '© ' + YEAR + ' ' + OWNER + ' — All rights reserved';
      document.head.appendChild(m);
    }
    if (!document.getElementById('copyright-footer')) {
      var f = document.createElement('div');
      f.id = 'copyright-footer';
      f.setAttribute('aria-hidden', 'true');
      f.style.cssText =
        'position:fixed;bottom:2px;right:6px;font:10px Cairo,sans-serif;color:rgba(100,116,139,.55);z-index:5;pointer-events:none';
      f.textContent = '© ' + YEAR + ' ' + PRODUCT;
      document.body.appendChild(f);
      new MutationObserver(function () {
        if (!document.getElementById('copyright-footer') && document.body) {
          document.body.appendChild(f);
        }
      }).observe(document.body, { childList: true });
    }
  });

  var KEY = 'lab_login_guard_v1';
  function read() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}');
    } catch (e) {
      return {};
    }
  }
  function write(o) {
    try {
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) {}
  }

  window.LabGuard = {
    lockedFor: function () {
      var s = read();
      var left = Math.ceil(((s.until || 0) - Date.now()) / 1000);
      return left > 0 ? left : 0;
    },
    fail: function () {
      var s = read();
      s.n = (s.n || 0) + 1;
      if (s.n >= 5) {
        s.until = Date.now() + Math.min(15 * 60, 30 * Math.pow(2, s.n - 5)) * 1000;
      }
      write(s);
    },
    ok: function () {
      write({});
    },
    mailCooldown: function (name, seconds) {
      var k = 'lab_mail_cd_' + name;
      var last = +localStorage.getItem(k) || 0;
      var left = Math.ceil((last + seconds * 1000 - Date.now()) / 1000);
      if (left > 0) return left;
      try {
        localStorage.setItem(k, String(Date.now()));
      } catch (e) {}
      return 0;
    }
  };
})();
