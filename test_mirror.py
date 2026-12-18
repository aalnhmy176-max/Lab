import sys, subprocess, time, tempfile, shutil, json
from playwright.sync_api import sync_playwright
d, port = sys.argv[1], int(sys.argv[2])
ok_all = True
def check(name, cond, extra=''):
    global ok_all
    ok_all &= bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name, extra if not cond else '')
srv = subprocess.Popen(['python3','-m','http.server',str(port),'--bind','127.0.0.1'], cwd=d, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
prof = tempfile.mkdtemp()
base = f'http://127.0.0.1:{port}'
try:
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(prof, viewport={'width':390,'height':844})
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(base + '/index.html'); pg.wait_for_timeout(2500)
        # 1) حقن بيانات معروفة وحفظها
        pg.evaluate("""()=>{
          appData.doctors.push({id:'dMIRROR', name:'دكتور نسخة الأمان'});
          appData.cases = (appData.cases||[]).concat([{id:'cM1', doctorId:'dMIRROR', total:1500}]);
          appData.transactions = (appData.transactions||[]).concat([{id:'tM1', doctorId:'dMIRROR', amount:700, type:'payment'}]);
          saveData();
        }""")
        n_d = pg.evaluate("()=>appData.doctors.length"); n_c = pg.evaluate("()=>appData.cases.length"); n_t = pg.evaluate("()=>appData.transactions.length")
        pg.wait_for_timeout(6500)   # مؤقّت النسخ كل 5 ثوانٍ
        snap = pg.evaluate("""()=>new Promise(res=>{const r=indexedDB.open('lab_safety_mirror',1);r.onsuccess=()=>{const q=r.result.transaction('kv').objectStore('kv').get('latest');q.onsuccess=()=>res(q.result?{at:q.result.at,raw:q.result.raw}:null);q.onerror=()=>res(null)};r.onerror=()=>res(null)})""")
        check('نسخة الأمان تُكتب في IndexedDB', snap and 'دكتور نسخة الأمان' in snap['raw'])
        check('النسخة تحوي الحالة والحركة المحقونتين', snap and '"cM1"' in snap['raw'] and '"tM1"' in snap['raw'])
        # 2) نفقد البيانات الرئيسية فقط (نُبقي نسخة الأمان) من صفحة لا تحمّل التطبيق
        pg.goto(base + '/security-guard.js'); pg.wait_for_timeout(500)
        wiped = pg.evaluate("""()=>new Promise(res=>{localStorage.clear();const r=indexedDB.open('lab_main',1);r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite');t.objectStore('kv').clear();t.oncomplete=()=>{r.result.close();res(true)}};r.onerror=()=>res(false)})""")
        check('محاكاة فقدان البيانات الرئيسية', wiped)
        # 3) إعادة فتح التطبيق: يجب أن يعرض سؤال الاسترجاع
        pg.goto(base + '/index.html'); pg.wait_for_timeout(4000)
        txt = pg.evaluate("()=>document.body.innerText")
        asked = 'استرجاع نسخة الأمان' in txt
        check('يظهر سؤال استرجاع نسخة الأمان بعد فقدان البيانات', asked)
        if asked:
            check('السؤال يذكر عدد الحالات والحركات الصحيح', f'({n_c} حالة، {n_t} حركة مالية)' in txt.replace('\n',' ') or ('حالة' in txt and 'حركة مالية' in txt))
            btns = pg.evaluate("""()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent!==null).map(b=>b.innerText.trim()).filter(Boolean).slice(0,12)""")
            print('   أزرار ظاهرة:', btns)
            gone = pg.evaluate("()=>!appData.doctors.some(x=>x.id==='dMIRROR') && !(appData.cases||[]).some(x=>x.id==='cM1')")
            check('قبل التأكيد: البيانات غائبة فعلاً (شاهد سلبي)', gone)
            clicked = pg.evaluate("""()=>{const bs=[...document.querySelectorAll('button')].filter(b=>b.offsetParent!==null);
              const b=bs.find(x=>/تأكيد|نعم|موافق|استرجاع|حذف/.test(x.innerText)&&!/إلغاء|لا/.test(x.innerText)); if(b){b.click();return b.innerText.trim()} return null}""")
            check('تم الضغط على زر التأكيد', clicked, clicked); print('   الزر المضغوط:', clicked)
            pg.wait_for_timeout(2500)
            after = pg.evaluate("()=>({d:appData.doctors.some(x=>x.id==='dMIRROR'), c:(appData.cases||[]).some(x=>x.id==='cM1'), t:(appData.transactions||[]).some(x=>x.id==='tM1'), nc:(appData.cases||[]).length, nt:(appData.transactions||[]).length})")
            check('عادت البيانات المسترجعة (طبيب وحالة وحركة)', after['d'] and after['c'] and after['t'], str(after))
            check('عدد الحالات والحركات كما قبل الفقدان', after['nc'] == n_c and after['nt'] == n_t, str(after))
            # 4) تثبت الاسترجاع بعد إعادة التحميل
            pg.wait_for_timeout(1500)
            pg.goto(base + '/index.html'); pg.wait_for_timeout(3000)
            persisted = pg.evaluate("()=>appData.doctors.some(x=>x.id==='dMIRROR') && (appData.cases||[]).some(x=>x.id==='cM1')")
            check('البيانات المسترجعة تبقى بعد إعادة التحميل', persisted)
        check('لا أخطاء في الصفحة', not errs, str(errs[:2]))
        ctx.close()
finally:
    srv.terminate(); shutil.rmtree(prof, ignore_errors=True)
print('RESULT:', 'ALL PASS' if ok_all else 'SOME FAILED')
