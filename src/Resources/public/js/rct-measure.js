/* RCT Maß-Bild (rct_measure, v1.7.45 – Umriss-Messung im Hintergrund)
   1. Umriss: liest den Alphakanal des Bildes (verkleinert) und legt das Maßband exakt
      von der Unterkante bis zur Oberkante des sichtbaren Werkstücks (--rm-top/--rm-bot),
      die gestrichelten Maßhilfslinien reichen bis an den Umriss (--rm-ext-*).
   2. Messen: .is-measured + hochzählende Zahl, sobald das Element sichtbar ist –
      im Inhaltsslider nur im aktiven Slide, bei jedem Slidewechsel neu.
   3. Pause von außen: Vorfahre mit [data-rct-measure-pause] hält alles zurück
      (z. B. solange ein Slider ausgeblendet ist); danach window.rctMeasure.pruefen(). */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var de = (document.documentElement.lang || 'de').toLowerCase().indexOf('de') === 0;
  var alle = [], sichtbar = new WeakMap();

  function fmt(n) { return Math.round(n).toLocaleString(de ? 'de-DE' : 'en-US'); }

  // ── 1. Umriss ──────────────────────────────────────────────────────────────
  function umriss(el) {
    var img = el.querySelector('.rct-measure__img'), ruler = el.querySelector('.rct-measure__ruler');
    if (!img || !ruler) return;
    var box = null;   // Umriss in Bildanteilen 0..1
    // v1.7.45 (PageSpeed): Das große Werkstückbild NICHT mehr im Hauptthread entpacken (drawImage auf das volle AVIF kostete
    // ~100 ms pro Bild). img.decode() entpackt im Hintergrund, createImageBitmap verkleinert asynchron auf 120 px –
    // für den Umriss reicht das kleine Bild. Erst wenn der Browser Luft hat (nach „load“, im Leerlauf). Ältere Browser: wie bisher.
    function spaeter(fn) {
      function los() { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 200); }
      if (document.readyState === 'complete') los(); else window.addEventListener('load', los, { once: true });
    }
    function messen() {
      var W = 120, H = Math.max(8, Math.round(W * img.naturalHeight / img.naturalWidth));
      function pixel(quelle) {
        var c = document.createElement('canvas'); c.width = W; c.height = H;
        var x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(quelle, 0, 0, W, H);
        return x.getImageData(0, 0, W, H).data;
      }
      if (window.createImageBitmap && img.decode) {
        img.decode().then(function () {
          return createImageBitmap(img, { resizeWidth: W, resizeHeight: H, resizeQuality: 'low' });
        }).then(function (bm) {
          var d = pixel(bm); if (bm.close) bm.close(); auswerten(d);
        }).catch(function () { try { auswerten(pixel(img)); } catch (e) { /* fremde Herkunft o. ä. */ } });
      } else {
        try { auswerten(pixel(img)); } catch (e) { /* fremde Herkunft o. ä. */ }
      }
      function auswerten(d) { umrissAus(d, W, H); }
    }
    function umrissAus(d, W, H) {
      try {
        var top = -1, bot = -1, X, Y;
        function voll(xx, yy) { return d[(yy * W + xx) * 4 + 3] > 40; }
        for (Y = 0; Y < H && top < 0; Y++) for (X = 0; X < W; X++) if (voll(X, Y)) { top = Y; break; }
        for (Y = H - 1; Y >= 0 && bot < 0; Y--) for (X = 0; X < W; X++) if (voll(X, Y)) { bot = Y; break; }
        if (top < 0) return;
        var band = Math.max(1, Math.round((bot - top) * 0.04));
        function rand(y0, y1, links) {   // äußerste deckende Spalte in einem Zeilenband
          var best = links ? W : -1;
          for (Y = y0; Y <= y1; Y++) for (X = 0; X < W; X++) if (voll(X, Y)) { if (links) best = Math.min(best, X); else best = Math.max(best, X); }
          return best;
        }
        var links = el.classList.contains('side-left');
        box = {
          top: top / H, bot: (H - 1 - bot) / H,
          oben: (links ? rand(top, top + band, true) : W - 1 - rand(top, top + band, false)) / W,
          unten: (links ? rand(bot - band, bot, true) : W - 1 - rand(bot - band, bot, false)) / W
        };
        setzen();
      } catch (e) { /* fremde Herkunft o. ä. → Band über die ganze Bildhöhe */ }
    }
    function setzen() {
      if (!box) return;
      var w = img.clientWidth, luecke = Math.max(0, img.getBoundingClientRect().left - ruler.getBoundingClientRect().right);
      if (!w) return;
      if (!el.classList.contains('side-left')) luecke = Math.max(0, ruler.getBoundingClientRect().left - img.getBoundingClientRect().right);
      el.style.setProperty('--rm-luft-oben', box.top.toFixed(4));    // Luft im Bild als Anteil – z. B. um das Teil auf den Boden zu stellen
      el.style.setProperty('--rm-luft-unten', box.bot.toFixed(4));
      ruler.style.setProperty('--rm-top', (box.top * 100).toFixed(2) + '%');
      ruler.style.setProperty('--rm-bot', (box.bot * 100).toFixed(2) + '%');
      ruler.style.setProperty('--rm-ext-top', Math.round(luecke + box.oben * w - 4) + 'px');
      ruler.style.setProperty('--rm-ext-bot', Math.round(luecke + box.unten * w - 4) + 'px');
    }
    if (img.complete && img.naturalWidth) spaeter(messen); else img.addEventListener('load', function () { spaeter(messen); }, { once: true });
    if (window.ResizeObserver) new ResizeObserver(setzen).observe(img);
  }

  // ── 2. Messen (Zahl zählt hoch) ────────────────────────────────────────────
  function zaehlen(el) {
    var n = el.querySelector('.rct-measure__num'); if (!n) return;
    var ziel = +n.getAttribute('data-to') || 0;
    if (reduce) { n.textContent = fmt(ziel); return; }
    var t0 = 0, dauer = 1100;
    n.textContent = fmt(0);
    function f(t) {
      if (!t0) t0 = t;
      var k = Math.min((t - t0) / dauer, 1); k = 1 - Math.pow(1 - k, 3);
      n.textContent = fmt(ziel * k);
      if (k < 1 && el.classList.contains('is-measured')) requestAnimationFrame(f); else n.textContent = fmt(ziel);
    }
    requestAnimationFrame(f);
  }
  function aktiv(el) {
    if (!sichtbar.get(el)) return false;
    if (el.closest('[data-rct-measure-pause]')) return false;
    var slide = el.closest('.swiper-slide');
    return !slide || slide.classList.contains('swiper-slide-active');
  }
  function pruefen() {
    alle.forEach(function (el) {
      var an = aktiv(el), war = el.classList.contains('is-measured');
      if (an && !war) { el.classList.add('is-measured'); zaehlen(el); }
      else if (!an && war) el.classList.remove('is-measured');
    });
  }

  function start() {
    var neu = [].slice.call(document.querySelectorAll('.rct-measure')).filter(function (el) { return alle.indexOf(el) < 0; });
    if (!neu.length) return;
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {   // sichtbar = gut ein Drittel des Elements ODER des Fensters (große Elemente erreichen nie 35 %)
        sichtbar.set(e.target, e.isIntersecting && (e.intersectionRatio >= 0.35 || e.intersectionRect.height >= innerHeight * 0.3));
      });
      pruefen();
    }, { threshold: [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1] }) : null;
    neu.forEach(function (el) {
      alle.push(el);
      umriss(el);
      if (io) io.observe(el); else sichtbar.set(el, true);
      var slide = el.closest('.swiper-slide');   // Slidewechsel: Swiper setzt die Klassen am Slide
      if (slide && window.MutationObserver) new MutationObserver(pruefen).observe(slide, { attributes: true, attributeFilter: ['class'] });
    });
    pruefen();
  }

  window.rctMeasure = { pruefen: pruefen, start: start };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('load', start);
})();
