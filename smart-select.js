// ==================== القوائم المنسدلة الذكية: بحث + شاشة سفلية للهاتف + تنقل بالكيبورد ====================
// تُحسِّن كل <select> تلقائياً (حتى التي تُنشأ لاحقاً) مع إبقاء العنصر الأصلي كما هو،
// فتبقى كل العمليات والقيم والأحداث (onchange) والتحقق (required) تعمل كما كانت.
(function () {
  'use strict';
  if (window.__ssInit) return; window.__ssInit = true;

  const CHEV = '<svg class="ss-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  const CHECK = '<svg class="ss-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const IND = '٠١٢٣٤٥٦٧٨٩', PER = '۰۱۲۳۴۵۶۷۸۹';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // توحيد الحروف العربية للبحث: همزات، تاء مربوطة، ياء/ألف مقصورة، التشكيل، الأرقام الهندية
  function normMap(s) {
    s = String(s == null ? '' : s); let n = '', idx = [];
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      if (/[\u064B-\u065F\u0670\u0640]/.test(c)) continue;
      if (/[أإآٱ]/.test(c)) c = 'ا'; else if (c === 'ة') c = 'ه'; else if (c === 'ى' || c === 'ئ') c = 'ي'; else if (c === 'ؤ') c = 'و';
      else if (IND.indexOf(c) > -1) c = String(IND.indexOf(c)); else if (PER.indexOf(c) > -1) c = String(PER.indexOf(c));
      n += c.toLowerCase(); idx.push(i);
    }
    return { n, idx };
  }
  const norm = s => normMap(s).n;

  function hl(text, toks) {
    if (!toks.length) return esc(text);
    const { n, idx } = normMap(text), mark = new Uint8Array(text.length);
    toks.forEach(t => { if (!t) return; let p = n.indexOf(t); while (p > -1) { for (let k = p; k < p + t.length; k++) mark[idx[k]] = 1; p = n.indexOf(t, p + t.length); } });
    let out = '', on = false;
    for (let i = 0; i < text.length; i++) {
      if (mark[i] && !on) { out += '<mark class="ss-hl">'; on = true; } else if (!mark[i] && on) { out += '</mark>'; on = false; }
      out += esc(text[i]);
    }
    return out + (on ? '</mark>' : '');
  }

  // معلومة ثانوية للأطراف (العيادة / التخصص) من بيانات النظام
  function entityOf(value) {
    if (!value || typeof appData === 'undefined' || !appData) return null;
    for (const k of ['doctors', 'suppliers', 'workers']) {
      const e = (appData[k] || []).find(x => x.id === value);
      if (e) return e;
    }
    return null;
  }
  const initial = name => { const t = String(name || '').replace(/^(د\.|م\.|الدكتور|الدكتورة|الأستاذ|الاستاذ|المهندس|شركة|مؤسسة)\s*/, '').trim(); return (t[0] || String(name || '?')[0] || '?'); };

  function buildItems(sel) {
    const out = [];
    const add = (o, grp) => {
      if (o.hidden || (sel.required && o.value === '')) return;
      const text = o.textContent.trim(), ent = entityOf(o.value);
      const it = { index: o.index, value: o.value, text, disabled: o.disabled, empty: o.value === '', sub: ent && ent.extra ? String(ent.extra) : '', avatar: !!ent, main: text, code: '', price: '' };
      const m = text.match(/^\[([^\]]+)\]\s*(.+)$/);
      if (m) { it.code = m[1]; it.main = m[2]; }
      if (/item/i.test(sel.id)) { // الأصناف: الاسم + السعر في شارة منفصلة
        const p = it.main.match(/\s*\(([^()]*\d[^()]*)\)\s*$/);
        if (p) { it.price = p[1]; it.main = it.main.slice(0, p.index); }
      }
      it.n = norm(text + ' ' + it.sub + ' ' + it.code + ' ' + it.price);
      it.group = grp; out.push(it);
    };
    Array.from(sel.children).forEach(ch => {
      if (ch.tagName === 'OPTION') add(ch, '');
      else if (ch.tagName === 'OPTGROUP') Array.from(ch.children).forEach(o => o.tagName === 'OPTION' && add(o, ch.label || ''));
    });
    return out;
  }

  // ---------- طبقة القائمة (واحدة مشتركة) ----------
  let layer, panel, head, titleEl, input, xBtn, listEl, footEl, cur = null;
  const isMobile = () => window.matchMedia('(max-width: 640px)').matches;
  const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

  function ensureLayer() {
    if (layer) return;
    layer = document.createElement('div'); layer.className = 'ss-layer';
    layer.innerHTML = '<div class="ss-backdrop"></div><div class="ss-panel" role="listbox">' +
      '<div class="ss-head"><span class="ss-title"></span><button type="button" class="ss-close" aria-label="إغلاق">✕</button></div>' +
      '<div class="ss-search">' + SEARCH + '<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="ابحث بالاسم أو الرمز..."><button type="button" class="ss-x" aria-label="مسح">✕</button></div>' +
      '<div class="ss-list"></div><div class="ss-foot" hidden></div></div>';
    document.body.appendChild(layer);
    panel = layer.querySelector('.ss-panel'); head = layer.querySelector('.ss-head'); titleEl = layer.querySelector('.ss-title');
    input = layer.querySelector('input'); xBtn = layer.querySelector('.ss-x'); listEl = layer.querySelector('.ss-list'); footEl = layer.querySelector('.ss-foot');
    layer.querySelector('.ss-backdrop').addEventListener('click', () => close(true));
    layer.querySelector('.ss-close').addEventListener('click', () => close(true));
    input.addEventListener('input', () => { xBtn.classList.toggle('ss-on', !!input.value); render(true); });
    xBtn.addEventListener('click', () => { input.value = ''; xBtn.classList.remove('ss-on'); render(true); input.focus(); });
    listEl.addEventListener('click', e => { const r = e.target.closest('.ss-opt'); if (!r || !cur) return; const it = cur.view[+r.dataset.v]; if (it && !it.disabled) choose(it); });
    listEl.addEventListener('mousemove', e => { const r = e.target.closest('.ss-opt'); if (!r || !cur || r.classList.contains('ss-act')) return; setActive(+r.dataset.v, false); });
    footEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !cur) return; const fn = cur.st.action && cur.st.action.fn; close(false); if (fn) try { fn(); } catch (_) { } });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', () => { if (cur) place(); });
    document.addEventListener('scroll', e => { if (cur && !isMobile() && !panel.contains(e.target)) place(); }, true);
    if (window.visualViewport) { visualViewport.addEventListener('resize', () => cur && isMobile() && place()); visualViewport.addEventListener('scroll', () => cur && isMobile() && place()); }
  }

  function selectable() { return cur.view.map((v, i) => (v && !v.disabled) ? i : -1).filter(i => i > -1); }

  function render(resetActive) {
    const raw = norm(input.value).trim(), toks = raw ? raw.split(/\s+/) : [];
    let items = cur.items.filter(it => toks.every(t => it.n.indexOf(t) > -1));
    if (toks.length) { // الأقرب أولاً: يبدأ بالكلمة المكتوبة ثم بداية كلمة ثم أي موضع
      const sc = it => { const t = toks[0], n = it.n; return n.startsWith(t) ? 0 : (n.indexOf(' ' + t) > -1 ? 1 : 2); };
      items = items.map((it, i) => ({ it, i, s: sc(it) })).sort((a, b) => a.s - b.s || a.i - b.i).map(x => x.it);
    }
    cur.view = []; let html = '', lastGrp = null;
    items.forEach(it => {
      if (it.empty && toks.length) return;
      if (it.group && it.group !== lastGrp && !toks.length) html += '<div class="ss-group">' + esc(it.group) + '</div>';
      lastGrp = it.group;
      const vi = cur.view.length; cur.view.push(it);
      const selected = it.index === cur.st.sel.selectedIndex;
      html += '<div class="ss-opt' + (selected ? ' ss-sel' : '') + (it.disabled ? ' ss-dis' : '') + (it.empty ? ' ss-ph' : '') + '" data-v="' + vi + '" role="option" aria-selected="' + selected + '">' +
        (it.avatar ? '<span class="ss-av">' + esc(initial(it.text)) + '</span>' : '') +
        (it.code ? '<span class="ss-code">' + esc(it.code) + '</span>' : '') +
        '<span class="ss-txt"><div class="ss-main">' + hl(it.main || it.text, toks) + '</div>' + (it.sub ? '<div class="ss-sub">' + hl(it.sub, toks) + '</div>' : '') + '</span>' +
        (it.price ? '<span class="ss-price">' + esc(it.price) + '</span>' : '') + (selected ? CHECK : '') + '</div>';
    });
    if (!cur.view.length) html = '<div class="ss-empty">لا توجد نتائج مطابقة' + (raw ? ' لـ «' + esc(input.value.trim()) + '»' : '') + '</div>';
    listEl.innerHTML = html;
    const sl = selectable();
    if (resetActive || cur.active == null || sl.indexOf(cur.active) < 0) {
      const selIdx = cur.view.findIndex(v => v.index === cur.st.sel.selectedIndex && !v.empty);
      cur.active = (!toks.length && selIdx > -1) ? selIdx : (sl[0] != null ? sl[0] : null);
    }
    setActive(cur.active, true);
    footEl.hidden = !cur.st.action; if (cur.st.action) footEl.innerHTML = '<button type="button">+ ' + esc(cur.st.action.label) + '</button>';
  }

  function setActive(vi, scroll) {
    if (!cur) return; cur.active = vi;
    listEl.querySelectorAll('.ss-act').forEach(n => n.classList.remove('ss-act'));
    const el = vi == null ? null : listEl.querySelector('.ss-opt[data-v="' + vi + '"]');
    if (el) { el.classList.add('ss-act'); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
  }

  function place() {
    if (!cur) return;
    const mob = isMobile(); layer.classList.toggle('ss-mobile', mob);
    const vv = window.visualViewport;
    if (mob) {
      layer.style.top = (vv ? vv.offsetTop : 0) + 'px'; layer.style.height = (vv ? vv.height : window.innerHeight) + 'px'; layer.style.bottom = 'auto';
      panel.style.maxHeight = ''; return;
    }
    layer.style.top = '0'; layer.style.height = '100%'; layer.style.bottom = '0';
    const r = cur.st.btn.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    const w = Math.min(Math.max(r.width, 280), vw - 16);
    let left = r.right - w; left = Math.max(8, Math.min(left, vw - w - 8));
    const below = vh - r.bottom - 10, above = r.top - 10, up = below < 230 && above > below, mh = Math.max(160, Math.min(380, up ? above : below));
    panel.style.width = w + 'px'; panel.style.left = left + 'px'; panel.style.right = 'auto'; panel.style.maxHeight = mh + 'px';
    if (up) { panel.style.top = 'auto'; panel.style.bottom = (vh - r.top + 6) + 'px'; } else { panel.style.bottom = 'auto'; panel.style.top = (r.bottom + 6) + 'px'; }
  }

  function open(st) {
    if (st.btn.disabled) return;
    ensureLayer(); if (cur) close(false);
    const items = buildItems(st.sel);
    const nSel = items.filter(i => !i.empty && !i.disabled).length;
    cur = { st, items, view: [], active: null };
    const showSearch = nSel >= 5 || (/doctor|party|entity|item|account|vault/i.test(st.sel.id) && nSel >= 2);
    layer.querySelector('.ss-search').style.display = showSearch ? '' : 'none';
    titleEl.textContent = st.title();
    input.value = ''; xBtn.classList.remove('ss-on');
    layer.classList.add('ss-show'); st.btn.classList.add('ss-open'); st.btn.setAttribute('aria-expanded', 'true');
    place(); render(true);
    if (showSearch && (!isTouch() || nSel >= 5 || !/vault/i.test(st.sel.id))) { input.focus({ preventScroll: true }); setTimeout(() => cur && input.focus({ preventScroll: true }), 60); } // تظهر لوحة المفاتيح فوراً على الجوال
    else if (!showSearch) panel.setAttribute('tabindex', '-1');
  }

  function close(restoreFocus) {
    if (!cur) return; const st = cur.st; cur = null;
    layer.classList.remove('ss-show'); st.btn.classList.remove('ss-open'); st.btn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) st.btn.focus({ preventScroll: true });
  }

  function choose(it) {
    const st = cur.st, sel = st.sel, changed = sel.selectedIndex !== it.index;
    close(true);
    if (changed) {
      sel.selectedIndex = it.index; st.btn.classList.remove('ss-invalid');
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function onKey(e) {
    if (!cur) return;
    const sl = selectable(), pos = sl.indexOf(cur.active);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (sl.length) setActive(sl[Math.min(sl.length - 1, pos + 1)], true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (sl.length) setActive(sl[Math.max(0, pos - 1)], true); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const it = cur.view[cur.active]; if (it && !it.disabled) choose(it); }
    else if (e.key === 'Tab') { close(false); }
  }

  // ---------- تحسين select واحد ----------
  const ACTIONS = {
    'case-doctor': { label: 'إضافة طبيب جديد', fn: () => window.openEntityModal && openEntityModal('doctor') },
    'case-item-select': { label: 'إضافة صنف جديد', fn: () => window.czQuickAddItem && czQuickAddItem() }
  };

  function enhance(sel) {
    if (sel._ss || sel.multiple || sel.size > 1 || sel.hasAttribute('data-ss-skip')) return;
    const btn = document.createElement('button'); btn.type = 'button';
    btn.className = (sel.className || '').replace(/(^|\s)hidden(\s|$)/g, ' ') + ' ss-trigger';
    btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    if (sel.title) btn.title = sel.title;
    const st = { sel, btn, action: ACTIONS[sel.id] || null };
    st.title = () => {
      const box = sel.closest('div'), lb = box && box.querySelector('label');
      const t = lb ? lb.textContent.replace(/[*(（].*$/, '').replace(/\*/g, '').trim() : '';
      return t || 'اختيار';
    };
    st.refresh = () => {
      const o = sel.options[sel.selectedIndex], ph = !sel.value || !o;
      const ent = !ph ? entityOf(sel.value) : null;
      const txt = o ? o.textContent.trim() : (sel.options.length ? '' : 'لا توجد خيارات');
      btn.innerHTML = '<span class="ss-label' + (ph ? ' ss-ph' : '') + '">' + esc(txt || 'اختر...') + (ent && ent.extra ? '<span class="ss-tsub">· ' + esc(ent.extra) + '</span>' : '') + '</span>' + CHEV;
      btn.disabled = sel.disabled;
      const hidden = sel.classList.contains('hidden') || sel.hidden || sel.style.display === 'none';
      btn.style.display = hidden ? 'none' : '';
      if (cur && cur.st === st) { cur.items = buildItems(sel); render(false); }
    };
    sel.parentNode.insertBefore(btn, sel.nextSibling);
    sel.classList.add('ss-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true'); sel._ss = st;
    btn.addEventListener('click', () => (cur && cur.st === st) ? close(true) : open(st));
    btn.addEventListener('keydown', e => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !cur) { e.preventDefault(); open(st); } });
    sel.addEventListener('focus', () => btn.focus());
    sel.addEventListener('invalid', e => {
      e.preventDefault(); btn.classList.remove('ss-invalid'); void btn.offsetWidth; btn.classList.add('ss-invalid');
      btn.focus({ preventScroll: true }); btn.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (window.showToast) try { showToast('يرجى اختيار: ' + st.title(), 'error'); } catch (_) { }
    });
    new MutationObserver(() => st.refresh()).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'disabled', 'hidden'] });
    st.refresh();
  }

  // أي تعيين برمجي لـ select.value / selectedIndex يُحدِّث الواجهة فوراً
  ['value', 'selectedIndex'].forEach(p => {
    const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, p);
    if (!d || !d.set) return;
    Object.defineProperty(HTMLSelectElement.prototype, p, { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { d.set.call(this, v); if (this._ss) this._ss.refresh(); } });
  });

  let queued = false;
  function scan() {
    queued = false;
    document.querySelectorAll('.ss-trigger').forEach(b => { const s = b.previousElementSibling; if (!s || !s._ss || !s.isConnected) b.remove(); });
    document.querySelectorAll('select:not(.ss-native)').forEach(enhance);
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
  scan();
  window.ssRefreshAll = () => document.querySelectorAll('select.ss-native').forEach(s => s._ss && s._ss.refresh());
})();

