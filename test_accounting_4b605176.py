# اختبارات المحاسبة الموسّعة. التشغيل من أي مكان:  python3 tests/test_accounting.py   (تحتاج playwright)
import subprocess, time, sys, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # جذر المشروع (حيث index.html)
PORT = 8765
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

fails, skips = [], []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name, '' if cond else extra)
    if not cond: fails.append(name)
def skip(name, why):
    print('SKIP ' + name + ' (' + why + ')'); skips.append(name)

# بيانات اختبار ثابتة؛ نعطّل الرفع للسحابة، والحفظ المحلي يجري في متصفح الاختبار المؤقت فقط
SETUP = '''()=>{['lic-gate','sync-ov'].forEach(i=>document.getElementById(i)?.remove());
 window.cloudSchedule=()=>{}; window.syncSchedule=()=>{};
 appData.doctors=[{id:'d1',name:'أحمد',openingBalance:100},{id:'d2',name:'خالد',openingBalance:0}];
 appData.suppliers=[{id:'s1',name:'مورد',openingBalance:0}];
 appData.workers=[{id:'w1',name:'عامل',openingBalance:0}];
 appData.items=[{id:'i1',code:'Z',name:'زيركون',price:50}];
 appData.cases=[{id:'c1',receiptNo:1,doctorId:'d1',patientName:'م',prosthesisType:'زيركون',total:1000,teethCount:2,itemCode:'Z',unitPrice:500,date:'2026-11-05'}];
 const T=(id,type,amount,x)=>Object.assign({id,type,amount,date:'2026-12-01',partyId:'w1',vault:'main'},x);
 appData.transactions=[T('t1','worker_wage',300),T('t2','worker_payout',500),T('t3','supplier_purchase',100,{partyId:'s1'}),T('t4','expense',50,{partyId:''}),T('t5','income',20,{partyId:''})];
 appData.settings=appData.settings||{}; appData.settings.pinEnabled=false; appData.accountLog=[]; delete appData.settings.closedThrough; appData.auditLog=[]; auditBaseline(); return 1}'''

def ev(g, js): return g.evaluate(js)

