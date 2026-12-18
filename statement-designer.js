// ==================== مصمم الكشوف المتقدم ====================
const DSG_DEF = {align:'right', titleSize:0, border:'default', density:'normal', font:'', boxStyle:'default', boxCols:0, totBg:'#f0fdfa', accent:'', wm:'', wmOp:8, topNote:'', botNote:'', margin:0, boxLabels:{}, totals:{}, hideDash:true,
  order:['head','noteTop','boxes','totTop','table','totBot','noteBot']};
const DSG_CATS = [['doctor','كشف الطبيب'],['supplier','كشف المورد'],['worker','كشف العامل'],['cases','تقرير الحالات والأسنان'],['income','تقرير الدخل'],['expenses','تقرير المصروفات']];
const DSG_BLK = {head:'الترويسة (الشعار والاسم)', noteTop:'ملاحظة علوية', boxes:'مربعات الملخص', totTop:'الإجماليات العلوية', table:'الجدول', totBot:'الإجماليات السفلية', noteBot:'ملاحظة سفلية'};
const DSG_BOXES = ['إجمالي الأسنان','الرصيد السابق','إجمالي التكلفة','إجمالي الحالات','إجمالي المستحق','إجمالي المدفوع','الرصيد المتبقي'];
const DSG_TOT_DEF = {
  supplier:[{id:'a',label:'إجمالي مدين',src:'المدفوع',op:'sum',pos:'row',fmt:'money',suffix:''},{id:'b',label:'إجمالي دائن',src:'التكلفة',op:'sum',pos:'row',fmt:'money',suffix:''},{id:'c',label:'الرصيد النهائي',src:'الرصيد',op:'last',pos:'row',fmt:'money',suffix:''}]};
DSG_TOT_DEF.worker = DSG_TOT_DEF.supplier;
const dsgGet = () => Object.assign({}, DSG_DEF, appData.settings.dsg || {});
const dsgKey = cat => ({monthly_cases_teeth:'cases', monthly_income:'income', monthly_expenses:'expenses'}[cat]) || (['doctor','supplier','worker'].includes(cat) ? cat : null);
const dsgTotals = (cat, d) => (d.totals && d.totals[cat]) || DSG_TOT_DEF[cat] || [];

function czPreHeaders(tb, key){
  const hr = tb.querySelector('thead tr'); if(!hr) return;
  Array.from(hr.children).forEach(th => { if(!th.dataset.ck) th.dataset.ck = th.textContent.trim(); });
  if(key === 'supplier' || key === 'worker') Array.from(hr.children).forEach(th => {
    if(th.dataset.ck === 'التكلفة') th.textContent = 'دائن'; if(th.dataset.ck === 'المدفوع') th.textContent = 'مدين'; });
}
function czTotCollect(cont){
  const tb = cont.querySelector('table'), hr = tb && tb.querySelector('thead tr'); if(!hr) return null;
  const keys = Array.from(hr.children).map(th => th.dataset.ck || th.textContent.trim()), n = keys.length, out = {};
  keys.forEach(k => out[k] = {sum:0, count:0, last:0});
  tb.querySelectorAll('tbody tr').forEach(tr => {
    const c = tr.children; if(c.length !== n) return; const open = c[0].textContent.trim() === '-';
    keys.forEach((k, i) => { const v = parseFloat(c[i].textContent.trim().replace(/[^\d.\-]/g, '')); if(isNaN(v)) return;
      out[k].last = v; if(!open){ out[k].sum += v; out[k].count++; } });
  });
  return out;
}
const dsgVal = (t, data) => { const o = data && data[t.src]; return !o ? 0 : t.op === 'count' ? o.count : t.op === 'last' ? o.last : o.sum; };
const dsgFmt = (t, v) => t.fmt === 'num' ? Number(v).toLocaleString('en-US') + (t.suffix ? ' ' + t.suffix : '') : formatMoney(v);

