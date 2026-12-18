/* ===== تطوير الشاشة الرئيسية: إضافات فقط، لا تغيير في المنطق المحاسبي ===== */
(function(){
  'use strict';
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); };
  var num = function(v){ return Number(v) || 0; };
  var fmt = function(v){ return (typeof formatMoney === 'function') ? formatMoney(v) : String(v); };
  var short = function(v){ v = num(v); var a = Math.abs(v);
    if (a >= 1e6) return (v/1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/,'') + 'M';
    if (a >= 1e3) return (v/1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/,'') + 'K';
    return String(Math.round(v)); };
  var teethOf = function(c){ return c.kind === 'removable' ? 0 : num(c.teethCount); };
  var pad = function(n){ return (n < 10 ? '0' : '') + n; };
  var ymd = function(d){ return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
  var isIn = function(t){ return t.type === 'doctor_payment' || t.type === 'income'; };
  var isOut = function(t){ return t.type === 'expense' || t.type === 'supplier_payment' || t.type === 'worker_payout'; };
  var card = 'bg-white rounded-2xl shadow-sm border border-slate-100';

  function today(){ return (typeof localToday === 'function') ? localToday() : ymd(new Date()); }

  function renderDebtors(){
    var el = document.getElementById('ux-debtors'); if (!el) return;
    var list = appData.doctors.map(function(d){ return { d: d, b: getDoctorBalance(d.id) }; })
      .filter(function(x){ return x.b > 0; }).sort(function(a,b){ return b.b - a.b; }).slice(0, 5);
    var total = list.reduce(function(s,x){ return s + x.b; }, 0);
    var head = '<div class="flex items-center justify-between mb-2.5"><h2 class="text-sm font-bold text-slate-700 flex items-center gap-1.5"><i class="ph-fill ph-warning-circle text-amber-500"></i> أعلى الأطباء مديونية</h2>' +
      '<button onclick="switchTab(\'entities\',\'doctors\')" class="text-xs font-bold text-dental-700">كل الأطباء</button></div>';
    if (!list.length){
      el.innerHTML = head + '<div class="' + card + ' p-4 text-center text-xs text-slate-400">لا توجد مستحقات على الأطباء حالياً</div>'; return;
    }
    var max = list[0].b || 1;
    el.innerHTML = head + '<div class="' + card + ' p-3 space-y-3">' + list.map(function(x){
      var pct = Math.max(6, Math.round(x.b / max * 100));
      return '<div><div class="flex items-center justify-between gap-2">' +
        '<div class="min-w-0"><div class="font-bold text-xs text-slate-800 truncate">' + esc(x.d.name) + '</div>' +
        '<div class="text-[11px] font-extrabold text-amber-600">' + esc(fmt(x.b)) + '</div></div>' +
        '<button onclick="openPaymentRequestModal(\'' + esc(x.d.id) + '\')" class="shrink-0 bg-amber-50 text-amber-700 border border-amber-200 rounded-xl px-2.5 py-1.5 text-[11px] font-bold active:scale-95 flex items-center gap-1"><i class="ph-bold ph-paper-plane-tilt"></i> طلب سداد</button></div>' +
        '<div class="h-1.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden"><div style="width:' + pct + '%;height:100%;border-radius:9999px;background:linear-gradient(90deg,#f59e0b,#fb923c);transition:width .6s cubic-bezier(.2,1,.3,1)"></div></div></div>';
    }).join('') + '<div class="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]"><span class="text-slate-500 font-semibold">إجمالي أعلى ' + list.length + '</span><span class="font-extrabold text-slate-800">' + esc(fmt(total)) + '</span></div></div>';
  }

  function renderWeek(){
    var el = document.getElementById('ux-week-chart'); if (!el) return;
    var days = [], now = new Date(); now.setHours(12,0,0,0);
    for (var i = 6; i >= 0; i--){ var d = new Date(now); d.setDate(now.getDate() - i); days.push(d); }
    var rows = days.map(function(d){
      var k = ymd(d);
      var work = appData.cases.filter(function(c){ return c.date === k; }).reduce(function(s,c){ return s + num(c.total); }, 0);
      var coll = appData.transactions.filter(function(t){ return t.date === k && t.type === 'doctor_payment'; }).reduce(function(s,t){ return s + num(t.amount); }, 0);
      var lab; try { lab = d.toLocaleDateString('ar-YE', { weekday: 'short' }); } catch(e){ lab = String(d.getDate()); }
      return { work: work, coll: coll, lab: lab };
    });
    var max = Math.max.apply(null, rows.map(function(r){ return Math.max(r.work, r.coll); }).concat([1]));
    var H = 84;
    var tw = rows.reduce(function(s,r){ return s + r.work; }, 0), tc = rows.reduce(function(s,r){ return s + r.coll; }, 0);
    var head = '<div class="flex items-center justify-between mb-2.5"><h2 class="text-sm font-bold text-slate-700 flex items-center gap-1.5"><i class="ph-fill ph-chart-bar text-teal-600"></i> آخر 7 أيام</h2>' +
      '<div class="flex items-center gap-2.5 text-[10px] font-bold text-slate-500"><span class="flex items-center gap-1"><i style="width:8px;height:8px;border-radius:3px;background:#14b8a6;display:inline-block"></i>قيمة الحالات</span><span class="flex items-center gap-1"><i style="width:8px;height:8px;border-radius:3px;background:#10b981;opacity:.55;display:inline-block"></i>المقبوض</span></div></div>';
    el.innerHTML = head + '<div class="' + card + ' p-3.5"><div dir="ltr" style="display:flex;align-items:flex-end;justify-content:space-between;gap:6px;height:' + (H + 4) + 'px">' +
      rows.map(function(r){
        var hw = r.work ? Math.max(4, Math.round(r.work / max * H)) : 2, hc = r.coll ? Math.max(4, Math.round(r.coll / max * H)) : 2;
        return '<div style="flex:1;display:flex;align-items:flex-end;justify-content:center;gap:3px;height:100%">' +
          '<div title="' + esc(fmt(r.work)) + '" style="width:42%;max-width:16px;height:' + hw + 'px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,#2dd4bf,#0d9488);transform-origin:bottom;animation:uxGrow .7s cubic-bezier(.2,1.2,.3,1) backwards"></div>' +
          '<div title="' + esc(fmt(r.coll)) + '" style="width:42%;max-width:16px;height:' + hc + 'px;border-radius:6px 6px 2px 2px;background:#10b981;opacity:.55;transform-origin:bottom;animation:uxGrow .7s .06s cubic-bezier(.2,1.2,.3,1) backwards"></div></div>';
      }).join('') + '</div>' +
      '<div dir="ltr" style="display:flex;justify-content:space-between;gap:6px;margin-top:6px">' +
      rows.map(function(r){ return '<div style="flex:1;text-align:center;font-size:10px;font-weight:700;color:#64748b">' + esc(r.lab) + '</div>'; }).join('') + '</div>' +
      '<div class="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-slate-100 text-[11px]"><div><span class="text-slate-500 block">قيمة الحالات</span><span class="font-extrabold text-teal-700">' + esc(fmt(tw)) + '</span></div>' +
      '<div><span class="text-slate-500 block">المقبوض من الأطباء</span><span class="font-extrabold text-emerald-700">' + esc(fmt(tc)) + '</span></div></div></div>';
  }

  function renderMonth(){
    var el = document.getElementById('ux-month-compare'); if (!el) return;
    var now = new Date(); now.setHours(12,0,0,0);
    var cur = now.getFullYear() + '-' + pad(now.getMonth()+1);
    var pv = new Date(now.getFullYear(), now.getMonth()-1, 15); var prev = pv.getFullYear() + '-' + pad(pv.getMonth()+1);
    var calc = function(p){
      var cs = appData.cases.filter(function(c){ return String(c.date || '').slice(0,7) === p; });
      return { cases: cs.length, teeth: cs.reduce(function(s,c){ return s + teethOf(c); }, 0), value: cs.reduce(function(s,c){ return s + num(c.total); }, 0),
        coll: appData.transactions.filter(function(t){ return String(t.date || '').slice(0,7) === p && t.type === 'doctor_payment'; }).reduce(function(s,t){ return s + num(t.amount); }, 0) };
    };
    var a = calc(cur), b = calc(prev);
    var delta = function(x, y){
      if (!y && !x) return '<span class="text-slate-400">—</span>';
      if (!y) return '<span class="text-emerald-600">جديد</span>';
      var p = Math.round((x - y) / y * 100);
      return '<span class="' + (p >= 0 ? 'text-emerald-600' : 'text-rose-500') + '">' + (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p) + '%</span>';
    };
    var row = function(label, x, y, money){
      return '<div class="flex items-center justify-between py-2 border-b border-slate-100 last:border-0"><span class="text-[11px] text-slate-500 font-semibold">' + label + '</span>' +
        '<div class="text-left"><div class="text-xs font-extrabold text-slate-800">' + esc(money ? fmt(x) : x) + '</div>' +
        '<div class="text-[10px] font-bold">' + delta(x, y) + ' <span class="text-slate-400 font-medium">عن ' + esc(money ? fmt(y) : y) + '</span></div></div></div>';
    };
    el.innerHTML = '<div class="flex items-center justify-between mb-2.5"><h2 class="text-sm font-bold text-slate-700 flex items-center gap-1.5"><i class="ph-fill ph-trend-up text-indigo-500"></i> هذا الشهر مقارنة بالسابق</h2>' +
      '<button onclick="switchTab(\'statements\')" class="text-xs font-bold text-dental-700">التقارير</button></div>' +
      '<div class="' + card + ' px-3.5 py-1">' + row('عدد الحالات', a.cases, b.cases, false) + row('الأسنان المنجزة', a.teeth, b.teeth, false) +
      row('قيمة الحالات', a.value, b.value, true) + row('المقبوض من الأطباء', a.coll, b.coll, true) + '</div>';
  }

  /* بحث سريع: مريض / طبيب / رقم إرسالية / رقم إشعار / نوع التركيبة */
  var AR = /[\u064B-\u065F\u0670\u0640]/g;
  var nrm = function(s){ return String(s == null ? '' : s).replace(AR,'').replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و').replace(/[٠-٩]/g,function(c){ return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).toLowerCase().trim(); };
  window.uxQuickSearch = function(q){
    var box = document.getElementById('ux-search-results'); if (!box) return;
    var n = nrm(q);
    if (!n){ box.classList.add('hidden'); box.innerHTML = ''; return; }
    var toks = n.split(/\s+/).filter(Boolean);
    var hits = appData.cases.filter(function(c){
      var doc = appData.doctors.find(function(d){ return d.id === c.doctorId; });
      var hay = nrm([c.patientName, doc ? doc.name : '', c.prosthesisType, c.receiptNo, c.dispatchNo, c.sendNo, c.note, c.date].join(' '));
      return toks.every(function(t){ return hay.indexOf(t) > -1; });
    }).reverse().slice(0, 6);
    box.classList.remove('hidden');
    if (!hits.length){ box.innerHTML = '<div class="' + card + ' p-4 text-center text-xs text-slate-400">لا توجد نتائج مطابقة</div>'; return; }
    box.innerHTML = hits.map(function(c){
      var doc = appData.doctors.find(function(d){ return d.id === c.doctorId; });
      return '<div onclick="openCaseReceipt(\'' + esc(c.id) + '\')" class="' + card + ' p-3 flex items-center justify-between active:scale-[0.99] transition cursor-pointer">' +
        '<div class="min-w-0"><div class="flex items-center gap-1.5"><span class="text-[11px] font-bold bg-dental-50 text-dental-700 px-2 py-0.5 rounded-md">#' + esc(c.receiptNo) + '</span>' +
        '<span class="font-bold text-xs text-slate-800 truncate">' + esc(c.patientName) + '</span></div>' +
        '<div class="text-[11px] text-slate-500 mt-0.5 truncate">' + esc(doc ? doc.name : 'طبيب') + ' • ' + esc(c.prosthesisType) + ' • ' + esc(c.date) + '</div></div>' +
        '<div class="font-extrabold text-xs text-dental-700 shrink-0 mr-2">' + esc(fmt(c.total)) + '</div></div>';
    }).join('');
  };

  function renderAll(){
    try { renderDebtors(); renderWeek(); renderMonth(); } catch (e) { if (window.console) console.warn('ux-home', e); }
    var q = document.getElementById('ux-quick-search');
    if (q && q.value) { try { window.uxQuickSearch(q.value); } catch(e){} }
  }
  window.uxRenderHome = renderAll;

  /* ربط خفيف: بعد كل رسم للوحة الرئيسية الأصلية نرسم الإضافات */
  if (typeof window.renderDashboard === 'function' && !window.renderDashboard.__ux){
    var orig = window.renderDashboard;
    var wrapped = function(){ var r = orig.apply(this, arguments); renderAll(); return r; };
    wrapped.__ux = true;
    window.renderDashboard = wrapped;
  }
  /* حركة نمو الأعمدة */
  var st = document.createElement('style');
  st.textContent = '@keyframes uxGrow{from{transform:scaleY(.05);opacity:.3}to{transform:scaleY(1);opacity:1}}@media (prefers-reduced-motion:reduce){[style*="uxGrow"]{animation:none!important}}';
  document.head.appendChild(st);
  renderAll();
})();
