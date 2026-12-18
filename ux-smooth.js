/* ارتداد مطاطي خفيف (سحب قليل) لأجهزة أندرويد. على iOS يعمل أصلياً. */
(function(){
  try{
    var ua = navigator.userAgent || '';
    var isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS || !('ontouchstart' in window)) return;
    var main = document.querySelector('#app-shell main');
    if (!main) return;

    var D = 52, C = 0.5;                 /* D = أقصى مسافة تمدد بالبكسل، C = شدة المقاومة */
    var startY = 0, maxScroll = 0, active = false, dragging = false, dir = 0, off = 0, raf = 0, timer = 0;

    function rubber(x){ var a = Math.abs(x); return (x < 0 ? -1 : 1) * (1 - 1 / ((a * C / D) + 1)) * D; }
    function paint(){ raf = 0; main.style.transform = 'translate3d(0,' + off.toFixed(1) + 'px,0)'; }
    function innerScrollable(el){
      while (el && el !== document.body && el.nodeType === 1){
        if (el.scrollHeight > el.clientHeight + 1){
          var o = getComputedStyle(el).overflowY;
          if (o === 'auto' || o === 'scroll') return true;
        }
        el = el.parentElement;
      }
      return false;
    }
    function begin(){
      clearTimeout(timer);
      dragging = true;
      main.style.transition = 'none';
      main.style.willChange = 'transform';
    }
    function release(){
      if (!dragging) return;
      dragging = false; dir = 0; off = 0;
      if (raf){ cancelAnimationFrame(raf); raf = 0; }
      main.style.transition = 'transform .42s cubic-bezier(.22,1,.36,1)';
      main.style.transform = 'translate3d(0,0,0)';
      timer = setTimeout(function(){ main.style.transition = ''; main.style.transform = ''; main.style.willChange = ''; }, 460);
    }

    document.addEventListener('touchstart', function(e){
      active = false;
      if (dragging) release();
      if (e.touches.length !== 1) return;
      if (document.querySelector('.fixed.inset-0:not(.hidden)')) return;
      if (innerScrollable(e.target)) return;
      var de = document.documentElement;
      maxScroll = de.scrollHeight - window.innerHeight;     /* مرة واحدة فقط لكل لمسة */
      startY = e.touches[0].clientY;
      active = true;
    }, { passive: true });

    document.addEventListener('touchmove', function(e){
      if (!active) return;
      var y = e.touches[0].clientY, sc = window.pageYOffset || 0, d = y - startY;
      if (!dragging){
        var atTop = sc <= 0, atBottom = sc >= maxScroll - 1;
        if ((d > 6 && atTop) || (d < -6 && atBottom)){ dir = d > 0 ? 1 : -1; begin(); }
        else { if ((d > 0 && !atTop) || (d < 0 && !atBottom)) startY = y; return; }
      }
      if (d * dir <= 0){ release(); startY = y; return; }   /* عاد الإصبع: أنهِ التمدد بنعومة */
      off = rubber(d - dir * 6);
      if (!raf) raf = requestAnimationFrame(paint);
    }, { passive: true });

    ['touchend','touchcancel'].forEach(function(ev){
      document.addEventListener(ev, function(){ active = false; release(); }, { passive: true });
    });
  }catch(err){}
})();