function dsgCss(d){
  const S = t => '#statement-container ' + t + ',#print-area ' + t;
  let c = '#stmt-printable{position:relative}@media print{#print-area{position:absolute!important;top:0!important;left:0!important;margin:0!important}#print-area table{width:100%!important}#print-area .overflow-x-auto{overflow:visible!important}#print-area thead{display:table-header-group}#print-area tfoot,#print-area .cz-trow{display:table-footer-group}#print-area tr,#print-area .cz-bx>div{page-break-inside:avoid;break-inside:avoid}}';
  if(d.font) c += S('*') + `{font-family:${d.font}!important}`;
  if(d.border === 'grid') c += S('table') + '{border-collapse:collapse}' + S('th,td') + '{border:1px solid #94a3b8!important}';
  if(d.border === 'none') c += S('tr') + '{border:0!important}';
  if(d.density === 'compact') c += S('td') + '{padding-top:3px!important;padding-bottom:3px!important}';
  if(d.density === 'loose') c += S('td') + '{padding-top:13px!important;padding-bottom:13px!important}';
  if(d.boxStyle === 'square') c += S('.cz-bx>div') + '{border-radius:0!important}';
  if(d.boxStyle === 'outline') c += S('.cz-bx>div') + '{background:transparent!important;border:1.5px solid #64748b!important}';
  if(d.boxStyle === 'flat') c += S('.cz-bx>div') + '{border:none!important}';
  if(d.accent) c += S('.border-b-2') + `{border-color:${d.accent}!important}` + S('tfoot tr') + `{border-color:${d.accent}!important}`;
  if(d.margin > 0) c += `@media print{@page{margin:${d.margin}mm}}`;
  let st = document.getElementById('dsg-style'); if(!st){ st = document.createElement('style'); st.id = 'dsg-style'; document.head.appendChild(st); }
  st.textContent = c;
}

function dsgPost(){
  const cont = document.getElementById('statement-container'), pr = cont && cont.querySelector('#stmt-printable'); if(!pr) return;
  const cat = document.getElementById('stmt-category').value, d = dsgGet(), key = dsgKey(cat), isEnt = ['doctor','supplier','worker'].includes(cat);
  dsgCss(d);
  const head = pr.querySelector(':scope > div.border-b-2'), grid = pr.querySelector(':scope > .grid'), tb = pr.querySelector('table');
  const wrap = tb ? (tb.closest('.overflow-x-auto') || tb) : null;
  if(head){
    if(d.align === 'center') head.style.cssText += ';flex-direction:column;align-items:center;text-align:center;gap:6px';
    if(d.align === 'left') head.style.cssText += ';flex-direction:row-reverse';
    const h3 = head.querySelector('h3'); if(h3 && d.titleSize > 0) h3.style.fontSize = d.titleSize + 'px';
  }
  if(grid){
    grid.classList.add('cz-bx');
    grid.querySelectorAll(':scope > div').forEach(b => { const sp = b.querySelector('span'), nl = sp && d.boxLabels[sp.textContent.trim()]; if(nl) sp.textContent = nl; });
    if(d.boxCols > 0) grid.style.gridTemplateColumns = `repeat(${d.boxCols},minmax(0,1fr))`;
  }
  // الإجماليات
  const data = window._czTot, tots = key ? dsgTotals(key, d) : [], vis = (tb && tb._visKeys) || [];
  const rowT = tots.filter(t => t.pos === 'row' && vis.includes(t.src));
  const box = list => !list.length ? '' : '<div style="display:flex;flex-wrap:wrap;gap:8px">' + list.map(t =>
    `<div style="flex:1;min-width:110px;text-align:center;background:${d.totBg};border:1px solid #cbd5e1;border-radius:12px;padding:8px 6px"><div style="font-size:10px;font-weight:700;color:#475569">${esc(t.label)}</div><div style="font-size:13px;font-weight:800;color:#0f172a">${dsgFmt(t, dsgVal(t, data))}</div></div>`).join('') + '</div>';
  if(tb && d.hideDash !== false) tb.querySelectorAll('tbody td').forEach(td => { if(td.children.length === 0 && td.textContent.trim() === '-') td.textContent = ''; });
  if(rowT.length && tb){
    tb.insertAdjacentHTML('beforeend', `<tbody class="cz-trow"><tr style="background:${d.totBg};font-weight:800;border-top:2px solid ${d.accent || '#0f766e'}">` + vis.map(k =>
      `<td class="py-2 px-1 text-[11px]">${rowT.filter(t => t.src === k).map(t => `<div style="font-size:9px;color:#64748b">${esc(t.label)}</div><div>${dsgFmt(t, dsgVal(t, data))}</div>`).join('')}</td>`).join('') + '</tr></tbody>');
  }
  const mkDiv = (h, extra) => { const x = document.createElement('div'); x.innerHTML = h; x.style.cssText = extra || ''; return x; };
  const note = t => t ? mkDiv(esc(t), 'white-space:pre-line;font-size:12px;color:#334155') : null;
  const blocks = {head, noteTop: note(d.topNote), boxes: grid, table: wrap,
    totTop: tots.filter(t => t.pos === 'top').length ? mkDiv(box(tots.filter(t => t.pos === 'top'))) : null,
    totBot: tots.filter(t => t.pos === 'bottom' || (t.pos === 'row' && !vis.includes(t.src))).length ? mkDiv(box(tots.filter(t => t.pos === 'bottom' || (t.pos === 'row' && !vis.includes(t.src))))) : null,
    noteBot: note(['supplier','worker'].includes(cat) ? '' : d.botNote)};
  const foot = pr.querySelector(':scope > .stmt-footer');
  (d.order || DSG_DEF.order).forEach(k => { const b = blocks[k]; if(b) pr.insertBefore(b, foot); });
  if(d.wm) pr.insertAdjacentHTML('afterbegin', `<div style="position:absolute;left:0;right:0;top:38%;text-align:center;transform:rotate(-24deg);font-size:64px;font-weight:900;opacity:${(d.wmOp || 8) / 100};pointer-events:none;white-space:nowrap">${esc(d.wm)}</div>`);
}
const _dsgP = window.czProcessStatement;
window.czProcessStatement = function(){ _dsgP(); try{ dsgPost(); }catch(e){ console.error(e); } };

