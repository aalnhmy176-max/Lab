// خيار عرض المحتوى على الشاشات الكبيرة (يُحفظ على هذا الجهاز)
(function () {
  let v = 'wide';
  try { v = localStorage.getItem('lab-layout') || v; } catch (e) {}
  document.documentElement.dataset.layout = v;
  const panel = document.getElementById('stab-general');
  if (!panel) return;
  const lab = document.createElement('label');
  lab.className = 'block text-xs font-bold text-slate-700';
  lab.innerHTML = 'عرض المحتوى على الآيباد والكمبيوتر<select class="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5"><option value="wide">واسع (يملأ الشاشة)</option><option value="narrow">ضيق (مثل الجوال)</option></select>';
  const sel = lab.querySelector('select');
  sel.value = v;
  sel.onchange = () => { document.documentElement.dataset.layout = sel.value; try { localStorage.setItem('lab-layout', sel.value); } catch (e) {} };
  panel.prepend(lab);
})();
