/* RCT Vorher/Nachher (rct_compare, v1.7.52)
   - Maus/Finger: Klick oder Ziehen irgendwo im Bild setzt den Regler (Pointer Events,
     touch-action: pan-y im CSS → senkrechtes Wischen scrollt weiter die Seite).
   - Tastatur/Screenreader: das unsichtbare Range-Feld (Pfeiltasten, Pos1/Ende).
   - Hinweis: beim ersten Sichtbarwerden schwingt der Regler einmal sanft aus (nicht bei
     prefers-reduced-motion und nicht, wenn schon jemand angefasst hat). */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function init(el) {
    if (el.dataset.rcReady) return;
    el.dataset.rcReady = '1';
    var range = el.querySelector('.rct-compare__range');
    var lblB = el.querySelector('.rct-compare__label.is-before');
    var lblA = el.querySelector('.rct-compare__label.is-after');
    var pos = range ? parseFloat(range.value) || 50 : 50;
    var touched = false, dragging = false, raf = 0;

    // fromRange: Wert kam aus dem Range-Feld (Tastatur) → das Feld nicht zurückschreiben
    function set(p, fromRange) {
      pos = Math.max(0, Math.min(100, p));
      if (range && !fromRange) range.value = Math.round(pos);
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        el.style.setProperty('--rc-pos', pos + '%');
        // Schild ausblenden, wenn der Regler darüber liegt (Breite des Schilds in %)
        var w = el.clientWidth || 1;
        if (lblB) el.classList.toggle('hide-before', pos < (lblB.offsetLeft + lblB.offsetWidth + 8) / w * 100);
        if (lblA) el.classList.toggle('hide-after', pos > (lblA.offsetLeft - 8) / w * 100);
      });
    }
    function fromEvent(e) {
      var r = el.getBoundingClientRect();
      return (e.clientX - r.left) / r.width * 100;
    }

    el.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      touched = dragging = true;
      el.classList.add('is-dragging');
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      set(fromEvent(e));
    });
    el.addEventListener('pointermove', function (e) { if (dragging) set(fromEvent(e)); });
    function stop() { dragging = false; el.classList.remove('is-dragging'); }
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('lostpointercapture', stop);

    if (range) range.addEventListener('input', function () { touched = true; set(parseFloat(range.value), true); });

    set(pos);

    // einmaliger Hinweis: 50 → 42 → 58 → 50, weich
    if (reduce || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      setTimeout(function () {
        if (touched) return;
        var start = pos, t0 = performance.now(), dur = 1400;
        (function step(now) {
          if (touched) return;
          var t = Math.min(1, (now - t0) / dur);
          set(start + Math.sin(t * Math.PI * 2) * 8 * (1 - t));
          if (t < 1) requestAnimationFrame(step); else set(start);
        })(t0);
      }, 400);
    }, { threshold: 0.6 });
    io.observe(el);
  }

  function all() { document.querySelectorAll('.rct-compare').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all); else all();
  window.rctCompare = { init: all };
})();
