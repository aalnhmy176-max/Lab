// ==================== رسالة طلب سداد (قابلة للتخصيص) ====================
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // القالب الافتراضي + المتغيرات (تظهر في «مركز تخصيص قوالب الرسائل» كخيار رقم 6)
  DEFAULT_MSG_TEMPLATES.payment_request = [
    '{اسم_المعمل} - طلب سداد مستحقات',
    'التاريخ: {التاريخ}',
    'عزيزنا {اسم_الطبيب}،',
    'السلام عليكم ورحمة الله وبركاته،',
    'نفيدكم بأن الرصيد المستحق لحسابكم لدينا: {الرصيد_المستحق}',
    'المبلغ المطلوب سداده: {المبلغ_المطلوب}',
    '{آخر_دفعة}',
    '{موعد_السداد}',
    '{بيانات_السداد}',
    '{الملاحظة}',
    'نأمل التكرّم بالسداد في أقرب وقت، ونحن في خدمتكم لأي استفسار.',
    '{بيانات_المعمل}',
    'شاكرين تعاونكم'
  ].join('\n');
  TEMPLATE_TAGS_MAP.payment_request = [
    ['{اسم_المعمل}', 'اسم المعمل'], ['{التاريخ}', 'التاريخ'], ['{اسم_الطبيب}', 'اسم الطبيب'],
    ['{الرصيد_المستحق}', 'الرصيد المستحق'], ['{المبلغ_المطلوب}', 'المبلغ المطلوب'],
    ['{آخر_دفعة}', 'آخر دفعة مستلمة'], ['{موعد_السداد}', 'موعد السداد'], ['{بيانات_السداد}', 'بيانات السداد (حساب/محفظة)'],
    ['{الملاحظة}', 'الملاحظة'], ['{بيانات_المعمل}', 'عنوان وهاتف المعمل']
  ];
  $('msg-template-selector').insertAdjacentHTML('beforeend', '<option value="payment_request">6. رسالة طلب سداد (للطبيب)</option>');

  const lastPayment = id => (appData.transactions || []).filter(t => t.type === 'doctor_payment' && t.partyId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];

  window.formatPaymentRequestMessage = function (tpl, doc, o) {
    const lp = lastPayment(doc.id);
    const rep = {
      '{اسم_المعمل}': appData.settings.labName || '', '{التاريخ}': localToday(), '{اسم_الطبيب}': doc.name || '',
      '{الرصيد_المستحق}': formatMoney(o.balance), '{المبلغ_المطلوب}': formatMoney(o.amount),
      '{آخر_دفعة}': lp ? `آخر دفعة مستلمة: ${formatMoney(lp.amount)} بتاريخ ${lp.date}` : '',
      '{موعد_السداد}': o.due ? `آخر موعد للسداد: ${o.due}` : '',
      '{بيانات_السداد}': String(o.payinfo || '').trim(),
      '{الملاحظة}': o.note ? `ملاحظة: ${o.note}` : '',
      '{بيانات_المعمل}': getLabContactLine() || ''
    };
    const optional = ['{آخر_دفعة}', '{موعد_السداد}', '{بيانات_السداد}', '{الملاحظة}', '{بيانات_المعمل}']; // السطر الفارغ يُحذف كاملاً
    let t = String(tpl).split('\n').filter(l => !optional.some(k => l.includes(k) && !rep[k])).join('\n');
    Object.keys(rep).forEach(k => { t = t.split(k).join(rep[k]); });
    return cleanRenderedMessage(t);
  };

  // معاينة القالب داخل مركز التخصيص
  const _prev = window.updateMsgTemplatePreview;
  window.updateMsgTemplatePreview = function () {
    if ($('msg-template-selector').value !== 'payment_request') return _prev();
    const doc = appData.doctors.find(d => getDoctorBalance(d.id) > 0) || appData.doctors[0] || { id: '', name: 'د. طارق الحمادي' };
    const bal = doc.id ? getDoctorBalance(doc.id) : 120000, b = bal > 0 ? bal : 120000;
    const d = new Date(); d.setDate(d.getDate() + 7);
    $('msg-template-preview').textContent = formatPaymentRequestMessage($('custom-case-msg-template').value, doc, { balance: b, amount: b, due: d.toLocaleDateString('en-CA'), note: '', payinfo: appData.settings.paymentInfo || 'حساب الكريمي: 123456 باسم المعمل' });
  };
  const _saveT = window.saveMsgTemplate;
  window.saveMsgTemplate = function () { const back = returnAfterTemplateModal; _saveT(); if (back === 'payreq') { openModal('payreq-modal'); build(); } };

  // ---------- نافذة طلب السداد ----------
  let mode = 'full';
  const html = `
  <div id="payreq-modal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 hidden items-center justify-center p-4 overflow-y-auto">
    <div class="bg-white w-full max-w-md rounded-3xl p-5 shadow-2xl space-y-3.5 my-auto max-h-[92vh] overflow-y-auto">
      <div class="flex items-center justify-between pb-3 border-b border-slate-100">
        <h3 class="font-bold text-base text-slate-800 flex items-center gap-2"><i class="ph-fill ph-hand-coins text-amber-600 text-xl"></i> رسالة طلب سداد</h3>
        <button type="button" onclick="closeModal('payreq-modal')" class="p-1.5 rounded-xl bg-slate-100 text-slate-500"><i class="ph-bold ph-x"></i></button>
      </div>
      <div>
        <div class="flex items-center justify-between mb-1">
          <label class="block text-xs font-bold text-slate-600">الطبيب</label>
          <button type="button" id="pr-next" onclick="czPayreqNext()" class="text-[11px] font-bold text-dental-700 bg-dental-50 border border-dental-200 rounded-lg px-2 py-0.5 active:scale-95">الطبيب المدين التالي ›</button>
        </div>
        <select id="pr-doctor" onchange="czPayreqChange()" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-dental-600"></select>
      </div>
      <div id="pr-info" class="rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between bg-rose-50 border border-rose-100 text-rose-700"></div>
      <div>
        <label class="block text-xs font-bold text-slate-600 mb-1">المبلغ المطلوب</label>
        <div id="pr-mode" class="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
          <button type="button" data-mode="full" onclick="czPayreqMode('full')">كامل الرصيد المستحق</button>
          <button type="button" data-mode="custom" onclick="czPayreqMode('custom')">مبلغ محدد</button>
        </div>
        <input type="number" id="pr-amount" min="0" step="any" inputmode="decimal" oninput="czPayreqChange(true)" placeholder="أدخل المبلغ المطلوب" style="display:none" class="mt-2 w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-dental-600" />
      </div>
      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">آخر موعد للسداد <span class="text-slate-400 font-normal">(اختياري)</span></label>
          <input type="date" id="pr-due" oninput="czPayreqChange(true)" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-dental-600" />
          <div class="flex gap-1 mt-1.5 flex-wrap">
            <button type="button" onclick="czPayreqDue(0)" class="text-[10px] font-bold bg-slate-100 text-slate-600 rounded-md px-1.5 py-0.5">بدون</button>
            <button type="button" onclick="czPayreqDue(3)" class="text-[10px] font-bold bg-slate-100 text-slate-600 rounded-md px-1.5 py-0.5">٣ أيام</button>
            <button type="button" onclick="czPayreqDue(7)" class="text-[10px] font-bold bg-slate-100 text-slate-600 rounded-md px-1.5 py-0.5">أسبوع</button>
            <button type="button" onclick="czPayreqDue(15)" class="text-[10px] font-bold bg-slate-100 text-slate-600 rounded-md px-1.5 py-0.5">١٥ يوم</button>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">ملاحظة <span class="text-slate-400 font-normal">(اختياري)</span></label>
          <input type="text" id="pr-note" oninput="czPayreqChange(true)" placeholder="مثال: تذكير ثانٍ" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-dental-600" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-600 mb-1">بيانات السداد <span class="text-slate-400 font-normal">(حساب/محفظة، تُحفظ وتُدرج في الرسالة)</span></label>
        <textarea id="pr-payinfo" rows="2" oninput="czPayreqChange(true)" onchange="czPayreqSavePayInfo()" placeholder="مثال: الكريمي 123456 / محفظة جوالي 777000111 باسم المعمل" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs leading-relaxed focus:outline-none focus:border-dental-600"></textarea>
      </div>
      <div>
        <div class="flex items-center justify-between mb-1">
          <label class="text-xs font-bold text-slate-700">نص الرسالة (قابل للتعديل قبل الإرسال):</label>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="czPayreqEditTpl()" class="text-[11px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold px-2 py-0.5 rounded-lg flex items-center gap-1"><i class="ph-bold ph-chat-teardrop-text"></i> تخصيص القالب</button>
            <button type="button" onclick="czPayreqCopy()" class="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2 py-0.5 rounded-lg flex items-center gap-1"><i class="ph-bold ph-copy"></i> نسخ</button>
          </div>
        </div>
        <textarea id="pr-text" rows="9" oninput="czPayreqLinks()" class="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs leading-relaxed focus:outline-none focus:border-dental-600"></textarea>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <a id="pr-sms" href="#" onclick="czPayreqSent()" class="bg-sky-600 hover:bg-sky-700 text-white font-bold py-3 rounded-2xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition text-xs"><i class="ph-fill ph-chat-text text-base"></i> إرسال SMS</a>
        <a id="pr-wa" href="#" target="_blank" onclick="czPayreqSent()" class="bg-[#25D366] hover:opacity-90 text-white font-bold py-3 rounded-2xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition text-xs"><i class="ph-fill ph-whatsapp-logo text-base"></i> إرسال واتساب</a>
      </div>
    </div>
  </div>`;
  document.body.insertAdjacentHTML('beforeend', html);

  const ON = 'bg-white text-dental-800 shadow-sm', OFF = 'text-slate-500';
  const doc = () => appData.doctors.find(d => d.id === $('pr-doctor').value);
  function paintMode() { document.querySelectorAll('#pr-mode button').forEach(b => { const on = b.dataset.mode === mode; b.className = 'py-2 rounded-xl text-xs font-extrabold transition active:scale-95 ' + (on ? ON : OFF); }); $('pr-amount').style.display = mode === 'custom' ? '' : 'none'; }

  function build(keepText) {
    const d = doc(); if (!d) return;
    const bal = getDoctorBalance(d.id), amt = mode === 'custom' ? (Number($('pr-amount').value) || 0) : Math.max(bal, 0);
    const info = $('pr-info'), pos = bal > 0;
    info.className = 'rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between border ' + (pos ? 'bg-rose-50 border-rose-100 text-rose-700' : 'bg-emerald-50 border-emerald-100 text-emerald-700');
    info.innerHTML = `<span>${pos ? 'الرصيد المستحق' : (bal < 0 ? 'رصيد دائن للطبيب' : 'لا يوجد رصيد مستحق')}: <strong>${esc(formatMoney(Math.abs(bal)))}</strong></span>` + (d.lastPayReq ? `<span class="text-[10px] font-semibold text-slate-500">آخر طلب سداد: ${esc(d.lastPayReq)}</span>` : '');
    if (!keepText) $('pr-text').value = formatPaymentRequestMessage(getMessageTemplate('payment_request'), d, { balance: bal, amount: amt, due: $('pr-due').value, note: $('pr-note').value.trim(), payinfo: $('pr-payinfo').value });
    czPayreqLinks();
  }
  window.czPayreqChange = function () { build(false); };
  window.czPayreqMode = function (m) { mode = m; paintMode(); if (m === 'custom') $('pr-amount').focus(); build(false); };
  window.czPayreqDue = function (days) {
    if (!days) { $('pr-due').value = ''; } else { const d = new Date(); d.setDate(d.getDate() + days); $('pr-due').value = d.toLocaleDateString('en-CA'); }
    build(false);
  };
  window.czPayreqSavePayInfo = function () { appData.settings.paymentInfo = $('pr-payinfo').value.trim(); saveData(); };
  window.czPayreqLinks = function () {
    const d = doc(), ph = czCleanPhone(d ? d.phone : ''), t = encodeURIComponent($('pr-text').value);
    $('pr-sms').href = ph ? `sms:${ph}?body=${t}` : `sms:?body=${t}`;
    $('pr-wa').href = ph ? `https://wa.me/${ph}?text=${t}` : `https://wa.me/?text=${t}`;
  };
  window.czPayreqSent = function () { const d = doc(); if (!d) return; d.lastPayReq = localToday(); saveData(); setTimeout(() => build(true), 50); };
  window.czPayreqCopy = function () {
    const txt = $('pr-text').value; if (!txt) return;
    const ok = () => showToast('تم نسخ رسالة طلب السداد');
    navigator.clipboard ? navigator.clipboard.writeText(txt).then(ok).catch(() => { $('pr-text').select(); document.execCommand('copy'); ok(); }) : ($('pr-text').select(), document.execCommand('copy'), ok());
  };
  window.czPayreqEditTpl = function () {
    closeModal('payreq-modal'); returnAfterTemplateModal = 'payreq';
    $('msg-template-selector').value = 'payment_request'; onTemplateTypeChange(); openModal('msg-template-modal');
  };
  window.czPayreqNext = function () {
    const debtors = appData.doctors.filter(d => getDoctorBalance(d.id) > 0); if (!debtors.length) { showToast('لا يوجد أطباء عليهم رصيد مستحق', 'error'); return; }
    const i = debtors.findIndex(d => d.id === $('pr-doctor').value);
    $('pr-doctor').value = debtors[(i + 1) % debtors.length].id; build(false);
  };
  window.openPaymentRequestModal = function (docId) {
    if (!appData.doctors || !appData.doctors.length) { showToast('لا يوجد أطباء مسجلون بعد', 'error'); return; }
    $('pr-doctor').innerHTML = appData.doctors.map(d => `<option value="${d.id}">${d.name} — ${formatMoney(getDoctorBalance(d.id))}</option>`).join('');
    $('pr-doctor').value = docId || appData.doctors.find(d => getDoctorBalance(d.id) > 0)?.id || appData.doctors[0].id;
    mode = 'full'; paintMode(); $('pr-amount').value = ''; $('pr-due').value = ''; $('pr-note').value = ''; $('pr-payinfo').value = appData.settings.paymentInfo || '';
    $('pr-next').style.display = appData.doctors.filter(d => getDoctorBalance(d.id) > 0).length > 1 ? '' : 'none';
    build(false); openModal('payreq-modal');
  };
  paintMode();
})();