try:
  with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto(f'http://127.0.0.1:{PORT}/index.html'); g.wait_for_timeout(2500)
    ev(g, SETUP)

    # 1) الربح على أساس الاستحقاق: 1000+20-100-300-50
    profit = ev(g, "()=>{const L=accJournal(); const n=c=>L.reduce((s,l)=>s+(l.dr[0]==c?l.amt:0)-(l.cr[0]==c?l.amt:0),0); return -n('4')-n('5')}")
    check('الربح على أساس الاستحقاق = 570', profit == 570, profit)
    ok = ev(g, "()=>accJournal().every(l=>l.dr&&l.cr&&l.amt>=0)")
    check('كل قيد في الدفتر له مدين ودائن ومبلغ غير سالب', ok)

    # 2) قيم الأرصدة الفعلية
    r = ev(g, "()=>[getDoctorBalance('d1'),getDoctorBalance('d2'),getSupplierBalance('s1'),getWorkerBalance('w1')]")
    check('رصيد الطبيب د1 = 1100 (افتتاحي 100 + حالة 1000)', r[0] == 1100, r)
    check('رصيد طبيب بلا حالات = 0', r[1] == 0, r)
    check('رصيد المورد = 100', r[2] == 100, r)
    check('رصيد العامل = -200 (أجر 300 − دفع 500)', r[3] == -200, r)
    unk = ev(g, "()=>[getDoctorBalance('x'),getSupplierBalance('x'),getWorkerBalance('x')]")
    check('حساب غير موجود يرجع 0 بلا أخطاء', unk == [0, 0, 0], unk)

    # 3) أثر السداد والقيد المزدوج
    r = ev(g, "()=>{const a=getDoctorBalance('d1'); appData.transactions.push({id:'p1',type:'doctor_payment',amount:300,date:'2026-12-02',partyId:'d1',vault:'main'}); const b=getDoctorBalance('d1'); appData.transactions.pop(); return [a,b]}")
    check('السداد يخفض رصيد الطبيب بمقدار 300', abs((r[0] - r[1]) - 300) < 0.001, r)
    r = ev(g, "()=>{const a=getSupplierBalance('s1'); appData.transactions.push({id:'p2',type:'supplier_payment',amount:40,date:'2026-12-02',partyId:'s1',vault:'main'}); const b=getSupplierBalance('s1'); appData.transactions.pop(); return [a,b]}")
    check('دفع المورد يخفض مستحقه بمقدار 40', abs((r[0] - r[1]) - 40) < 0.001, r)
    r = ev(g, "()=>{const a=getDoctorBalance('d1'); appData.transactions.push({id:'de1',type:'double_entry',amount:70,date:'2026-12-02',debitAcc:'doctor:d1',creditAcc:'vault:main'}); const b=getDoctorBalance('d1'); appData.transactions.pop(); return [a,b]}")
    check('القيد المزدوج (الطبيب مدين) يزيد رصيده 70', abs((r[1] - r[0]) - 70) < 0.001, r)

    # 4) الفهرس
    same = ev(g, "()=>{const f=()=>[getDoctorBalance('d1'),getSupplierBalance('s1'),getWorkerBalance('w1')]; return JSON.stringify(f())===JSON.stringify(withBalanceIndex(f)())}")
    check('الفهرس لا يغيّر النتائج', same)
    check('الفهرس المؤقت يُمسح بعد الاستخدام', ev(g, "()=>{withBalanceIndex(()=>getDoctorBalance('d1'))(); return balIdx===null}"))

    # 5) الرصيد الافتتاحي وسجل التغييرات
    r = ev(g, """()=>{const before=getDoctorBalance('d1');
       commitEntityEdit('doctor','d1','أحمد','','',250,'تصحيح');
       const after=getDoctorBalance('d1'); const lg=appData.accountLog.filter(x=>x.entityId==='d1'); const e=lg[lg.length-1]||{};
       return {before,after,act:e.action,ov:e.oldValue,nv:e.newValue,bb:e.balanceBefore,ba:e.balanceAfter,why:e.reason}}""")
    check('تعديل الافتتاحي يغيّر الرصيد بالفرق (150)', r['after'] - r['before'] == 150, r)
    check('سجل التعديل: القديم والجديد والسبب', (r['act'], r['ov'], r['nv'], r['why']) == ('opening_edit', 100, 250, 'تصحيح'), r)
    check('السجل يحفظ الرصيد قبل وبعد', (r['bb'], r['ba']) == (1100, 1250), r)
    r = ev(g, "()=>{const n=appData.accountLog.length; commitEntityEdit('doctor','d1','أحمد 2','','',250,''); return [n,appData.accountLog.length,getDoctorBalance('d1')]}")
    check('تعديل الاسم فقط لا يسجّل حدث رصيد ولا يغيّر الرصيد', r[0] == r[1] and r[2] == 1250, r)
    ev(g, "()=>{commitEntityEdit('doctor','d1','أحمد','','',100,'إرجاع'); return 1}")

    # 6) الأرشفة والحذف
    ev(g, "()=>{window.askConfirmation=(t,d,cb)=>cb()}")
    j0 = ev(g, "()=>JSON.stringify(accJournal())"); b0 = ev(g, "()=>getDoctorBalance('d1')")
    ev(g, "()=>confirmDeleteEntity('doctor','d1')")
    r = ev(g, "()=>{const d=appData.doctors.find(x=>x.id==='d1'); return [!!d&&d.archived===true, appData.cases.length, getDoctorBalance('d1'), JSON.stringify(accJournal())]}")
    check('حساب له حالات يُؤرشف ولا يُحذف', r[0] is True, r)
    check('الأرشفة تُبقي الحالات والرصيد', r[1] == 1 and r[2] == b0, r)
    check('الأرشفة لا تغيّر دفتر اليومية (التقارير)', r[3] == j0)
    ev(g, "()=>restoreEntity('doctor','d1')")
    check('الاسترجاع يُلغي الأرشفة', ev(g, "()=>!appData.doctors.find(x=>x.id==='d1').archived"))
    ev(g, "()=>confirmDeleteEntity('doctor','d2')")
    check('حساب فارغ تماماً يُحذف نهائياً', ev(g, "()=>!appData.doctors.some(x=>x.id==='d2')"))
    acts = ev(g, "()=>appData.accountLog.map(x=>x.action)")
    check('أحداث الأرشفة والاسترجاع والحذف تُسجَّل', all(a in acts for a in ['archive', 'restore', 'delete']), acts)

    # 7) صياغة رسالة السند حسب إشارة الرصيد
    m = ev(g, "()=>[voucherBalanceLine('worker_voucher',-200),voucherBalanceLine('worker_voucher',150),voucherBalanceLine('worker_voucher',0),voucherBalanceLine('supplier_voucher',-5)]")
    check('العامل برصيد سالب: «رصيدكم بالسالب»', m[0].startswith('رصيدكم بالسالب'), m[0])
    check('العامل برصيد موجب: «مستحقات لكم»', 'مستحقات لكم' in m[1], m[1])
    check('رصيد صفر: «مسدَّد بالكامل»', 'مسدَّد بالكامل' in m[2], m[2])
    check('المورد برصيد سالب: «رصيدكم بالسالب»', m[3].startswith('رصيدكم بالسالب'), m[3])

    # 8) فحص سلامة البيانات
    good = ev(g, "()=>labIntegrity(JSON.parse(JSON.stringify(appData)))")
    check('بيانات سليمة: بلا أخطاء', len(good['err']) == 0, good)
    bad = ev(g, """()=>{const d=JSON.parse(JSON.stringify(appData));
        d.cases.push({id:'c1',receiptNo:9,doctorId:'d1',total:'abc'});
        d.transactions.push({id:'tx',type:'double_entry',amount:5,date:'2026-12-01',debitAcc:'vault:main'});
        d.transactions.push({id:'ty',type:'worker_wage',amount:5,partyId:'ghost',date:'2026-12-01'});
        return labIntegrity(d)}""")
    check('يكتشف معرّفاً مكرراً', any('مكرر' in e for e in bad['err']), bad)
    check('يكتشف مبلغاً غير رقمي', any('غير رقمي' in e for e in bad['err']), bad)
    check('يكتشف قيداً مزدوجاً ناقصاً', any('ناقص' in e for e in bad['err']), bad)
    check('ينبّه إلى طرف غير موجود', any('غير موجود' in w for w in bad['warn']), bad)

    # 9) نسخة احتياطية: تصدير ثم استيراد بنفس الأرصدة والدفتر
    r = ev(g, """()=>{const bals=()=>[getDoctorBalance('d1'),getSupplierBalance('s1'),getWorkerBalance('w1'),JSON.stringify(accJournal())];
        const a=bals(); const rt=sanitizeDeep(JSON.parse(JSON.stringify(appData)));
        const keep=appData; appData=rt; const bb=bals(); const rep=labIntegrity(rt); appData=keep;
        return {same:JSON.stringify(a)===JSON.stringify(bb), err:rep.err.length}}""")
    check('تصدير ثم استيراد: الأرصدة والدفتر متطابقة', r['same'], r)
    check('نسخة مستوردة سليمة تمر من الفحص', r['err'] == 0, r)

    # 10) الصناديق
    v = ev(g, "()=>{const s=getVaultStats('main'); return [s.totalIn,s.totalOut,s.balance]}")
    check('الصندوق: الرصيد = الداخل − الخارج', abs(v[2] - (v[0] - v[1])) < 0.001, v)

    # 11) سجل التدقيق: إضافة وتعديل وحذف
    ev(g, "()=>{appData.auditLog=[]; auditBaseline()}")
    ev(g, "()=>{appData.cases.push({id:'c2',receiptNo:2,doctorId:'d1',patientName:'س',prosthesisType:'زيركون',total:50,date:'2026-12-03'}); saveData()}")
    ev(g, "()=>{appData.cases.find(c=>c.id==='c2').total=80; saveData()}")
    ev(g, "()=>{appData.cases=appData.cases.filter(c=>c.id!=='c2'); saveData()}")
    acts = ev(g, "()=>appData.auditLog.map(e=>e.a+' '+e.k)")
    check('التدقيق يسجل إضافة وتعديل وحذف الحالة بالترتيب', acts == ['إضافة حالة', 'تعديل حالة', 'حذف حالة'], acts)
    e = ev(g, "()=>appData.auditLog[1]")
    check('التعديل يحفظ القيمة القديمة والجديدة', e['o'].get('total') == [50, 80], e)
    check('السجل يحفظ الوقت والمستخدم ومعرّف السجل', e['at'].startswith('20') and bool(e['by']) and e['rid'] == 'c2', e)
    d = ev(g, "()=>appData.auditLog[2].d")
    check('الحذف يحفظ ملخص المحذوف (المبلغ والمريض والتاريخ)', d['v'] == 80 and d['p'] == 'س' and d['dt'] == '2026-12-03', d)
    ev(g, "()=>{appData.auditLog=[]; appData.transactions.push({id:'t9',type:'expense',amount:10,date:'2026-12-04',vault:'main'}); saveData()}")
    ev(g, "()=>{appData.transactions.find(t=>t.id==='t9').amount=25; saveData()}")
    ev(g, "()=>{appData.transactions=appData.transactions.filter(t=>t.id!=='t9'); saveData()}")
    acts = ev(g, "()=>appData.auditLog.map(e=>e.a+' '+e.k)")
    check('التدقيق يسجل إضافة وتعديل وحذف الحركة المالية', acts == ['إضافة حركة مالية', 'تعديل حركة مالية', 'حذف حركة مالية'], acts)
    ev(g, "()=>{appData.auditLog=[]; saveData(); saveData()}")
    check('حفظ بلا تغيير لا يضيف سجلات', ev(g, "()=>appData.auditLog.length") == 0)
    r = ev(g, """()=>{appData.auditLog=[]; appData=JSON.parse(JSON.stringify(appData)); auditBaseline('استيراد'); saveData();
        return [appData.auditLog.length, appData.auditLog[0].a]}""")
    check('استبدال البيانات (استيراد) يسجَّل حدثاً واحداً لا مئات', r == [1, 'استيراد'], r)

    # 12) إقفال الفترة
    ev(g, "()=>{window.__asked=0; window.askConfirmation=(t,d,cb)=>{window.__asked++}; appData.settings.closedThrough='2026-11-30'; appData.settings.pinEnabled=false}")
    ev(g, "()=>confirmDeleteCase('c1')")
    check('الإقفال يمنع حذف حالة قديمة (بدون PIN)', ev(g, "()=>appData.cases.some(c=>c.id==='c1') && window.__asked===0"))
    ev(g, "()=>confirmDeleteFinance('t1')")   # بتاريخ 12-01 خارج الإقفال
    check('حركة خارج الفترة المقفلة غير ممنوعة', ev(g, "()=>window.__asked===1"))
    FIN = """(o)=>{const set=(id,v)=>{const el=document.getElementById(id); if(el) el.value=v};
        set('fin-edit-id',o.edit||''); set('fin-type','expense'); set('fin-party-id',''); set('fin-vault','main'); set('fin-category','');
        set('fin-amount',o.amount); set('fin-date',o.date); set('fin-note','t'); set('fin-voucher-no',''); set('fin-owner-source','');
        const n=appData.transactions.length; handleSaveFinance({preventDefault(){}}); return appData.transactions.length-n}"""
    check('إضافة حركة داخل فترة مقفلة تُمنع', g.evaluate(FIN, {'amount': 5, 'date': '2026-11-10'}) == 0)
    check('إضافة حركة بعد الإقفال تنجح', g.evaluate(FIN, {'amount': 5, 'date': '2026-12-05'}) == 1)
    g.evaluate(FIN, {'amount': 77, 'date': '2026-11-10', 'edit': 't1'})
    t1 = ev(g, "()=>appData.transactions.find(t=>t.id==='t1')")
    check('نقل حركة مفتوحة إلى فترة مقفلة (تعديل) يُمنع', t1['date'] == '2026-12-01' and t1['amount'] == 300, t1)

    # الحالات: إضافة وتعديل عبر النماذج الفعلية
    ADDC = """(date)=>{const set=(id,v)=>{const el=document.getElementById(id); if(el) el.value=v};
        try{populateDoctorSelect(); populateCaseItemsSelect()}catch(_){}
        set('case-doctor','d1'); set('case-patient','ص'); set('case-item-select','i1'); set('case-teeth-count','2'); set('case-unit-price','10');
        set('case-date',date); set('case-note',''); appData.settings.openReceiptAfterSave=false;
        const n=appData.cases.length; handleSaveCase({preventDefault(){}}); return appData.cases.length-n}"""
    check('إضافة حالة بتاريخ مفتوح تنجح', g.evaluate(ADDC, '2026-12-06') == 1)
    check('إضافة حالة داخل فترة مقفلة تُمنع', g.evaluate(ADDC, '2026-11-12') == 0)
    UPD = """(amt)=>{const set=(id,v)=>{const el=document.getElementById(id); if(el) el.value=v};
        set('edit-case-id','c1'); try{populateDoctorSelect()}catch(_){}
        set('edit-case-doctor','d1'); set('edit-case-patient','م'); set('edit-case-item-select','i1'); set('edit-case-teeth-count','1'); set('edit-case-unit-price',String(amt));
        set('edit-case-date','2026-11-05'); set('edit-case-note','');
        handleUpdateCase({preventDefault(){}}); return appData.cases.find(c=>c.id==='c1').total}"""
    check('تعديل حالة داخل فترة مقفلة يُمنع (المبلغ لا يتغير)', g.evaluate(UPD, 1) == 1000)
    ev(g, "()=>{window.__keepClosed=appData.settings.closedThrough; delete appData.settings.closedThrough}")
    check('نفس التعديل ينجح عند عدم وجود إقفال (النموذج سليم)', g.evaluate(UPD, 1) == 1)
    ev(g, "()=>{appData.cases.find(c=>c.id==='c1').total=1000; appData.settings.closedThrough=window.__keepClosed; saveData()}")

    # مع تفعيل PIN: التعديل ممكن بالصلاحية فقط ويُوسَم في السجل
    ev(g, "()=>{appData.settings.pinEnabled=true; appData.settings.pinCode='1234'; appData.auditLog=[]; window.__asked=0}")
    check('مع PIN: إضافة داخل فترة مقفلة تطلب الرمز ولا تُحفظ قبله', g.evaluate(FIN, {'amount': 9, 'date': '2026-11-11'}) == 0
          and ev(g, "()=>!document.getElementById('auth-pin-modal').classList.contains('hidden')"))
    ev(g, "()=>{document.getElementById('auth-pin-input').value='0000'; authPinSubmit()}")
    check('رمز خاطئ لا ينفّذ العملية', ev(g, "()=>!appData.transactions.some(t=>t.date==='2026-11-11')"))
    ev(g, "()=>{document.getElementById('auth-pin-input').value='1234'; authPinSubmit()}")
    check('الرمز الصحيح ينفّذ العملية', ev(g, "()=>appData.transactions.some(t=>t.date==='2026-11-11' && t.amount===9)"))
    e = ev(g, "()=>appData.auditLog.filter(x=>x.a==='إضافة').pop()")
    check('العملية داخل فترة مقفلة تُوسَم في السجل (x=1)', e and e.get('x') == 1, e)
    ev(g, "()=>confirmDeleteCase('c1')")
    ev(g, "()=>{document.getElementById('auth-pin-input').value='1234'; authPinSubmit()}")
    check('حذف حالة مقفلة بالرمز يصل لنافذة التأكيد', ev(g, "()=>window.__asked===1"))

    # إقفال وفتح من الإعدادات يُسجَّلان، والتراجع بالتاريخ يحتاج صلاحية
    ev(g, "()=>{delete appData.settings.closedThrough; appData.settings.pinEnabled=false; appData.auditLog=[]; document.getElementById('set-closed-date').value='2026-10-31'; applyClosure()}")
    check('إقفال الفترة من الإعدادات', ev(g, "()=>appData.settings.closedThrough") == '2026-10-31')
    ev(g, "()=>{appData.settings.pinEnabled=true; document.getElementById('set-closed-date').value='2026-09-30'; applyClosure()}")
    check('تقديم تاريخ الإقفال للوراء يطلب الرمز ولا يتم قبله', ev(g, "()=>appData.settings.closedThrough") == '2026-10-31')
    ev(g, "()=>{document.getElementById('auth-pin-input').value='1234'; authPinSubmit()}")
    check('بعد الرمز يتغير تاريخ الإقفال', ev(g, "()=>appData.settings.closedThrough") == '2026-09-30')
    ev(g, "()=>reopenClosure()")
    ev(g, "()=>{document.getElementById('auth-pin-input').value='1234'; authPinSubmit()}")
    check('فتح الإقفال بالرمز', ev(g, "()=>appData.settings.closedThrough") is None)
    acts = ev(g, "()=>appData.auditLog.map(e=>e.a+' '+e.k)")
    check('أحداث الإقفال والفتح في السجل', acts.count('إقفال فترة') == 2 and acts.count('فتح فترة') == 1, acts)

    # عرض السجل في الواجهة
    txt = ev(g, "()=>{auditFilter='all'; renderAuditLog(); return document.getElementById('audit-list').innerText}")
    check('شاشة السجل تعرض الأحداث', 'إقفال' in txt and 'فتح' in txt, txt[:80])
    ev(g, "()=>{appData.settings.pinEnabled=false}")

    # 12-ب) مسار حفظ الحركة المالية: الإقفال أولاً، حارس الصناديق، رقم السند
    FINX = """(o)=>{const set=(id,v)=>{const el=document.getElementById(id); if(!el) return;
          if(el.tagName==='SELECT' && !Array.from(el.options).some(x=>x.value===v)) el.add(new Option(v,v));
          el.value=v};
        set('fin-edit-id',o.edit||''); set('fin-type',o.type||'expense'); set('fin-party-id',o.party||''); set('fin-vault',o.vault||'main'); set('fin-category','');
        set('fin-amount',o.amount); set('fin-date',o.date); set('fin-note','t'); set('fin-voucher-no',o.voucher||''); set('fin-owner-source',o.owner||'');
        const n=appData.transactions.length; handleSaveFinance({preventDefault(){}}); return appData.transactions.length-n}"""
    ev(g, "()=>{delete appData.settings.closedThrough; appData.settings.pinEnabled=false; appData.auditLog=[]; auditBaseline()}")

    # رفض الحفظ أثناء الإقفال: لا حفظ ولا تدقيق ولا تغيير في البيانات
    ev(g, """()=>{appData.settings.closedThrough='2026-11-30'; appData.settings.pinEnabled=false; appData.auditLog=[];
        window.__spy={save:0,toast:[]}; window.__origSave=window.saveData; window.__origToast=window.showToast;
        window.saveData=function(){window.__spy.save++; return window.__origSave.apply(this,arguments)};
        window.showToast=function(m,t){window.__spy.toast.push(m); return window.__origToast.apply(this,arguments)};
        window.__txBefore=JSON.stringify(appData.transactions)}""")
    n = g.evaluate(FINX, {'amount': 5, 'date': '2026-11-10'})
    sp = ev(g, "()=>({save:window.__spy.save, toast:window.__spy.toast, same:JSON.stringify(appData.transactions)===window.__txBefore, audit:appData.auditLog.length})")
    check('الحفظ أثناء الإقفال يُرفض: لا سجل جديد ولا تغيير في الحركات', n == 0 and sp['same'], sp)
    check('الحفظ أثناء الإقفال لا يستدعي saveData ولا يكتب في سجل التدقيق', sp['save'] == 0 and sp['audit'] == 0, sp)
    check('الرفض أثناء الإقفال يُبلغ المستخدم برسالة الفترة المقفلة', any('مقفلة' in m for m in sp['toast']), sp)
    ev(g, "()=>{window.saveData=window.__origSave; window.showToast=window.__origToast; delete appData.settings.closedThrough}")

    # رقم السند يُحفظ مقصوصاً عند الإضافة والتعديل
    g.evaluate(FINX, {'amount': 3, 'date': '2026-12-09', 'voucher': '  V-77 '})
    v1 = ev(g, "()=>appData.transactions[appData.transactions.length-1]")
    check('رقم السند يُحفظ مقصوصاً عند الإضافة', v1['voucherNo'] == 'V-77', v1)
    g.evaluate(FINX, {'amount': 3, 'date': '2026-12-09', 'voucher': 'V-78', 'edit': v1['id']})
    v2 = ev(g, "()=>appData.transactions.find(t=>t.id==='%s')" % v1['id'])
    check('رقم السند يُحفظ عند التعديل', v2['voucherNo'] == 'V-78' and v2['amount'] == 3, v2)

    # رقم الإرسالية يُحفظ مع الحالة الجديدة (الأساس يحفظه، فلا حاجة لغلاف يعيد حفظه)
    r = ev(g, """()=>{const set=(id,v)=>{const el=document.getElementById(id); if(el) el.value=v};
        try{populateDoctorSelect(); populateCaseItemsSelect()}catch(_){}
        set('case-doctor','d1'); set('case-patient','ش'); set('case-item-select','i1'); set('case-teeth-count','1'); set('case-unit-price','10');
        set('case-date','2026-12-07'); set('case-note',''); set('case-shipment','  S-5 '); appData.settings.openReceiptAfterSave=false;
        const n=appData.cases.length; handleSaveCase({preventDefault(){}});
        const c=appData.cases[appData.cases.length-1]; return {added:appData.cases.length-n, ship:c.shipmentNo, cleared:document.getElementById('case-shipment').value}}""")
    check('رقم الإرسالية يُحفظ مقصوصاً مع الحالة الجديدة ويُفرَّغ الحقل', r['added'] == 1 and r['ship'] == 'S-5' and r['cleared'] == '', r)
    ev(g, "()=>{appData.auditLog=[]; auditBaseline()}")

    # حارس الأرصدة بين الصناديق
    b0 = ev(g, "()=>getVaultStats('owner').balance")
    check('إيداع خارجي في صندوق المالك ينجح', g.evaluate(FINX, {'type': 'owner_deposit', 'owner': 'external', 'amount': 100, 'date': '2026-12-10'}) == 1)
    b1 = ev(g, "()=>getVaultStats('owner').balance")
    check('رصيد صندوق المالك يزيد بمقدار الإيداع', abs((b1 - b0) - 100) < 0.001, [b0, b1])
    n = g.evaluate(FINX, {'type': 'owner_withdraw', 'owner': 'transfer_to_main', 'amount': b1 + 1, 'date': '2026-12-10'})
    check('سحب أكبر من رصيد صندوق المالك يُرفض', n == 0 and abs(ev(g, "()=>getVaultStats('owner').balance") - b1) < 0.001)
    n = g.evaluate(FINX, {'type': 'owner_withdraw', 'owner': 'transfer_to_main', 'amount': b1, 'date': '2026-12-10'})
    wid = ev(g, "()=>appData.transactions[appData.transactions.length-1].id")
    check('سحب بكامل الرصيد يُقبل ويصفّر الصندوق', n == 1 and abs(ev(g, "()=>getVaultStats('owner').balance")) < 0.001)
    g.evaluate(FINX, {'type': 'owner_withdraw', 'owner': 'transfer_to_main', 'amount': b1 + 1, 'date': '2026-12-10', 'edit': wid})
    check('تعديل سحب إلى مبلغ أكبر من المتاح يُرفض (المبلغ لا يتغير)', ev(g, "()=>appData.transactions.find(t=>t.id==='%s').amount" % wid) == b1)
    g.evaluate(FINX, {'type': 'owner_withdraw', 'owner': 'transfer_to_main', 'amount': b1, 'date': '2026-12-10', 'edit': wid})
    check('تعديل سحب بنفس المبلغ لا يحسب السحب نفسه مرتين', ev(g, "()=>appData.transactions.find(t=>t.id==='%s').amount" % wid) == b1)
    ev(g, "()=>{appData.auditLog=[]; auditBaseline()}")

    # 12-ج) المسار الموحّد: لا تغليف، والترتيب ثابت، والإقفال يسبق الحارس ولا تصل العملية المرفوضة للحفظ أو التدقيق
    import re
    html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    wraps = re.findall(r'window\.handleSaveFinance\s*=(?!=)|=\s*window\.handleSaveFinance\s*;', html)
    check('لا يوجد تغليف أو إعادة إسناد لـ handleSaveFinance في الملف', not wraps, wraps)
    check('تعريف handleSaveFinance واحد فقط', len(re.findall(r'function\s+handleSaveFinance\s*\(', html)) == 1)
    src = ev(g, "()=>handleSaveFinance.toString()")
    order = [src.find(n) for n in ('validateFinancePayload', 'assertPeriodNotLocked', 'assertVaultBalanceSufficient', 'persistFinanceRecord')]
    check('ترتيب المسار: التحقق ثم الإقفال ثم حارس الرصيد ثم الحفظ', all(i >= 0 for i in order) and order == sorted(order), order)

    ev(g, """()=>{window.__p={persist:0,save:0,toast:[]}; window.__op=window.persistFinanceRecord; window.__os=window.saveData; window.__ot=window.showToast;
        window.persistFinanceRecord=function(){window.__p.persist++; return window.__op.apply(this,arguments)};
        window.saveData=function(){window.__p.save++; return window.__os.apply(this,arguments)};
        window.showToast=function(m){window.__p.toast.push(m); return window.__ot.apply(this,arguments)};
        appData.settings.closedThrough='2026-12-31'; appData.settings.pinEnabled=false; appData.auditLog=[]; auditBaseline()}""")
    ownBal = ev(g, "()=>getVaultStats('owner').balance")
    n = g.evaluate(FINX, {'type': 'owner_withdraw', 'owner': 'transfer_to_main', 'amount': ownBal + 50, 'date': '2026-12-10'})
    sp = ev(g, "()=>({p:window.__p.persist, s:window.__p.save, t:window.__p.toast, a:appData.auditLog.length})")
    check('فترة مقفلة + رصيد غير كافٍ: يُرفض ولا يصل إلى persistFinanceRecord ولا saveData ولا التدقيق',
          n == 0 and sp['p'] == 0 and sp['s'] == 0 and sp['a'] == 0, sp)
    check('فحص الإقفال يسبق حارس الرصيد (رسالة الإقفال لا رسالة الرصيد)',
          any('مقفلة' in m for m in sp['t']) and not any('الرصيد غير كافٍ' in m for m in sp['t']), sp)

    # مع الرمز: لا حفظ قبل إدخاله، والتنفيذ بعده يمرّ من نفس المسار مرة واحدة فقط
    ev(g, "()=>{appData.settings.pinEnabled=true; appData.settings.pinCode='1234'; window.__p.persist=0; window.__p.save=0; appData.auditLog=[]}")
    n = g.evaluate(FINX, {'amount': 4, 'date': '2026-12-12'})
    sp = ev(g, "()=>({p:window.__p.persist, s:window.__p.save, pin:!document.getElementById('auth-pin-modal').classList.contains('hidden')})")
    check('مع الرمز: الطلب المقفل يوقف الحفظ ويطلب الرمز', n == 0 and sp['p'] == 0 and sp['s'] == 0 and sp['pin'], sp)
    ev(g, "()=>{document.getElementById('auth-pin-input').value='0000'; authPinSubmit()}")
    check('رمز خاطئ: لا يصل إلى الحفظ', ev(g, "()=>window.__p.persist") == 0)
    ev(g, "()=>{document.getElementById('auth-pin-input').value='1234'; authPinSubmit()}")
    r = ev(g, "()=>({p:window.__p.persist, saved:appData.transactions.some(t=>t.date==='2026-12-12'&&t.amount===4), x:(appData.auditLog.filter(e=>e.a==='إضافة').pop()||{}).x})")
    check('رمز صحيح: يمرّ من المسار نفسه مرة واحدة ويُوسَم في التدقيق', r['p'] == 1 and r['saved'] and r['x'] == 1, r)
    ev(g, """()=>{window.persistFinanceRecord=window.__op; window.saveData=window.__os; window.showToast=window.__ot;
        delete appData.settings.closedThrough; appData.settings.pinEnabled=false; appData.auditLog=[]; auditBaseline()}""")

    # 12-د) الإصلاحات الأربعة: بوابة الإقفال، فشل الحارس بإغلاق، تعديل سجل مفقود، معرّفات فريدة
    ev(g, """()=>{window.__p={save:0,toast:[]}; window.__os=window.saveData; window.__ot=window.showToast;
        window.saveData=function(){window.__p.save++; return window.__os.apply(this,arguments)};
        window.showToast=function(m){window.__p.toast.push(m); return window.__ot.apply(this,arguments)};
        appData.settings.closedThrough='2026-12-31'; appData.settings.pinEnabled=true; appData.settings.pinCode='1234'; appData.auditLog=[]; auditBaseline()}""")
    # 1) لا يمكن لسكربت خارجي تجاوز البوابة
    ev(g, "()=>{window.__gateBypass=true}")
    n = g.evaluate(FINX, {'amount': 7, 'date': '2026-12-05'})
    pin = ev(g, "()=>!document.getElementById('auth-pin-modal').classList.contains('hidden')")
    check('window.__gateBypass=true من الخارج لا يتجاوز الإقفال (مع PIN: يطلب الرمز ولا يحفظ)',
          n == 0 and pin and ev(g, "()=>window.__p.save") == 0, [n, pin])
    ev(g, "()=>{document.getElementById('auth-pin-modal').classList.add('hidden'); appData.settings.pinEnabled=false}")
    n = g.evaluate(FINX, {'amount': 7, 'date': '2026-12-05'})
    check('window.__gateBypass=true من الخارج لا يتجاوز الإقفال (بدون PIN: يُمنع)', n == 0 and ev(g, "()=>window.__p.save") == 0, n)
    ev(g, "()=>{window.__gateBypass=false; delete appData.settings.closedThrough; window.__p.save=0; window.__p.toast=[]}")

    # 2) حارس الرصيد يفشل بإغلاق
    ev(g, "()=>{window.__ogv=window.getVaultStats; window.getVaultStats=function(){throw new Error('boom')}}")
    n1 = g.evaluate(FINX, {'type': 'owner_withdraw', 'owner': 'transfer_to_main', 'amount': 1, 'date': '2026-12-20'})
    n2 = g.evaluate(FINX, {'type': 'owner_deposit', 'owner': 'transfer_from_main', 'amount': 1, 'date': '2026-12-20'})
    sp = ev(g, "()=>({s:window.__p.save,t:window.__p.toast})")
    check('تعذّر حساب الرصيد: يُمنع السحب/التحويل ولا حفظ ولا حركة جديدة', n1 == 0 and n2 == 0 and sp['s'] == 0, sp)
    check('تعذّر حساب الرصيد: تظهر رسالة خطأ لا رسالة نجاح', any('تعذّر التحقق من رصيد' in m for m in sp['t']) and not any(m.startswith('تم') for m in sp['t']), sp)
    ev(g, "()=>{window.getVaultStats=window.__ogv; window.__p.save=0; window.__p.toast=[]}")

    # 3) تعديل سجل غير موجود
    before = ev(g, "()=>JSON.stringify(appData.transactions)")
    n = g.evaluate(FINX, {'edit': 'tx_missing', 'amount': 9, 'date': '2026-12-20'})
    sp = ev(g, "()=>({s:window.__p.save,t:window.__p.toast,same:JSON.stringify(appData.transactions)})")
    check('تعديل سجل غير موجود: لا saveData ولا تغيير في البيانات', n == 0 and sp['s'] == 0 and sp['same'] == before, sp['s'])
    check('تعديل سجل غير موجود: لا رسالة نجاح بل رسالة خطأ', not any('تم تعديل' in m for m in sp['t']) and any('تعذّر العثور' in m for m in sp['t']), sp['t'])
    ev(g, "()=>{window.__p.save=0; window.__p.toast=[]}")

    # 4) معرّفات فريدة عند حفظين في نفس الميلي ثانية
    ev(g, """()=>{window.__od=Date.now; Date.now=()=>1800000000000; window.__ogr=crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues=(a)=>{a.fill(0); return a}; Math.random=()=>0.5}""")
    g.evaluate(FINX, {'amount': 11, 'date': '2026-12-21'})
    g.evaluate(FINX, {'amount': 12, 'date': '2026-12-21'})
    ids = ev(g, "()=>appData.transactions.filter(t=>t.date==='2026-12-21').map(t=>t.id)")
    check('حفظان في نفس الميلي ثانية: معرّفان مختلفان ويُحفظان معاً',
          len(ids) == 2 and ids[0] != ids[1] and all(i.startswith('tx_') for i in ids), ids)
    ev(g, "()=>{Date.now=window.__od; crypto.getRandomValues=window.__ogr}")
    ids2 = ev(g, "()=>{const a=[];for(let i=0;i<500;i++)a.push(newTxId());return new Set(a).size}")
    check('newTxId: 500 معرّفاً متتالياً كلها فريدة', ids2 == 500, ids2)
    ev(g, """()=>{window.saveData=window.__os; window.showToast=window.__ot;
        delete appData.settings.closedThrough; appData.settings.pinEnabled=false; appData.auditLog=[]; auditBaseline()}""")

    # 13) السجل يبقى بعد إعادة تحميل الصفحة
    ev(g, "()=>{appData.auditLog=[{id:'au_keep',at:new Date().toISOString(),by:'x',a:'تعديل',k:'حالة',d:{}}]; saveData(); if(typeof persistNow==='function') persistNow()}")
    g.wait_for_timeout(500); g.reload(); g.wait_for_timeout(2500)
    kept = ev(g, "()=>(appData.auditLog||[]).some(e=>e.id==='au_keep')")
    check('سجل التدقيق يُحفظ ويعود بعد إعادة التحميل', kept)

    check('لا أخطاء في الصفحة', not errs, errs[:2])
    b.close()
finally:
  srv.kill()

print('\nالنتيجة:', ('نجحت كل الاختبارات' if not fails else 'فشل: ' + '، '.join(fails)) + (f' (تخطّي {len(skips)})' if skips else ''))
sys.exit(1 if fails else 0)
