    // ==================== تقرير الحالات التفصيلي: نظام تكيفي قابل للتخصيص ====================
    const CR_BASE = [['n','#'],['receipt','رقم الاستلام'],['date','التاريخ'],['doctor','الطبيب'],['patient','المريض'],['item','الصنف'],['teeth','الأسنان'],['price','سعر الوحدة'],['total','الإجمالي'],['shipment','رقم الشحنة'],['note','ملاحظات']];
    const CR_LBL = [['card_cases','بطاقة عدد الحالات','إجمالي الحالات'],['card_teeth','بطاقة الأسنان','إجمالي الأسنان'],['card_teeth_sel','بطاقة الأسنان (أصناف محددة)','مجموع الأسنان (الأصناف المحددة)'],['card_amount','بطاقة القيمة','إجمالي القيمة'],['card_all','بطاقة الأسنان الكلية','الأسنان الكلية (كل الأصناف)'],['total_row','صف الإجمالي الكلي','الإجمالي الكلي'],['sub_row','صف مجموع المجموعة','مجموع'],['byitem','عنوان ملخص الأصناف','ملخص الأصناف'],['unit_case','كلمة «حالة»','حالة'],['unit_tooth','كلمة «سن»','سن'],['excl','عبارة الأصناف المستبعدة','الأصناف المستبعدة من مجموع الأسنان']];
    const CR_DEF = {doctor:'', group:'none', sort:'date_asc', title:'', detail:true, sub:true, totals:true, byItem:true,
      order:['n','receipt','date','doctor','patient','item','teeth','__items','price','total','shipment','note'],
      cols:{n:true,receipt:true,date:true,doctor:true,patient:true,item:true,teeth:true,price:false,total:true,shipment:false,note:false},
      itemCols:{on:false, metric:'teeth'}, noicol:[], ilabel:{}, lbl:{}, ccols:[], ctot:[],
      cards:{cases:true,teeth:true,amount:true,allTeeth:true}, hide:[], nosum:[], noteTop:'', noteBottom:'', fs:11, headBg:'', zebra:false, grid:false};
    let crOpen = false, crSecs = new Set(), crItems = [];
    const _cE = t => String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    function crCfg(){
      const s = (appData.settings && appData.settings.casesRpt) || {}, arr = k => Array.isArray(s[k]) ? s[k] : CR_DEF[k];
      const c = Object.assign({}, CR_DEF, s, {cols:Object.assign({}, CR_DEF.cols, s.cols), cards:Object.assign({}, CR_DEF.cards, s.cards), itemCols:Object.assign({}, CR_DEF.itemCols, s.itemCols), ilabel:Object.assign({}, s.ilabel), lbl:Object.assign({}, s.lbl), hide:arr('hide'), nosum:arr('nosum'), noicol:arr('noicol'), ccols:arr('ccols'), ctot:arr('ctot')});
      const valid = new Set([...CR_BASE.map(x => x[0]), '__items', ...c.ccols.map(x => 'c:' + x.id)]);
      c.order = (Array.isArray(s.order) ? s.order : CR_DEF.order).filter(k => valid.has(k)); valid.forEach(k => { if(!c.order.includes(k)) c.order.push(k); });
      return c;
    }
    function crSave(p){ appData.settings.casesRpt = Object.assign({}, appData.settings.casesRpt || {}, p); saveData(); renderStatement(); }
    const crVal = (k, v) => crSave({[k]: v});
    const crSub = (o, k, v) => crSave({[o]: Object.assign({}, crCfg()[o], {[k]: v})});
    const crTg = (id, on) => { on ? crSecs.add(id) : crSecs.delete(id); };
    function crItem(i, list, on){ const it = crItems[i]; if(!it) return; const s = new Set(crCfg()[list]); on ? s.delete(it.key) : s.add(it.key); crSave({[list]: [...s]}); }
    function crBulk(list, on){ crSave({[list]: on ? [] : crItems.map(x => x.key)}); }
    function crIL(i, v){ const it = crItems[i]; if(it) crSub('ilabel', it.key, v.trim()); }
    function crMove(i, d){ const o = crCfg().order.slice(), j = i + d; if(j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; crSave({order: o}); }
    function crAddCol(){ const c = crCfg(), id = Date.now().toString(36); crSave({ccols: c.ccols.concat([{id, label:'عمود جديد', text:''}]), order: c.order.concat(['c:' + id])}); }
    function crColSet(i, f, v){ const a = crCfg().ccols.map(x => Object.assign({}, x)); if(a[i]){ a[i][f] = v; crSave({ccols: a}); } }
    function crDelCol(i){ const c = crCfg(), x = c.ccols[i]; if(!x) return; crSave({ccols: c.ccols.filter((_, j) => j !== i), order: c.order.filter(k => k !== 'c:' + x.id)}); }
    function crAddTot(){ crSave({ctot: crCfg().ctot.concat([{id: Date.now().toString(36), name:'إجمالي مخصص', metric:'teeth', keys:[]}])}); }
    function crTotSet(i, f, v){ const a = crCfg().ctot.map(x => Object.assign({}, x)); if(a[i]){ a[i][f] = v; crSave({ctot: a}); } }
    function crTotKey(i, j, on){ const a = crCfg().ctot.map(x => Object.assign({}, x)), it = crItems[j]; if(!a[i] || !it) return; const s = new Set(a[i].keys); on ? s.add(it.key) : s.delete(it.key); a[i].keys = [...s]; crSave({ctot: a}); }
    function crDelTot(i){ crSave({ctot: crCfg().ctot.filter((_, j) => j !== i)}); }
    function crReset(){ delete appData.settings.casesRpt; saveData(); renderStatement(); }

    function crPanel(c){
      const E = _cE, chk = (on, h) => `<input type="checkbox" ${on ? 'checked' : ''} onchange="${h}" class="w-4 h-4 accent-teal-600 shrink-0" />`;
      const inp = (v, ph, h, w) => `<input type="text" value="${E(v)}" placeholder="${E(ph)}" onchange="${h}" class="${w || 'w-full'} bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold" />`;
      const sel = (h, o, v) => `<select onchange="${h}" class="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold">${o.map(([k, l]) => `<option value="${E(k)}" ${String(k) === String(v) ? 'selected' : ''}>${E(l)}</option>`).join('')}</select>`;
      const lab = t => `<div class="text-[11px] font-extrabold text-slate-700 mb-1">${t}</div>`;
      const lc = (on, h, t) => `<label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">${chk(on, h)} ${t}</label>`;
      const btn = (h, t, cls) => `<button type="button" onclick="${h}" class="text-[10px] font-bold rounded-lg px-2 py-1 ${cls || 'bg-white border border-slate-300 text-slate-700'}">${t}</button>`;
      const sec = (id, t, body) => `<details ${crSecs.has(id) ? 'open' : ''} ontoggle="crTg('${id}',this.open)" class="bg-white border border-slate-200 rounded-xl"><summary class="cursor-pointer select-none px-3 py-2 text-[11px] font-extrabold text-slate-800">${t}</summary><div class="p-2.5 pt-1 space-y-2">${body}</div></details>`;
      const metricOpts = [['teeth','عدد الأسنان'],['cases','عدد الحالات'],['amount','القيمة']];
      const A = `<div class="grid grid-cols-3 gap-2"><div>${lab('الطبيب')}${sel("crVal('doctor',this.value)", [['', 'كل الأطباء']].concat(appData.doctors.map(d => [d.id, d.name])), c.doctor)}</div>
        <div>${lab('تجميع حسب')}${sel("crVal('group',this.value)", [['none','بدون'],['doctor','الطبيب'],['date','اليوم'],['item','الصنف']], c.group)}</div>
        <div>${lab('الترتيب')}${sel("crVal('sort',this.value)", [['date_asc','التاريخ ↑'],['date_desc','التاريخ ↓'],['receipt','رقم الاستلام'],['doctor','الطبيب'],['patient','المريض'],['item','الصنف']], c.sort)}</div></div>
        ${lc(c.detail, "crVal('detail',this.checked)", 'عرض كل حالة (إلغاؤه يعرض سطراً ملخصاً لكل مجموعة)')}${lab('عنوان التقرير')}${inp(c.title, 'تقرير الحالات التفصيلي', "crVal('title',this.value.trim())")}`;
      const B = `<div class="flex gap-1.5 flex-wrap">${btn("crBulk('nosum',true)", 'احتساب الكل', 'bg-teal-600 text-white')}${btn("crBulk('nosum',false)", 'إلغاء احتساب الكل')}${btn("crBulk('hide',true)", 'عرض كل الأصناف')}${btn("crBulk('noicol',true)", 'عمود لكل صنف')}</div>
        <div class="overflow-x-auto"><table class="w-full"><thead><tr class="bg-slate-100 text-[10px] font-bold text-slate-600"><th class="text-right py-1 px-1">الصنف</th><th>عرض</th><th>احتساب الأسنان</th><th>عمود</th><th>اسم العمود</th></tr></thead><tbody>${crItems.map((it, i) => `<tr class="border-b border-slate-100"><td class="py-1.5 px-1 text-[11px] font-bold text-slate-800">${E(it.name)}</td><td class="text-center">${chk(!c.hide.includes(it.key), `crItem(${i},'hide',this.checked)`)}</td><td class="text-center">${chk(!c.nosum.includes(it.key), `crItem(${i},'nosum',this.checked)`)}</td><td class="text-center">${chk(!c.noicol.includes(it.key), `crItem(${i},'noicol',this.checked)`)}</td><td>${inp(c.ilabel[it.key] || '', it.name, `crIL(${i},this.value)`, 'w-24')}</td></tr>`).join('')}</tbody></table></div>`;
      const nm = k => k === '__items' ? 'أعمدة الأصناف' : k.startsWith('c:') ? 'عمود مخصص' : (CR_BASE.find(x => x[0] === k) || [])[1];
      const C = c.order.map((k, i) => { const mv = `<span class="flex gap-0.5">${btn(`crMove(${i},-1)`, '▲')}${btn(`crMove(${i},1)`, '▼')}</span>`;
        if(k === '__items') return `<div class="flex items-center gap-2 bg-teal-50 rounded-lg px-2 py-1">${mv}<span class="text-[11px] font-bold text-teal-800">أعمدة الأصناف (تفعيلها من قسم «عمود لكل صنف»)</span></div>`;
        if(k.startsWith('c:')){ const j = c.ccols.findIndex(x => 'c:' + x.id === k), x = c.ccols[j]; return x ? `<div class="flex items-center gap-1.5 bg-amber-50 rounded-lg px-2 py-1">${mv}${inp(x.label, 'عنوان العمود', `crColSet(${j},'label',this.value)`)}${inp(x.text, 'نص ثابت (اختياري)', `crColSet(${j},'text',this.value)`)}${btn(`crDelCol(${j})`, '✕', 'bg-rose-50 border border-rose-200 text-rose-600')}</div>` : ''; }
        return `<div class="flex items-center gap-2 px-2 py-1">${mv}${chk(c.cols[k], `crSub('cols','${k}',this.checked)`)}${inp(c.lbl['col_' + k] || '', nm(k), `crSub('lbl','col_${k}',this.value.trim())`)}</div>`; }).join('') + btn('crAddCol()', '+ إضافة عمود مخصص', 'bg-amber-500 text-white');
      const D = `${lc(c.itemCols.on, "crSub('itemCols','on',this.checked)", 'إظهار عمود لكل صنف (يظهر فيه عدد الأسنان أو الحالات أو القيمة لذلك الصنف مع مجموعه)')}${lab('محتوى خلايا أعمدة الأصناف')}${sel("crSub('itemCols','metric',this.value)", metricOpts, c.itemCols.metric)}<p class="text-[10px] text-slate-500 font-bold">اختر الأصناف التي لها عمود وأسماءها من قسم «الأصناف»، ومكان الأعمدة من قسم «الأعمدة والترتيب».</p>`;
      const Ec = c.ctot.map((t, i) => `<div class="border border-slate-200 rounded-lg p-2 space-y-1.5"><div class="flex gap-1.5">${inp(t.name, 'اسم الإجمالي', `crTotSet(${i},'name',this.value.trim())`)}<div class="w-28 shrink-0">${sel(`crTotSet(${i},'metric',this.value)`, metricOpts, t.metric)}</div>${btn(`crDelTot(${i})`, '✕', 'bg-rose-50 border border-rose-200 text-rose-600')}</div><div class="flex flex-wrap gap-x-3 gap-y-1">${crItems.map((it, j) => lc(t.keys.includes(it.key), `crTotKey(${i},${j},this.checked)`, E(it.name))).join('')}</div></div>`).join('') + btn('crAddTot()', '+ إضافة إجمالي مخصص', 'bg-teal-600 text-white');
      const F = CR_LBL.map(([k, d, def]) => `<div>${lab(d)}${inp(c.lbl[k] || '', def, `crSub('lbl','${k}',this.value.trim())`)}</div>`).join('');
      const G = `<div class="grid grid-cols-2 gap-x-2 gap-y-1.5">${lc(c.cards.cases, "crSub('cards','cases',this.checked)", 'بطاقة الحالات')}${lc(c.cards.teeth, "crSub('cards','teeth',this.checked)", 'بطاقة الأسنان')}${lc(c.cards.amount, "crSub('cards','amount',this.checked)", 'بطاقة القيمة')}${lc(c.cards.allTeeth, "crSub('cards','allTeeth',this.checked)", 'بطاقة الأسنان الكلية')}${lc(c.byItem, "crVal('byItem',this.checked)", 'جدول ملخص الأصناف')}${lc(c.sub, "crVal('sub',this.checked)", 'مجاميع المجموعات')}${lc(c.totals, "crVal('totals',this.checked)", 'صف الإجمالي الكلي')}${lc(c.zebra, "crVal('zebra',this.checked)", 'تظليل الصفوف بالتناوب')}${lc(c.grid, "crVal('grid',this.checked)", 'خطوط الجدول')}</div>
        <div class="grid grid-cols-2 gap-2"><div>${lab('حجم الخط')}${sel("crVal('fs',Number(this.value))", [[10,'صغير'],[11,'عادي'],[12,'كبير'],[13,'أكبر']], c.fs)}</div><div>${lab('لون رأس الجدول')}<div class="flex gap-1.5"><input type="color" value="${c.headBg || '#f1f5f9'}" onchange="crVal('headBg',this.value)" class="h-8 w-12 rounded" />${btn("crVal('headBg','')", 'افتراضي')}</div></div></div>
        ${lab('نص أعلى التقرير')}<textarea rows="2" onchange="crVal('noteTop',this.value.trim())" class="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold">${E(c.noteTop)}</textarea>${lab('نص أسفل التقرير')}<textarea rows="2" onchange="crVal('noteBottom',this.value.trim())" class="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold">${E(c.noteBottom)}</textarea>`;
      return `<details ${crOpen ? 'open' : ''} ontoggle="crOpen=this.open" class="no-print mb-3 bg-slate-50 border border-slate-200 rounded-2xl"><summary class="cursor-pointer select-none px-3 py-2.5 text-xs font-extrabold text-slate-800">⚙ تخصيص التقرير بالكامل</summary><div class="p-2.5 pt-1 space-y-2">
        ${sec('a', 'الفلاتر والتجميع والعرض', A)}${sec('b', 'الأصناف (عرض / احتساب / عمود / اسم)', B)}${sec('c', 'الأعمدة والترتيب والأعمدة المخصصة', C)}${sec('d', 'عمود لكل صنف', D)}${sec('e', 'إجماليات مخصصة (جمع أصناف باسم تختاره)', Ec)}${sec('f', 'أسماء العبارات والعناوين', F)}${sec('g', 'الملخص والمظهر والنصوص', G)}
        <button type="button" onclick="crReset()" class="text-[11px] font-bold text-rose-600 underline">إعادة الإعدادات الافتراضية</button></div></details>`;
    }

    function renderCasesDetailReport(container){
      const c = crCfg(), E = _cE, docs = new Map(appData.doctors.map(d => [d.id, d.name]));
      const L = k => c.lbl[k] || (CR_LBL.find(x => x[0] === k) || [])[2] || '';
      const keyOf = cs => cs.prosthesisType || cs.itemCode || '—';
      const seen = new Map((appData.items || []).map(i => [i.name, i.name])); appData.cases.forEach(cs => { const k = keyOf(cs); if(!seen.has(k)) seen.set(k, cs.prosthesisType || k); });
      crItems = [...seen].map(([key, name]) => ({key, name})); const nameOfKey = k => seen.get(k) || k;
      const rows = appData.cases.filter(cs => (!c.doctor || cs.doctorId === c.doctor) && !c.hide.includes(keyOf(cs))).map(cs => { const key = keyOf(cs), rem = cs.kind === 'removable';
        return {cs, key, rem, teeth: rem ? 0 : (Number(cs.teethCount) || 0), counted: !c.nosum.includes(key), doc: docs.get(cs.doctorId) || '—', item: cs.prosthesisType || key, amount: Number(cs.total) || 0}; });
      const num = r => Number(r.cs.receiptNo) || 0, ds = r => r.cs.date || '', ar = (a, b) => String(a).localeCompare(String(b), 'ar');
      rows.sort({date_asc:(a,b) => ds(a).localeCompare(ds(b)) || num(a)-num(b), date_desc:(a,b) => ds(b).localeCompare(ds(a)) || num(b)-num(a), receipt:(a,b) => num(a)-num(b), doctor:(a,b) => ar(a.doc,b.doc) || ds(a).localeCompare(ds(b)), patient:(a,b) => ar(a.cs.patientName,b.cs.patientName), item:(a,b) => ar(a.item,b.item) || ds(a).localeCompare(ds(b))}[c.sort]);
      const sum = rs => ({n: rs.length, teeth: rs.reduce((a, r) => a + (r.counted ? r.teeth : 0), 0), all: rs.reduce((a, r) => a + r.teeth, 0), amt: rs.reduce((a, r) => a + r.amount, 0)});
      const T = sum(rows), mv = (r, m) => m === 'cases' ? 1 : m === 'amount' ? r.amount : r.teeth, fm = (v, m) => m === 'amount' ? v.toLocaleString() : v;
      let idx = 0; const defs = [];
      c.order.forEach(k => {
        if(k === '__items'){ if(!c.itemCols.on) return; const m = c.itemCols.metric, present = new Set(rows.map(r => r.key));
          crItems.filter(it => present.has(it.key) && !c.noicol.includes(it.key)).forEach(it => defs.push({label: c.ilabel[it.key] || it.name, cls:'text-center', cell: r => r.key === it.key ? (r.rem && m === 'teeth' ? '-' : fm(mv(r, m), m)) : '', sumFn: rs => fm(rs.filter(r => r.key === it.key).reduce((a, r) => a + mv(r, m), 0), m)})); return; }
        if(k.startsWith('c:')){ const x = c.ccols.find(y => 'c:' + y.id === k); if(x) defs.push({label: x.label, cls:'text-center', cell: () => E(x.text)}); return; }
        if(!c.cols[k]) return; const lbl = c.lbl['col_' + k] || (CR_BASE.find(x => x[0] === k) || [])[1];
        const cell = {n: () => idx, receipt: r => E(r.cs.receiptNo), date: r => E(r.cs.date), doctor: r => E(r.doc), patient: r => E(r.cs.patientName), item: r => E(r.item),
          teeth: r => r.rem ? '-' : `<span class="${r.counted ? 'font-extrabold text-dental-700' : 'text-slate-400'}">${r.teeth}</span>`, price: r => r.rem ? '-' : (Number(r.cs.unitPrice) || 0).toLocaleString(), total: r => r.amount.toLocaleString(), shipment: r => E(r.cs.shipmentNo), note: r => E(r.cs.note)}[k];
        defs.push({label: lbl, cls: {n:'text-center',receipt:'text-center',date:'text-center',teeth:'text-center',total:'text-left',price:'text-left',shipment:'text-center'}[k] || '', cell, sumFn: k === 'teeth' ? rs => sum(rs).teeth : k === 'total' ? rs => sum(rs).amt.toLocaleString() : null});
      });
      if(!defs.length) defs.push({label: 'الإجمالي', cls:'text-left', cell: r => r.amount.toLocaleString(), sumFn: rs => sum(rs).amt.toLocaleString()});
      const bd = c.grid ? ' border border-slate-300' : '', first = defs.findIndex(d => d.sumFn);
      const sumRow = (label, rs, cls) => { const lb = `${E(label)} · ${rs.length} ${L('unit_case')}`;
        return first < 1 ? `<tr class="${cls}"><td colspan="${defs.length}" class="py-1.5 px-2 font-bold${bd}">${lb} · ${sum(rs).teeth} ${L('unit_tooth')} · ${sum(rs).amt.toLocaleString()}</td></tr>`
          : `<tr class="${cls}"><td colspan="${first}" class="py-1.5 px-2 font-bold${bd}">${lb}</td>${defs.slice(first).map(d => `<td class="py-1.5 px-1 text-center font-extrabold${bd}">${d.sumFn ? d.sumFn(rs) : ''}</td>`).join('')}</tr>`; };
      const rowHtml = r => { idx++; return `<tr class="border-b border-slate-100 ${c.zebra && idx % 2 === 0 ? 'bg-slate-50' : ''}">${defs.map(d => `<td class="py-2 px-1 ${d.cls}${bd}">${d.cell(r)}</td>`).join('')}</tr>`; };
      const gkey = {doctor: r => r.doc, date: r => r.cs.date || '—', item: r => r.item}[c.group]; let body = '';
      if(!rows.length) body = `<tr><td colspan="${defs.length}" class="text-center py-6 text-slate-400">لا توجد حالات مطابقة للفلاتر المحددة</td></tr>`;
      else { const m = new Map(); rows.forEach(r => { const k = gkey ? gkey(r) : 'الكل'; if(!m.has(k)) m.set(k, []); m.get(k).push(r); });
        m.forEach((rs, k) => { if(!c.detail) body += sumRow(k, rs, 'text-[1em] border-b border-slate-100');
          else { if(gkey) body += `<tr class="bg-dental-50"><td colspan="${defs.length}" class="py-1.5 px-2 font-extrabold text-dental-800">${E(k)}</td></tr>`; body += rs.map(rowHtml).join(''); if(gkey && c.sub) body += sumRow(L('sub_row') + ' «' + k + '»', rs, 'bg-slate-50'); } }); }
      const ctV = t => { const rs = rows.filter(r => t.keys.includes(r.key)), v = rs.reduce((a, r) => a + mv(r, t.metric), 0); return t.metric === 'teeth' ? v + ' ' + L('unit_tooth') : t.metric === 'cases' ? v + ' ' + L('unit_case') : v.toLocaleString(); };
      const cd = [[c.cards.cases, c.nosum.length || true ? L('card_cases') : '', T.n + ' ' + L('unit_case'), 'indigo'], [c.cards.teeth, c.nosum.length ? L('card_teeth_sel') : L('card_teeth'), T.teeth + ' ' + L('unit_tooth'), 'dental'], [c.cards.amount, L('card_amount'), T.amt.toLocaleString(), 'emerald'], [c.cards.allTeeth && T.all !== T.teeth, L('card_all'), T.all + ' ' + L('unit_tooth'), 'slate']]
        .concat(c.ctot.map(t => [true, t.name, ctV(t), 'amber'])).filter(x => x[0]);
      const cardsHtml = cd.length ? `<div class="grid gap-2 text-center" style="grid-template-columns:repeat(${Math.min(cd.length, 4)},minmax(0,1fr))">${cd.map(([, l, v, col]) => `<div class="bg-${col}-50 p-2.5 rounded-xl border border-${col}-100"><span class="text-[10px] text-${col}-800 font-bold block">${E(l)}</span><span class="font-extrabold text-sm text-${col}-700">${E(v)}</span></div>`).join('')}</div>` : '';
      const exNote = c.nosum.length ? `<p class="text-[10px] text-slate-500 font-bold">${E(L('excl'))}: ${c.nosum.map(k => E(nameOfKey(k))).join('، ')}</p>` : '';
      let byItem = '';
      if(c.byItem && rows.length){ const g = new Map(); rows.forEach(r => { if(!g.has(r.key)) g.set(r.key, []); g.get(r.key).push(r); });
        byItem = `<table class="w-full text-right border-collapse"><thead><tr class="bg-slate-100 text-slate-700 font-bold"><th class="py-2 px-2">${E(L('byitem'))}</th><th class="py-2 px-2 text-center">${E(L('unit_case'))}</th><th class="py-2 px-2 text-center">${E(L('unit_tooth'))}</th><th class="py-2 px-2 text-left">${E(L('card_amount'))}</th></tr></thead><tbody>${[...g].map(([k, rs]) => { const s = sum(rs), on = !c.nosum.includes(k); return `<tr class="border-b border-slate-100"><td class="py-2 px-2 font-bold text-slate-800">${E(c.ilabel[k] || nameOfKey(k))}</td><td class="py-2 px-2 text-center">${s.n}</td><td class="py-2 px-2 text-center ${on ? 'font-extrabold text-dental-700' : 'text-slate-400'}">${s.all}</td><td class="py-2 px-2 text-left font-bold">${s.amt.toLocaleString()}</td></tr>`; }).join('')}</tbody></table>`; }
      const title = E(c.title || 'تقرير الحالات التفصيلي') + (c.doctor ? ' — ' + E(docs.get(c.doctor) || '') : '');
      const foot = c.totals && rows.length ? `<tfoot>${sumRow(L('total_row'), rows, 'bg-dental-50 text-dental-900 font-extrabold border-t-2 border-dental-600')}</tfoot>` : '';
      container.innerHTML = crPanel(c) + `
        <div id="stmt-printable" class="space-y-4" style="font-size:${c.fs}px">
          <div class="flex items-center justify-between border-b-2 border-dental-600 pb-3"><div class="flex items-center gap-2.5">${getStatementLogoHtml()}<div><h3 class="font-extrabold text-sm text-slate-900">${E(appData.settings.labName)}</h3>${getStatementContactHtml()}<p class="text-xs text-dental-700 font-bold">${title}</p></div></div><span class="text-[11px] text-slate-500 font-bold">${localToday()}</span></div>
          ${c.noteTop ? `<p class="whitespace-pre-line font-bold text-slate-700">${E(c.noteTop)}</p>` : ''}${cardsHtml}${exNote}
          <div class="overflow-x-auto"><table class="w-full text-right border-collapse"><thead><tr class="text-slate-700 font-bold" style="background:${c.headBg || '#f1f5f9'}">${defs.map(d => `<th class="py-2 px-1 ${d.cls}${bd}">${E(d.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody>${foot}</table></div>
          ${byItem}${c.noteBottom ? `<p class="whitespace-pre-line font-bold text-slate-700">${E(c.noteBottom)}</p>` : ''}
        </div>
        <div class="mt-4 pt-3 border-t border-slate-100 no-print"><button onclick="printElement('stmt-printable')" class="w-full bg-slate-800 text-white font-bold py-3 rounded-2xl text-xs flex items-center justify-center gap-2"><i class="ph-bold ph-printer text-base"></i> طباعة / حفظ التقرير PDF</button></div>`;
    }

    // ===== تغيير أسماء أي عبارة في كل التقارير =====
    function rnList(){ return (appData.settings && Array.isArray(appData.settings.rename)) ? appData.settings.rename : []; }
    function rnText(t, map){ map.forEach(x => { if(x.f && t.includes(x.f)) t = t.split(x.f).join(x.t); }); return t; }
    function rnSave(a){ appData.settings.rename = a; saveData(); const el = document.getElementById('rn-list'); if(el) el.dataset.sig = JSON.stringify(a); renderStatement(); }
    function rnSet(i, f, v){ const a = rnList().map(x => Object.assign({}, x)); if(a[i]){ a[i][f] = v.trim(); rnSave(a); } }
    function rnAdd(){ rnSave(rnList().concat([{f:'', t:''}])); rnRender(); }
    function rnDel(i){ rnSave(rnList().filter((_, j) => j !== i)); rnRender(); }
    function rnRender(){ const el = document.getElementById('rn-list'); if(!el) return; el.dataset.sig = JSON.stringify(rnList());
      el.innerHTML = rnList().map((x, i) => `<div class="flex items-center gap-1.5"><input type="text" value="${_cE(x.f)}" placeholder="العبارة الحالية" onchange="rnSet(${i},'f',this.value)" class="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold" /><span class="text-slate-400">←</span><input type="text" value="${_cE(x.t)}" placeholder="الاسم الجديد" onchange="rnSet(${i},'t',this.value)" class="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold" /><button type="button" onclick="rnDel(${i})" class="text-[10px] font-bold rounded-lg px-2 py-1 bg-rose-50 border border-rose-200 text-rose-600">✕</button></div>`).join(''); }
    const _crPrevRender = window.renderStatement;
    window.renderStatement = function(){
      _crPrevRender.apply(this, arguments);
      try {
        sdRender();
        const el = document.getElementById('rn-list'); if(el && el.dataset.sig !== JSON.stringify(rnList())) rnRender();
        const map = rnList().filter(x => x.f), pr = document.querySelector('#statement-container #stmt-printable');
        if(map.length && pr){ const w = document.createTreeWalker(pr, NodeFilter.SHOW_TEXT), ns = []; while(w.nextNode()) ns.push(w.currentNode); ns.forEach(n => { const t = rnText(n.nodeValue, map); if(t !== n.nodeValue) n.nodeValue = t; }); }
      } catch (e) { console.error(e); }
    };
    function sdSet(k, v){ appData.settings.stmtDesc = Object.assign({num:false, note:false}, appData.settings.stmtDesc || {}, {[k]: v}); saveData(); renderStatement(); }
    function sdRender(){ const el = document.getElementById('sd-box'); if(!el) return; const d = Object.assign({num:false, note:false}, (appData.settings && appData.settings.stmtDesc) || {});
      el.innerHTML = `<div class="text-[11px] font-extrabold text-slate-700">بيان الحالات في الكشوف (عمود البيان)</div>
        <label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-700"><input type="checkbox" ${d.num ? 'checked' : ''} onchange="sdSet('num',this.checked)" class="w-4 h-4 accent-teal-600" /> إظهار «حالة #رقم» فوق اسم المريض</label>
        <label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-700"><input type="checkbox" ${d.note ? 'checked' : ''} onchange="sdSet('note',this.checked)" class="w-4 h-4 accent-teal-600" /> إظهار ملاحظة الحالة بجانب الاسم</label>`; }
    window.addEventListener('DOMContentLoaded', () => { rnRender(); sdRender(); });