// ترحيل إعدادات كشف الحساب القديمة (ent) إلى كشف الطبيب
window.addEventListener('DOMContentLoaded', () => {
  const cu = appData.settings && appData.settings.custom;
  if(cu && cu.stmtCols && !cu.colsV3){ delete cu.stmtCols.supplier; delete cu.stmtCols.worker; cu.colsV3 = true; saveData(); }
  const dg = appData.settings && appData.settings.dsg; if(dg && dg.totals && !dg.v2){ delete dg.totals.supplier; delete dg.totals.worker; dg.v2 = true; saveData(); }
  if(cu && cu.stmtCols && cu.stmtCols.ent){ if(!cu.stmtCols.doctor) cu.stmtCols.doctor = cu.stmtCols.ent; delete cu.stmtCols.ent; saveData(); }
});

// ---------- واجهة المصمم ----------
let dsgCur = null, dsgCat = 'doctor';
document.body.insertAdjacentHTML('beforeend', '<div id="dsg-modal" class="hidden fixed inset-0 z-[70] bg-black/50 flex items-end sm:items-center justify-center"><div class="bg-white w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-4 space-y-3" id="dsg-body"></div></div>');
function openDsg(){
  dsgCat = dsgKey(document.getElementById('stmt-category').value) || 'doctor';
  dsgCur = JSON.parse(JSON.stringify(dsgGet())); dsgRender(); document.getElementById('dsg-modal').classList.remove('hidden');
}
function closeDsg(){ document.getElementById('dsg-modal').classList.add('hidden'); }
function dsgSet(i, f, v){ dsgCur.totals[dsgCat][i][f] = v; }
function dsgDel(i){ dsgCur.totals[dsgCat].splice(i, 1); dsgRender(); }
function dsgAdd(){ const c = czDef(dsgCat); dsgCur.totals[dsgCat].push({id:Date.now().toString(36), label:'إجمالي جديد', src:c[0][0], op:'sum', pos:'bottom', fmt:'money', suffix:''}); dsgRender(); }
function dsgAddItems(){ (appData.items || []).filter(i => i.kind !== 'removable').forEach(it => dsgCur.totals[dsgCat].push({id:Date.now().toString(36) + it.id, label:'إجمالي ' + it.name, src:'item:' + it.id, op:'sum', pos:'bottom', fmt:'num', suffix:'سن'})); dsgRender(); }
function dsgMove(i, dir){ const a = dsgCur.order, j = i + dir; if(j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; dsgRender(); }
function dsgRead(){ const g = id => document.getElementById(id); if(!g('dg-align')) return;
  Object.assign(dsgCur, {align:g('dg-align').value, titleSize:parseInt(g('dg-ts').value) || 0, border:g('dg-border').value, density:g('dg-dens').value, font:g('dg-font').value, boxStyle:g('dg-bs').value, boxCols:parseInt(g('dg-bc').value) || 0,
    totBg:g('dg-tbg').value, accent:g('dg-acc').value, wm:g('dg-wm').value.trim(), wmOp:parseInt(g('dg-wmo').value) || 8, margin:parseInt(g('dg-mg').value) || 0, hideDash:g('dg-hd').checked, topNote:g('dg-tn').value, botNote:g('dg-bn').value});
  dsgCur.boxLabels = {}; DSG_BOXES.forEach((b, i) => { const v = g('dg-bl' + i).value.trim(); if(v) dsgCur.boxLabels[b] = v; });
}
function dsgRender(){
  dsgRead();
  if(!dsgCur.totals[dsgCat]) dsgCur.totals[dsgCat] = JSON.parse(JSON.stringify(DSG_TOT_DEF[dsgCat] || []));
  const d = dsgCur, I = 'w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs';
  const sel = (id, o, cur, ev) => `<select id="${id}" ${ev || ''} class="${I}">${o.map(([v, t]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const lab = t => `<label class="block text-[11px] font-bold text-slate-600 mb-1">${t}</label>`;
  const sec = (t, b) => `<details open class="bg-slate-50 rounded-2xl border border-slate-200"><summary class="px-3 py-2 text-xs font-bold cursor-pointer">${t}</summary><div class="px-3 pb-3 space-y-2">${b}</div></details>`;
  const cols = czDef(dsgCat).map(x => [x[0], x[2]]);
  const rows = d.totals[dsgCat].map((t, i) => `<div class="bg-white border border-slate-200 rounded-xl p-2 space-y-1.5">
    <div class="flex gap-1.5"><input value="${esc(t.label)}" oninput="dsgSet(${i},'label',this.value)" placeholder="اسم الإجمالي" class="${I}"/><button type="button" onclick="dsgDel(${i})" class="px-2 bg-rose-50 text-rose-600 border border-rose-200 rounded-lg"><i class="ph-bold ph-trash"></i></button></div>
    <div class="grid grid-cols-2 gap-1.5">${sel('', cols, t.src, `onchange="dsgSet(${i},'src',this.value)"`)}${sel('', [['sum','مجموع العمود'],['count','عدد الخانات'],['last','آخر قيمة (رصيد)']], t.op, `onchange="dsgSet(${i},'op',this.value)"`)}
    ${sel('', [['top','أعلى الكشف'],['bottom','أسفل الكشف'],['row','صف أسفل الجدول تحت العمود']], t.pos, `onchange="dsgSet(${i},'pos',this.value)"`)}${sel('', [['money','مبلغ مالي'],['num','رقم عادي']], t.fmt, `onchange="dsgSet(${i},'fmt',this.value)"`)}</div>
    <input value="${esc(t.suffix)}" oninput="dsgSet(${i},'suffix',this.value)" placeholder="لاحقة بعد الرقم (مثل: سن) للرقم العادي" class="${I}"/></div>`).join('');
  const ord = d.order.map((k, i) => `<div class="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs"><span class="flex-1 font-semibold">${DSG_BLK[k]}</span><button type="button" onclick="dsgMove(${i},-1)" class="p-1"><i class="ph-bold ph-arrow-up"></i></button><button type="button" onclick="dsgMove(${i},1)" class="p-1"><i class="ph-bold ph-arrow-down"></i></button></div>`).join('');
  document.getElementById('dsg-body').innerHTML = `<div class="flex items-center justify-between"><h3 class="font-extrabold text-sm">🎨 مصمم الكشف</h3><button type="button" onclick="closeDsg()" class="p-1.5"><i class="ph-bold ph-x"></i></button></div>
  ${lab('الكشف المراد تصميمه')}${sel('dg-cat', DSG_CATS, dsgCat, `onchange="dsgRead();dsgCat=this.value;dsgRender()"`)}
  ${sec('الإجماليات (سمّها واختر العمود ومكانها)', rows + `<div class="flex gap-1.5"><button type="button" onclick="dsgAdd()" class="flex-1 bg-dental-600 text-white font-bold py-2 rounded-lg text-xs">＋ إضافة إجمالي</button>${dsgCat === 'doctor' ? '<button type="button" onclick="dsgAddItems()" class="flex-1 bg-white border border-dental-600 text-dental-700 font-bold py-2 rounded-lg text-xs">إجمالي أسنان لكل صنف</button>' : ''}</div><button type="button" onclick="closeDsg();openCustomizer()" class="w-full text-[11px] text-dental-700 font-bold underline">تسمية الأعمدة وإظهارها وترتيبها وإضافة أعمدة جديدة ←</button>`)}
  ${sec('ترتيب أقسام الكشف', ord)}
  ${sec('الشكل والتخطيط', `<div class="grid grid-cols-2 gap-2"><div>${lab('محاذاة الترويسة')}${sel('dg-align', [['right','يمين'],['center','وسط'],['left','يسار']], d.align)}</div><div>${lab('حجم اسم المعمل (px)')}<input id="dg-ts" type="number" value="${d.titleSize || ''}" placeholder="تلقائي" class="${I}"/></div>
  <div>${lab('حدود الجدول')}${sel('dg-border', [['default','افتراضي (خطوط أفقية)'],['grid','شبكة كاملة'],['none','بدون حدود']], d.border)}</div><div>${lab('كثافة الصفوف')}${sel('dg-dens', [['compact','مضغوطة'],['normal','عادية'],['loose','واسعة']], d.density)}</div>
  <div>${lab('الخط')}${sel('dg-font', [['','الافتراضي'],['Tahoma,sans-serif','Tahoma'],['Arial,sans-serif','Arial'],['"Traditional Arabic","Times New Roman",serif','Traditional Arabic'],['"Courier New",monospace','آلة كاتبة']], d.font)}</div><div>${lab('شكل المربعات')}${sel('dg-bs', [['default','افتراضي'],['square','حواف حادة'],['outline','إطار فقط'],['flat','بدون إطار']], d.boxStyle)}</div>
  <div>${lab('أعمدة المربعات')}${sel('dg-bc', [[0,'تلقائي'],[1,'1'],[2,'2'],[3,'3'],[4,'4']], d.boxCols)}</div><div>${lab('هامش الطباعة (مم)')}<input id="dg-mg" type="number" value="${d.margin || ''}" placeholder="تلقائي" class="${I}"/></div>
  <div>${lab('لون خلفية الإجماليات')}<input id="dg-tbg" type="color" value="${d.totBg}" class="w-full h-9 rounded-lg border border-slate-200"/></div><div>${lab('لون الخطوط الرئيسية')}<input id="dg-acc" type="color" value="${d.accent || '#0d9488'}" class="w-full h-9 rounded-lg border border-slate-200"/></div></div>
  <div class="grid grid-cols-3 gap-2"><div class="col-span-2">${lab('علامة مائية (نص)')}<input id="dg-wm" value="${esc(d.wm)}" placeholder="مثال: نسخة أصلية" class="${I}"/></div><div>${lab('الشفافية %')}<input id="dg-wmo" type="number" min="2" max="40" value="${d.wmOp}" class="${I}"/></div></div>
  <label class="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" id="dg-hd" ${d.hideDash !== false ? 'checked' : ''} class="w-4 h-4 accent-teal-600"/> ترك الخانات الفارغة فارغة تمامًا (بدون شرطة)</label>${lab('ملاحظة أعلى الكشف')}<textarea id="dg-tn" rows="2" class="${I}">${esc(d.topNote)}</textarea>${lab('ملاحظة أسفل الكشف')}<textarea id="dg-bn" rows="2" class="${I}">${esc(d.botNote)}</textarea>`)}
  ${sec('تسمية مربعات الملخص', DSG_BOXES.map((b, i) => `<div class="flex items-center gap-2 text-[11px]"><span class="w-28 shrink-0 text-slate-500">${b}</span><input id="dg-bl${i}" value="${esc(d.boxLabels[b] || '')}" placeholder="${b}" class="${I}"/></div>`).join(''))}
  <div class="flex gap-2"><button type="button" onclick="dsgSave()" class="flex-1 bg-dental-600 text-white font-bold py-2.5 rounded-xl text-sm">حفظ وتطبيق</button><button type="button" onclick="dsgReset()" class="px-3 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs">استعادة الافتراضي</button></div>`;
}
function dsgSave(){ dsgRead(); appData.settings.dsg = dsgCur; saveData(); closeDsg(); if(document.getElementById('statement-container').innerHTML.trim()) renderStatement(); showToast('تم حفظ تصميم الكشف'); }
function dsgReset(){ delete appData.settings.dsg; saveData(); closeDsg(); renderStatement(); showToast('تمت استعادة التصميم الافتراضي'); }


