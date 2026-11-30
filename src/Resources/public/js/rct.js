/**
 * RCT – Rallos Contao Toolbox
 * Theme JavaScript v2.8.0 - "Symmetric State Machine"
 *
 * v2.5: Sidebar-State nach Seitenwechsel korrekt synchronisieren.
 * v2.6: Rechte Sidebar persistiert. Beide FOUC-Guards sauber entfernt.
 * v2.7: Layout-Switcher. Gemeinsamer Dropdown-Listener. Kein Race-Condition.
 * v2.8: Symmetrische Body-Class-Logik fuer beide Sidebars:
 *       Pro Sidebar IMMER genau eine Klasse aus {rct-left-open, rct-left-closed}
 *       bzw. {rct-right-open, rct-right-closed}. Nie beide, nie keine. Damit
 *       sind Mischzustaende ueber Layout-Switches hinweg unmoeglich.
 */
(function () {
  'use strict';

  // Speicher mit Rückfall: Sperrt der Browser localStorage (privates Fenster, strenge Datenschutz-Einstellungen),
  // merkt sich RCT die Werte nur bis zum Neuladen, statt abzustürzen
  const store = (function () {
    try {
      const s = window.localStorage, k = '__rct_test';
      s.setItem(k, '1'); s.removeItem(k);
      return s;
    } catch (e) {
      const m = {};
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
        setItem: function (k, v) { m[k] = String(v); },
        removeItem: function (k) { delete m[k]; }
      };
    }
  })();

  /* Hilfsfunktionen */
  function isMobile() {
    return window.innerWidth <= 1024;
  }

  function isWebGLSupported() {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
    } catch (e) {
      return false;
    }
  }

  // Sidebar-State-Helper. Setzen IMMER genau eine Klasse pro Sidebar
  // (open XOR closed). Damit kein Mischzustand moeglich.
  function setLeftState(open) {
    const b = document.body;
    b.classList.toggle('rct-left-open',   !!open);
    b.classList.toggle('rct-left-closed', !open);
  }
  function setRightState(open) {
    const b = document.body;
    b.classList.toggle('rct-right-open',   !!open);
    b.classList.toggle('rct-right-closed', !open);
  }

  // Default-Sidebar-State je Layout. Single Source of Truth.
  function getLayoutDefaults(layout) {
    switch (layout) {
      case 'sidebar-right': return { left: false, right: true  };
      case 'topnav':        return { left: false, right: false };
      case 'classic':       return { left: false, right: false };
      case 'sidebar':
      default:              return { left: true,  right: false };
    }
  }

  function currentLayout() {
    return document.documentElement.getAttribute('data-layout') || 'sidebar';
  }

  document.addEventListener('DOMContentLoaded', function () {

    /* ------------------------------------------------------------------
       1. SIDEBAR-STATE-INIT
       State-Logik (symmetrisch fuer beide Sidebars):
         body.rct-left-open    XOR  body.rct-left-closed   (immer genau eine)
         body.rct-right-open   XOR  body.rct-right-closed  (immer genau eine)
       Mobile: beide immer closed (Sidebars sind Overlays, kein Layout-Platz).
    ------------------------------------------------------------------ */

    const sidebarLeft   = document.getElementById('left');
    const toggleBtnLeft = document.getElementById('rct-nav-toggle');
    const closeBtnLeft  = document.querySelector('.rct-sidebar-close-btn');
    const body          = document.body;

    function syncSidebarState() {
      // 1) Body-Klassen setzen (decken die Vars ab)
      // 2) DANACH FOUC-Klassen ablegen — Reihenfolge wichtig, sonst gibt es
      //    einen kurzen Moment ohne matching CSS-Regel (Var-Snap auf 0).
      const html = document.documentElement;

      if (isMobile()) {
        // Mobile: keine Persistenz, beide Sidebars closed beim Laden
        setLeftState(false);
        setRightState(false);
        // Layout nur zurueck wenn KEIN data-fixed (sonst killt das fixed Templates)
        if (!html.hasAttribute('data-fixed')) {
          html.removeAttribute('data-layout');
        }
      } else {
        const layout   = currentLayout();
        const defaults = getLayoutDefaults(layout);

        // topnav + classic: keine Sidebars zum Reservieren → fixed defaults,
        // kein localStorage-Lookup. Sonst zieht ein 'open'-State aus einer
        // anderen Layout-Session ungewollt das Sidebar-Padding rein und
        // die Bottom-Lane springt nach JS-Ready um Sidebar-Width zur Seite.
        if (layout === 'topnav' || layout === 'classic') {
          setLeftState(defaults.left);
          setRightState(defaults.right);
        } else {
          // Sidebar-Layouts: localStorage hat Vorrang, sonst layout-default
          const leftSaved  = store.getItem('rct-sidebar-state');
          const rightSaved = store.getItem('rct-sidebar-right-state');
          const leftOpen  = leftSaved  ? leftSaved  === 'open' : defaults.left;
          const rightOpen = rightSaved ? rightSaved === 'open' : defaults.right;
          setLeftState(leftOpen);
          setRightState(rightOpen);
        }
      }

      // FOUC-Guards weg, rct-js-ready setzen — Body-Klassen sind jetzt aktiv
      html.classList.remove('rct-left-initial-closed');
      html.classList.remove('rct-right-initial-open');
      html.classList.add('rct-js-ready');
    }

    // Toggle-Button (Hamburger im Header)
    if (toggleBtnLeft) {
      toggleBtnLeft.addEventListener('click', function (e) {
        e.preventDefault();
        const willOpen = !body.classList.contains('rct-left-open');
        setLeftState(willOpen);
        // Persistenz: nur Desktop in nicht-topnav
        if (!isMobile() && currentLayout() !== 'topnav') {
          store.setItem('rct-sidebar-state', willOpen ? 'open' : 'closed');
        }
        document.dispatchEvent(new Event('rct:layout-change'));
      });
    }

    // Schliessen-Button (Doppelpfeil innerhalb der Sidebar)
    if (closeBtnLeft) {
      closeBtnLeft.addEventListener('click', function () {
        setLeftState(false);
        if (!isMobile() && currentLayout() !== 'topnav') {
          store.setItem('rct-sidebar-state', 'closed');
        }
        document.dispatchEvent(new Event('rct:layout-change'));
      });
    }

    // pageshow feuert auch bei bfcache (Browser-Back) – wichtig!
    window.addEventListener('pageshow', syncSidebarState);
    syncSidebarState();


    /* ------------------------------------------------------------------
       2. RECHTE SIDEBAR (#right) — Toggle
       Auf Mobile per CSS ausgeblendet, Click-Handler greift dort nicht.
    ------------------------------------------------------------------ */

    const sidebarRight       = document.getElementById('right');
    const toggleBtnRight     = document.getElementById('rct-right-toggle');
    const toggleBtnMenuRight = document.getElementById('rct-menu-right-toggle');

    function toggleRight() {
      const willOpen = !body.classList.contains('rct-right-open');
      setRightState(willOpen);
      // Persistenz: nicht in topnav (temporaer)
      if (currentLayout() !== 'topnav') {
        store.setItem('rct-sidebar-right-state', willOpen ? 'open' : 'closed');
      }
      document.dispatchEvent(new Event('rct:layout-change'));
    }

    if (toggleBtnRight && sidebarRight) {
      toggleBtnRight.addEventListener('click', function (e) {
        e.preventDefault();
        toggleRight();
      });
    }

    if (toggleBtnMenuRight && sidebarRight) {
      toggleBtnMenuRight.addEventListener('click', function (e) {
        e.preventDefault();
        toggleRight();
      });
    }


    /* ------------------------------------------------------------------
       3. OVERLAY-KLICK (schliesst offene Sidebars auf Mobile)
    ------------------------------------------------------------------ */

    document.addEventListener('click', function (e) {
      if (!isMobile()) return;

      const leftOpen  = body.classList.contains('rct-left-open');
      const rightOpen = body.classList.contains('rct-right-open');
      if (!leftOpen && !rightOpen) return;

      const clickedInsideLeft  = sidebarLeft  && sidebarLeft.contains(e.target);
      const clickedInsideRight = sidebarRight && sidebarRight.contains(e.target);
      const clickedToggleLeft  = toggleBtnLeft  && toggleBtnLeft.contains(e.target);
      const clickedToggleRight = toggleBtnRight && toggleBtnRight.contains(e.target);

      if (!clickedInsideLeft && !clickedInsideRight &&
          !clickedToggleLeft && !clickedToggleRight) {
        if (leftOpen)  setLeftState(false);
        if (rightOpen) setRightState(false);
      }
    });

    

    /* ------------------------------------------------------------------
       4. NAVIGATION ACCORDION (Recursive Lvl 1-4)
    ------------------------------------------------------------------ */

    const initNavigation = () => {
      const submenus = document.querySelectorAll('#left .mod_navigation li.submenu, #right .mod_navigation li.submenu');

      // Single-Open-Akkordeon: oeffnet das angeklickte Submenu und schliesst
      // andere offene Siblings auf gleicher Ebene. Kein Hover-Trigger.
      // Erster Klick auf echten Link oeffnet (preventDefault), zweiter
      // Klick auf bereits geoeffneten Link navigiert dann normal.
      function toggleAccordion(li) {
        const wasOpen = li.classList.contains('is-open');
        const parentUl = li.parentElement;
        if (parentUl) {
          parentUl.querySelectorAll(':scope > li.submenu.is-open').forEach(function(sib) {
            if (sib !== li) sib.classList.remove('is-open');
          });
        }
        if (wasOpen) {
          li.classList.remove('is-open');
        } else {
          li.classList.add('is-open');
        }
      }

      submenus.forEach(li => {
        const trigger = li.querySelector(':scope > a, :scope > span');

        if (trigger) {
          trigger.addEventListener('click', function(e) {
            // Pure "Menu-Container"-Pages: tagName=SPAN, href="#",
            // javascript:void(0), oder explizite class avoid-click auf
            // dem li (Contao Page-Setting "CSS-Klasse").
            const isNoNav = this.tagName === 'SPAN'
                         || this.getAttribute('href') === '#'
                         || (this.getAttribute('href') || '').includes('javascript:void(0)')
                         || li.classList.contains('avoid-click');
            if (isNoNav) {
              e.preventDefault();
              toggleAccordion(li);
              return;
            }
            // Echter Link: erster Klick oeffnet (preventDefault), zweiter
            // Klick auf bereits offenen Link navigiert.
            if (!li.classList.contains('is-open')) {
              e.preventDefault();
              toggleAccordion(li);
            }
          });
        }
      });

      // Navbar-Dropdown: Desktop Hover (>1024px) — position:fixed mit JS-berechneten Koordinaten
      document.querySelectorAll('#navbar .mod_navigation ul.level_1 > li.submenu').forEach(li => {
        const dropdown = li.querySelector('ul.level_2');
        if (!dropdown) return;
        let t;
        const open = () => {
          clearTimeout(t);
          if (window.matchMedia('(max-width: 1024px)').matches) return;
          const rect = li.getBoundingClientRect();
          dropdown.style.top  = rect.bottom + 'px';
          dropdown.style.left = rect.left   + 'px';
          li.classList.add('is-hover');
        };
        const close = () => { t = setTimeout(() => li.classList.remove('is-hover'), 80); };
        li.addEventListener('mouseenter', open);
        li.addEventListener('mouseleave', close);
        dropdown.addEventListener('mouseenter', () => clearTimeout(t));
        dropdown.addEventListener('mouseleave', close);
      });

      // Navbar-Hamburger (≤1024px): Tap auf Parent öffnet Submenu
      const navbarSubmenus = document.querySelectorAll('#navbar .mod_navigation li.submenu');
      navbarSubmenus.forEach(li => {
        const trigger = li.querySelector(':scope > a, :scope > span');
        if (trigger) {
          trigger.addEventListener('click', function(e) {
            if (!window.matchMedia('(max-width: 1024px)').matches) return;
            const isNoNav = this.tagName === 'SPAN' || this.getAttribute('href') === '#' || (this.getAttribute('href') || '').includes('javascript:void(0)');
            if (isNoNav || !li.classList.contains('is-open')) {
              e.preventDefault();
              li.classList.toggle('is-open');
            }
          });
        }
      });

      // AUTO-OPEN: Wenn eine Seite aktiv ist, klappen wir den Baum dorthin auf
      const trails = document.querySelectorAll('.mod_navigation li.trail, .mod_navigation li.active');
      trails.forEach(t => t.classList.add('is-open'));
    };

    initNavigation();

/* ------------------------------------------------------------------
      GLOBAL OVERLAY LOGIK (Suche & Artikel-Popup)
    ------------------------------------------------------------------ */
    const overlay = document.getElementById('globalOverlay');
    const overlayContainer = overlay?.querySelector('.rct-overlay-content');

    // 1. Artikel-Popup Initialisierung
    const popupArticle = document.querySelector('.mod_article.rct-popup-content');

    if (popupArticle && overlayContainer) {
      const popupId = 'rct_popup_' + (popupArticle.id || 'general');
    
      if (!store.getItem(popupId)) {
        overlayContainer.innerHTML = '';
        const clonedArticle = popupArticle.cloneNode(true);
        clonedArticle.classList.remove('rct-popup-content');
        overlayContainer.appendChild(clonedArticle);
        
        setTimeout(() => {
            overlay.classList.add('is-active');
            // Original entfernen, um ID-Konflikte zu vermeiden
            popupArticle.remove(); 
        }, 2000);
      } else {
        popupArticle.remove();
      }
    }

    // 2. Suche-Trigger — querySelectorAll damit mehrere Instanzen
    // (z.B. navbar + mobile-header) alle die Suche öffnen
    const searchTriggers = document.querySelectorAll('.rct-nav-search, [id="rct-nav-search"]');
    if (searchTriggers.length && overlayContainer) {
        searchTriggers.forEach(trigger => {
            trigger.addEventListener('click', (e) => {
                e.preventDefault();
                // Texte nach Seitensprache; Ziel = Suchseite der aktuellen Sprache (data-search-url vom Server, sonst /suche)
                const de = (document.documentElement.lang || 'de').toLowerCase().startsWith('de');
                const searchUrl = (trigger.dataset && trigger.dataset.searchUrl) || '/suche';
                overlayContainer.innerHTML = `
                    <div class="rct-search-box">
                        <h2>${de ? 'Suche' : 'Search'}</h2>
                        <form action="${searchUrl}" method="get">
                            <input type="text" name="keywords" class="rct-input" placeholder="${de ? 'Suchbegriff...' : 'Search term...'}" autofocus>
                            <button type="submit" class="rct-btn">${de ? 'Suchen' : 'Search'}</button>
                        </form>
                    </div>
                `;
                overlay.classList.add('is-active');
            });
        });
    }

    // 3. Login-Trigger
    const loginTrigger = document.getElementById('rct-nav-login');

    function openLoginOverlay() {
        const loginSource = document.getElementById('rct-login');
        if (!loginSource || !overlayContainer) return;
        overlayContainer.innerHTML = '';
        const cloned = loginSource.cloneNode(true);
        cloned.removeAttribute('id');
        cloned.classList.add('rct-login-in-overlay');
        overlayContainer.appendChild(cloned);
        overlay.classList.add('is-active');
        // Submit-Flag setzen damit wir nach Seiten-Reload wissen ob Login fehlschlug
        const form = overlayContainer.querySelector('form');
        if (form) {
            form.addEventListener('submit', () => {
                sessionStorage.setItem('rct-login-attempted', '1');
            });
        }
    }

    if (loginTrigger) {
        loginTrigger.addEventListener('click', (e) => {
            e.preventDefault();
            openLoginOverlay();
        });
    }

    // Auto-Reopen nach fehlgeschlagenem Login (Seite wurde neu geladen)
    if (sessionStorage.getItem('rct-login-attempted') === '1') {
        sessionStorage.removeItem('rct-login-attempted');
        const loginSource = document.getElementById('rct-login');
        // Nur öffnen wenn Loginformular noch da ist (= Login fehlgeschlagen)
        if (loginSource && loginSource.querySelector('form')) {
            openLoginOverlay();
        }
    }

    // 4. Zentrale Klick-Steuerung für das Overlay (Schließen & Speichern)
    overlay?.addEventListener('click', (e) => {
      const isCloseBtn = e.target.classList.contains('rct-overlay-close-btn');
      const isBackground = e.target === overlay;
      const isConfirmBtn = e.target.id === 'confirmPopup';

      // FALL A: Verstanden-Button geklickt
      if (isConfirmBtn) {
          const dontShowCheckbox = document.getElementById('dontShowAgain');
          if (dontShowCheckbox && dontShowCheckbox.checked) {
              const activeArticle = overlay.querySelector('.mod_article');
              const pId = 'rct_popup_' + (activeArticle?.id || 'general');
              store.setItem(pId, 'true');
          }
          overlay.classList.remove('is-active');
          return; // Abbruch hier
      }

      // FALL B: Normales Schließen (X oder Background)
      if (isCloseBtn || isBackground) {
          overlay.classList.remove('is-active');
          // Inhalt nach dem Ausfaden leeren
          setTimeout(() => { overlayContainer.innerHTML = ''; }, 300);
      }
    });

    /* ------------------------------------------------------------------
       5. DOTS-ANIMATION
    ------------------------------------------------------------------ */

    // v1.7.45 (PageSpeed): Rechner ohne Grafikbeschleunigung (Software-WebGL: SwiftShader/llvmpipe – Lighthouse, alte Büro-PCs, VMs)
    // rechnen den Shader-Hintergrund auf dem Prozessor → Seite blockiert sekundenlang. Dort bleibt der ruhige CSS-Hintergrund.
    const rctSoftwareGL = (function () {
      try {
        const c = document.createElement('canvas').getContext('webgl');
        if (!c) return false;   // gar kein WebGL: wie bisher (MiniGl kommt damit klar)
        const dbg = c.getExtension('WEBGL_debug_renderer_info');
        const r = String(c.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : c.RENDERER) || '');
        const lose = c.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();   // Test-Kontext sofort freigeben
        return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r);
      } catch (e) { return false; }
    })();
    const rctCanvasEnabled = window.rctCanvasEnabled !== false && !rctSoftwareGL;
    const rctDotsEnabled   = window.rctDotsEnabled   !== false;
    const rctAuroraSpeed   = typeof window.rctAuroraSpeed === 'number' ? window.rctAuroraSpeed : 1.0;

    const dotsCanvas = document.getElementById('rct-dots-canvas');
    const main       = document.getElementById('main');
    const dotsState  = {
      dots: [], mouse: { x: -9999, y: -9999 },
      spacing: 40, width: 0, height: 0,
      dotColor: 'rgba(255, 255, 255, 0.45)'
    };

    if (rctDotsEnabled && dotsCanvas && main) {
      const dctx = dotsCanvas.getContext('2d');

      function resizeDots() {
        dotsState.width  = dotsCanvas.width  = window.innerWidth;
        dotsState.height = dotsCanvas.height = window.innerHeight;
        dotsState.dots   = [];
        for (let x = dotsState.spacing / 2; x < dotsState.width; x += dotsState.spacing) {
          for (let y = dotsState.spacing / 2; y < dotsState.height; y += dotsState.spacing) {
            dotsState.dots.push({ x, y, bx: x, by: y, vx: 0, vy: 0 });
          }
        }
      }

      // v1.7.45 (PageSpeed/Akku): nur rechnen, solange sich Punkte bewegen – vorher wurden ~800 Punkte in JEDEM Bild neu
      // gezeichnet, auch wenn alles stillstand. Mausbewegung, Größenänderung oder Farbwechsel wecken die Animation wieder.
      let dotsLaeuft = false;
      function weckeDots() { if (!dotsLaeuft) { dotsLaeuft = true; requestAnimationFrame(animateDots); } }

      function animateDots() {
        dctx.clearRect(0, 0, dotsState.width, dotsState.height);
        dctx.fillStyle = dotsState.dotColor;
        dctx.beginPath();
        const maxDistSq = 130 * 130;
        let bewegt = false;
        for (let i = 0; i < dotsState.dots.length; i++) {
          const d  = dotsState.dots[i];
          const dx = dotsState.mouse.x - d.x;
          const dy = dotsState.mouse.y - d.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxDistSq) {
            const dist  = Math.sqrt(distSq);
            const force = (130 - dist) / 130;
            d.vx -= dx * force * 0.4;
            d.vy -= dy * force * 0.4;
          }
          d.vx += (d.bx - d.x) * 0.12;
          d.vy += (d.by - d.y) * 0.12;
          d.vx *= 0.8; d.vy *= 0.8;
          d.x  += d.vx; d.y  += d.vy;
          if (!bewegt && (Math.abs(d.vx) > 0.01 || Math.abs(d.vy) > 0.01)) bewegt = true;
          dctx.moveTo(d.x + 1.1, d.y);
          dctx.arc(d.x, d.y, 1.1, 0, Math.PI * 2);
        }
        dctx.fill();
        if (bewegt) requestAnimationFrame(animateDots); else dotsLaeuft = false;   // Ruhe: letztes Bild bleibt stehen
      }

      window.addEventListener('mousemove', function (e) {
        dotsState.mouse.x = e.clientX;
        dotsState.mouse.y = e.clientY;
        weckeDots();
      });
      window.addEventListener('resize', function () { resizeDots(); weckeDots(); });
      resizeDots();
      weckeDots();

      window.updateDotColor = function () {
        dotsState.dotColor =
          getComputedStyle(document.documentElement)
            .getPropertyValue('--rct-bg-dots').trim() ||
          'rgba(255,255,255,0.45)';
        weckeDots();   // neue Farbe sofort zeichnen
      };
      window.updateDotColor();
    }


    /* ------------------------------------------------------------------
       6. THEME SWITCHER
    ------------------------------------------------------------------ */

    const switcher   = document.getElementById('themeSwitcher');
    const gradCanvas = document.querySelector('#gradient-canvas');

    window.applyTheme = function (theme, withFade) {
      if (!gradCanvas || !rctCanvasEnabled) return;
      if (window._rctThemeHookStop) { try { window._rctThemeHookStop(); } catch (e) {} window._rctThemeHookStop = null; }   // Theme-JS (RCT_THEME_HOOKS) des alten Themes abmelden

      // Pre-cleanup: wechsel zu No-GL-Theme (baker-street/sparta)
      // GL beenden + Buffer leeren BEVOR data-theme gesetzt wird,
      // damit display:none den Canvas-Reset nicht blockiert
      const _toNoGL = theme === 'sparta' || theme === 'sparta2' || theme === 'baker-street';
      if (_toNoGL) {
        gradCanvas.classList.remove('is-visible');
        if (window.gradient) {
          window.gradient.pause();
          gradCanvas.width = gradCanvas.width;  // löscht GL-Front-Buffer
          window.gradient = null;
        }
      }

      // 1. Attribute setzen
      if (theme === 'default' || !theme) {
        document.documentElement.removeAttribute('data-theme');
        document.body.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', theme);
        document.body.setAttribute('data-theme', theme);
      }

      // 2. Dots Update (falls vorhanden)
      if (window.updateDotColor) window.updateDotColor();

      // 3. UI-Anzeige aktualisieren (Name & Punkt im Header)
      const nameDisplay = document.querySelector('.current-theme-name');
      const dotDisplay  = document.querySelector('.current-theme-dot');

      if (nameDisplay) {
        // Label aus dem gerenderten Switcher-DOM lesen (Single Source of
        // Truth = RctConfigController::ALL_THEMES, vom Twig ausgespielt).
        // Faellt auf 'Standard' zurueck wenn der Switcher nicht im DOM ist.
        const optBtn = document.querySelector('.theme-opt-btn[data-set-theme="' + (theme || 'default') + '"]');
        const lbl = optBtn ? optBtn.querySelector('.opt-label') : null;
        nameDisplay.textContent = lbl ? lbl.textContent : 'Standard';
      }

      if (dotDisplay) {
        dotDisplay.className = 'current-theme-dot ' + (theme || 'default');
      }

      // 3b. Neural-Logo-Farben zurücksetzen (Inline-Styles leeren → CSS-Vars übernehmen)
      (function resetNeuralColors() {
        var ids = ['hellblauRechtsOben','hellblauRechtsUnten','dunkeblauUnten',
                   'dunkelblauRechtsOben','grauLinksUnten','grauRechtsOben_1_'];
        document.querySelectorAll('.rct-sidebar-logo').forEach(function(logo) {
          ids.forEach(function(id) {
            var p = logo.querySelector('#' + id);
            if (p) { p.style.fill = ''; p.style.transition = ''; }
          });
        });
      })();

      // 4. Kern-Logik für den Canvas-Update
      const executeCanvasUpdate = () => {
        // Kein GL-Canvas für diese Themes
        if (theme === 'sparta' || theme === 'sparta2' || theme === 'baker-street') return;

        if (typeof Gradient !== 'undefined' && isWebGLSupported()) {

          // Farb-Konverter: Hex/RGB → [r, g, b] normalisiert 0..1
          function parseColor(c) {
            if (Array.isArray(c)) return c;
            const d = document.createElement('div');
            d.style.color = c;
            document.body.appendChild(d);
            const rgb = getComputedStyle(d).color;
            document.body.removeChild(d);
            const m = rgb.match(/\d+/g);
            return m ? [+m[0]/255, +m[1]/255, +m[2]/255] : [1,1,1];
          }

          // Speed-Normalisierung: 1.0 = normale Geschwindigkeit
          // Interne Faktoren pro Shader-Typ damit 1.0 überall gleich "fühlt"
          const SPEED_SCALE = {
            vertex:   0.001,   // vertexShader_timeSpeed
            fragment: 0.02,    // fragmentShader_lineSpeed — 1.0 = sehr langsam
          };

          // Config aus rct-canvas-config.js lesen
          const cfgSource = (typeof RCT_CANVAS_CONFIG !== 'undefined')
            ? RCT_CANVAS_CONFIG
            : {};
          const p = cfgSource[theme] || cfgSource['default'] || {};

          // Alten Shader sauber beenden + akkumulierten MouseMove-Handler entfernen
          if (window.gradient) {
            if (window.gradient.pause) window.gradient.pause();
            window.removeEventListener('mousemove', window.gradient.handleMouseMove);
          }

          window.gradient           = new Gradient();
          // Vertex Shader
          window.gradient.amp       = p.vertexShader_amp       ?? 320;
          window.gradient.seed      = p.vertexShader_seed      ?? 5;
          window.gradient.freqX     = p.vertexShader_freqX     ?? 14e-5;
          window.gradient.freqY     = p.vertexShader_freqY     ?? 29e-5;
          window.gradient.freqDelta = p.vertexShader_freqDelta ?? 1e-5;
          window.gradient.timeSpeed = (p.vertexShader_timeSpeed ?? 1.0) * SPEED_SCALE.vertex * 1000 * rctAuroraSpeed;
          window.gradient.bgColor   = parseColor(p.vertexShader_bgColor || '#0F0F14');
          // Fragment Shader
          window.gradient.lineMode  = p.shaderMode             ?? 0;
          window.gradient.lineCount = p.fragmentShader_lineCount ?? 20;
          window.gradient.lineWidth = p.fragmentShader_lineWidth ?? 0.1;
          window.gradient.lineSpeed = (p.fragmentShader_lineSpeed ?? 0) * SPEED_SCALE.fragment;
          window.gradient.lineColor = parseColor(p.fragmentShader_lineColor || '#CCBB66');
          window.gradient.waveStrength = p.fragmentShader_waveStrength ?? 1.0;
          window.gradient.slimeMode   = p.fragmentShader_slimeMode   ?? 0.0;
          window.gradient.frameSkip      = p.frameSkip ?? 2;
          window.gradient.params         = p.params || [];   // Regler-Plätze u_p0..u_p11 für neue Modi
          window.gradient.cparams        = (p.cparams || []).map(parseColor);   // Farb-Plätze u_c0..u_c5
          const rctMobil = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || window.innerWidth < 768;
          window.gradient.renderH        = (rctMobil ? (p.renderHeightMobile || p.renderHeight) : p.renderHeight) || undefined;   // interne Canvas-Höhe (Standard 600)
          window.gradient.themeConfig    = p;
          window.gradient.mouseParallax  = p.mouseParallax ?? false;
          // Kombination
          window.gradient.fragmentWithVertex = p.fragmentWithVertex ?? true;
          window.gradient.mouse     = [0.5, 0.5];

          window.gradient.initGradient('#gradient-canvas');
          const rctHook = (window.RCT_THEME_HOOKS || {})[theme];   // Theme-JS (z. B. Floß im Datenmeer): startet, sobald der Shader läuft
          if (rctHook && rctHook.start) { const g = window.gradient; const go = () => { if (window.gradient !== g) return; if (!(g.mesh && g.conf && g.conf.playing)) return requestAnimationFrame(go); window._rctThemeHookStop = rctHook.start(g) || null; }; go(); }

          // Mouse tracking
          if (!window._rctMouseHandler) {
            window._rctMouseHandler = function(e) {
              if (!window.gradient || !window.gradient.mesh) return;
              const mx = e.clientX / window.innerWidth;
              const my = 1.0 - (e.clientY / window.innerHeight);
              window.gradient.mouse = [mx, my];
              // mouseParallax: false → Mitte halten → kein Parallax-Offset im Shader
              const isP8 = window.gradient.lineMode === 8;
              const val  = (!isP8 || window.gradient.mouseParallax) ? [mx, my] : [0.5, 0.5];
              window.gradient.mesh.material.uniforms.u_mouse.value = val;
            };
            window.addEventListener('mousemove', window._rctMouseHandler);
          }

          // density + activeColors nach init
          if (window.gradient.mesh) {
            window.gradient.conf.density = p.vertexShader_density || [0.06, 0.16];
            window.gradient.mesh.material.uniforms.u_active_colors.value =
              p.vertexShader_activeColors || [1,1,1,1];
          }

          setTimeout(() => gradCanvas.classList.add('is-visible'), 150);

          // Hintergrundbild auf Canvas setzen wenn konfiguriert
          if (p.bgImage) {
            gradCanvas.style.backgroundImage = `url('${p.bgImage}')`;
            gradCanvas.style.backgroundSize  = 'cover';
            gradCanvas.style.backgroundPosition = 'center';
          } else {
            gradCanvas.style.backgroundImage = '';
          }
        } else {
          // Fallback kein WebGL: statische Hintergrundfarbe
          gradCanvas.style.backgroundColor = p.vertexShader_bgColor || '#0F0F14';
          gradCanvas.style.backgroundImage = '';
          setTimeout(() => gradCanvas.classList.add('is-visible'), 150);
        }
      };

      // 5. Fade-Handling
      if (withFade && window.gradient) {
        // GL läuft — normal fade out, dann neue Animation
        const isFastOut = window.gradient.lineMode === 6;
        window.gradient.pause();
        gradCanvas.style.transition = isFastOut ? 'opacity 0.25s ease' : '';
        gradCanvas.classList.remove('is-visible');
        setTimeout(() => {
          gradCanvas.style.transition = '';
          executeCanvasUpdate();
        }, isFastOut ? 350 : 1600);
      } else {
        // Kein GL lief (baker-street/sparta) — Buffer wurde bereits in pre-cleanup geleert
        executeCanvasUpdate();
      }
    };


    /* ------------------------------------------------------------------
       7. FULLSCREEN TOGGLE
    ------------------------------------------------------------------ */

    const fsBtn = document.getElementById('rct-fullscreen-toggle');
    if (fsBtn) {
      fsBtn.addEventListener('click', function () {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(err => {
            console.error('Fullscreen-Fehler:', err.message);
          });
        } else {
          if (document.exitFullscreen) document.exitFullscreen();
        }
      });
      document.addEventListener('fullscreenchange', () => {
        fsBtn.classList.toggle('is-active', !!document.fullscreenElement);
      });
    }

    // Datenmeer-Scroll (Fallback für Browser ohne CSS-Scroll-Animation, z. B. Firefox): Canvas + Mond scrollen die Himmelshöhe (28vh) mit
    if (!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'))) {
      const dmRoot = document.documentElement;
      let dmTick = false, dmLast = -1;
      const dmUpdate = () => {
        dmTick = false;
        const s = dmRoot.getAttribute('data-theme') === 'datenmeer' ? Math.round(Math.min(Math.max(window.scrollY, 0), window.innerHeight * 0.28)) : 0;
        if (s !== dmLast) { dmRoot.style.setProperty('--rct-dm-shift', s + 'px'); dmLast = s; }
      };
      window.addEventListener('scroll', () => { if (!dmTick) { dmTick = true; requestAnimationFrame(dmUpdate); } }, { passive: true });
      window.addEventListener('resize', dmUpdate, { passive: true });
      dmUpdate();
    }


    /* ------------------------------------------------------------------
       8. THEME INITIALISIERUNG & SWITCHER-EVENTS
    ------------------------------------------------------------------ */

    const isFixed      = document.documentElement.hasAttribute('data-fixed');
    const allowedThemes = (window.rctAllowedThemes && window.rctAllowedThemes.length) ? window.rctAllowedThemes : null;
    const savedTheme   = store.getItem('user-theme');

    if (allowedThemes && allowedThemes.length === 1) {
      applyTheme(allowedThemes[0], false);
      if (switcher) switcher.style.display = 'none';
    } else {
      // Theme pro Seite (v1.7.6): ohne Umschalter gilt das Seiten-Theme fest, mit Umschalter ist es nur der Startwert
      const pageTheme = window.rctPageTheme || null;
      let validTheme = (allowedThemes && savedTheme && !allowedThemes.includes(savedTheme))
        ? (pageTheme || allowedThemes[0])
        : (savedTheme || pageTheme || 'default');
      if (pageTheme && !switcher) validTheme = pageTheme;
      applyTheme(validTheme, false);

      if (switcher) {
        if (allowedThemes) {
          switcher.querySelectorAll('.theme-opt-btn').forEach(btn => {
            if (!allowedThemes.includes(btn.getAttribute('data-set-theme') || '')) {
              btn.closest('li').remove();
            }
          });
        }

        const themeTrigger = switcher.querySelector('.theme-trigger');
        const themeOptions = switcher.querySelectorAll('.theme-opt-btn');
        const saveCheck    = document.getElementById('save-theme-pref');

        if (saveCheck) {
          const isPersistent = store.getItem('theme-persistence');
          saveCheck.checked = (isPersistent === 'true' || isPersistent === null);
        }

        if (themeTrigger) {
          themeTrigger.addEventListener('click', (e) => {
            e.stopPropagation();
            switcher.classList.toggle('is-open');
            if (layoutSwitcher) layoutSwitcher.classList.remove('is-open');
          });
        }

        themeOptions.forEach(btn => {
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            const newTheme     = this.getAttribute('data-set-theme') || 'default';
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'default';

            if (newTheme === currentTheme) {
              switcher.classList.remove('is-open');
              return;
            }

            applyTheme(newTheme, true);

            if (saveCheck && saveCheck.checked) {
              store.setItem('user-theme', newTheme);
              store.setItem('theme-persistence', 'true');
            } else {
              store.removeItem('user-theme');
              store.setItem('theme-persistence', 'false');
            }
            switcher.classList.remove('is-open');
          });
        });
      }
    }


    /* ------------------------------------------------------------------
       9. NAVBAR – Scroll-Shadow + Mobile Toggle
    ------------------------------------------------------------------ */

    const navbar            = document.getElementById('navbar');
    const navbarMobileToggle = document.getElementById('rct-navbar-mobile-toggle');
    const navbarMenu        = document.querySelector('.rct-navbar-menu');

    const pageHeader = document.getElementById('header');
    if (navbar || pageHeader) {
      // Hysterese gegen Flackern an der Schwelle: rein bei >80, raus bei <30
      let isScrolled = false;
      let raf = 0;
      const updateScrolled = () => {
        raf = 0;
        const y = window.scrollY;
        const next = isScrolled ? y > 30 : y > 80;
        if (next === isScrolled) return;
        isScrolled = next;
        if (navbar)     navbar.classList.toggle('is-scrolled', isScrolled);
        if (pageHeader) pageHeader.classList.toggle('is-scrolled', isScrolled);
      };
      window.addEventListener('scroll', () => {
        if (!raf) raf = requestAnimationFrame(updateScrolled);
      }, { passive: true });
    }

    if (navbarMobileToggle && navbarMenu) {
      navbarMobileToggle.addEventListener('click', function () {
        navbarMenu.classList.toggle('is-open');
      });
    }


    /* ------------------------------------------------------------------
       10. LAYOUT SWITCHER
    ------------------------------------------------------------------ */

    const layoutSwitcher = document.getElementById('layoutSwitcher');
    const layoutLabels   = {
      sidebar:         'Sidebar L',
      'sidebar-right': 'Sidebar R',
      topnav:          'Top Nav',
      full:            'Fullscreen'
    };

window.applyLayout = function (layout) {
  // data-layout setzen
  if (layout && layout !== 'sidebar') {
    document.documentElement.setAttribute('data-layout', layout);
  } else {
    document.documentElement.removeAttribute('data-layout');
  }

  // Sidebar-State explizit aus Layout-Defaults setzen.
  // setLeftState/setRightState garantieren genau eine Klasse pro Sidebar.
  const defaults = getLayoutDefaults(layout || 'sidebar');
  setLeftState(defaults.left);
  setRightState(defaults.right);

  // Persistenz: Sidebar-Defaults in localStorage spiegeln, damit ein Reload
  // im selben Layout den gleichen State wiederherstellt.
  // topnav: keine Persistenz (Sidebars sind temporaer-toggelbar).
  // classic: per-Seite Template, kein User-Preference.
  if (layout !== 'topnav' && layout !== 'classic') {
    store.setItem('rct-sidebar-state',       defaults.left  ? 'open' : 'closed');
    store.setItem('rct-sidebar-right-state', defaults.right ? 'open' : 'closed');
  }

  if (layout !== 'classic') {
    store.setItem('rct-layout', layout || 'sidebar');
  }
  const nameEl = document.querySelector('.current-layout-name');
  if (nameEl) nameEl.textContent = layoutLabels[layout] || 'Sidebar';

  // Aktiven Button markieren + erstes rect Accent-Farbe
  document.querySelectorAll('.layout-opt-btn').forEach(btn => {
    const isActive = (btn.getAttribute('data-set-layout') || 'sidebar') === (layout || 'sidebar');
    btn.classList.toggle('is-active', isActive);
    const rect = btn.querySelector('svg rect:first-child');
    if (rect) rect.style.fill = isActive ? 'var(--rct-accent)' : '';
  });

  // Trigger-SVG: identisch zum aktiven layout-opt-btn SVG setzen
  const activeBtn = document.querySelector('.layout-opt-btn.is-active');
  const trigger   = document.querySelector('.layout-trigger');
  if (activeBtn && trigger) {
    const activeSvg = activeBtn.querySelector('svg');
    const triggerSvg = trigger.querySelector('svg');
    if (activeSvg && triggerSvg) {
      triggerSvg.innerHTML = activeSvg.innerHTML;
      // Größe des Triggers beibehalten (16x16 statt 14x14 der Options)
      triggerSvg.setAttribute('width', '16');
      triggerSvg.setAttribute('height', '16');
    }
  }

  document.dispatchEvent(new Event('rct:layout-change'));
};

    // Beim Laden wiederherstellen – bei fixed-Layout-Seiten den fest gesetzten Wert nehmen
    const savedLayout = isFixed
      ? (document.documentElement.getAttribute('data-layout') || 'sidebar')
      : store.getItem('rct-layout');
    if (savedLayout) window.applyLayout(savedLayout);

    if (layoutSwitcher) {
      const layoutTrigger = layoutSwitcher.querySelector('.layout-trigger');
      const layoutOptions = layoutSwitcher.querySelectorAll('.layout-opt-btn');

      if (layoutTrigger) {
        layoutTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          layoutSwitcher.classList.toggle('is-open');
          // Theme-Switcher schließen
          if (switcher) switcher.classList.remove('is-open');
        });
      }

      layoutOptions.forEach(btn => {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const newLayout = this.getAttribute('data-set-layout') || 'sidebar';
          window.applyLayout(newLayout);
          layoutSwitcher.classList.remove('is-open');
        });
      });
    }


    /* ------------------------------------------------------------------
       11. GEMEINSAMER DROPDOWN-LISTENER
       Schließt alle offenen Dropdowns beim Klick außerhalb
    ------------------------------------------------------------------ */

    document.addEventListener('click', (e) => {
      if (switcher && !switcher.contains(e.target)) {
        switcher.classList.remove('is-open');
      }
      if (layoutSwitcher && !layoutSwitcher.contains(e.target)) {
        layoutSwitcher.classList.remove('is-open');
      }
    });


    /* ------------------------------------------------------------------
       9. BOTTOM CONTROLS — Scroll-to-Top + Privacy
       Buttons sind jetzt statisch im Bottom-Modul (siehe RCT Bottom Controls)
    ------------------------------------------------------------------ */
    const scrollTopBtn = document.getElementById('rct-scroll-top');
    const privacyBtn   = document.getElementById('rct-privacy-btn');

    if (privacyBtn) {
      // Klaro nicht da (kein YouTube/Map-CE auf Seite UND rct_klaro_global=0)
      // → Button verstecken statt klick-toter Zombie
      if (typeof window.klaro === 'undefined') {
        privacyBtn.hidden = true;
      } else {
        privacyBtn.addEventListener('click', function () {
          window.klaro.show();
        });
      }
    }

    if (scrollTopBtn) {
      scrollTopBtn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      const updateScrollTop = function () {
        scrollTopBtn.classList.toggle('is-at-top', window.scrollY < 40);
      };
      updateScrollTop();
      window.addEventListener('scroll', updateScrollTop, { passive: true });
    }

    /* ------------------------------------------------------------------
       10. VIDEO-PARALLAX
       Bilder nutzen background-attachment: fixed (CSS-only). Videos
       brauchen JS-Translate. Range +/-15% der Container-Höhe damit das
       Video (130% hoch) nie aus dem Container rutscht.
    ------------------------------------------------------------------ */
    const parallaxItems = [];
    document.querySelectorAll('.rct-parallax--video').forEach(function (el) {
      const video = el.querySelector('.rct-parallax-video');
      if (video) parallaxItems.push({ el: el, video: video });
    });

    if (parallaxItems.length) {
      let parallaxTicking = false;
      const updateParallax = function () {
        const vh = window.innerHeight;
        parallaxItems.forEach(function (item) {
          const rect = item.el.getBoundingClientRect();
          if (rect.bottom < 0 || rect.top > vh) return;
          const containerCenter = rect.top + rect.height / 2;
          const progress = (containerCenter - vh / 2) / ((vh + rect.height) / 2);
          const clamped = Math.max(-1, Math.min(1, progress));
          const offset = -clamped * (rect.height * 0.4);
          item.video.style.transform = 'translate3d(0,' + offset.toFixed(1) + 'px,0)';
        });
        parallaxTicking = false;
      };
      const onParallaxScroll = function () {
        if (!parallaxTicking) {
          requestAnimationFrame(updateParallax);
          parallaxTicking = true;
        }
      };
      window.addEventListener('scroll', onParallaxScroll, { passive: true });
      window.addEventListener('resize', onParallaxScroll, { passive: true });
      updateParallax();
    }

  }); // Ende DOMContentLoaded


  /* ------------------------------------------------------------------
     8. RIPPLE-ANIMATION STYLE INJEKTION
  ------------------------------------------------------------------ */
  if (!document.getElementById('rct-ripple-style')) {
    const style = document.createElement('style');
    style.id = 'rct-ripple-style';
    style.textContent =
      '@keyframes rct-ripple{0%{transform:scale(0);opacity:0.6}100%{transform:scale(1.8);opacity:0}}' +
      '.rct-ripple{position:absolute;border-radius:50%;background:rgba(255,255,255,0.18);' +
      'animation:rct-ripple 0.5s ease-out;pointer-events:none;transform:scale(0);}';
    document.head.appendChild(style);
  }

  function createRipple(event) {
    const button = event.currentTarget;
    const ripple = document.createElement('span');
    const rect = button.getBoundingClientRect();
    const size = Math.min(Math.max(rect.width, rect.height), 48); // max 48px
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top  = `${event.clientY - rect.top  - size / 2}px`;
    ripple.classList.add('rct-ripple');
    button.appendChild(ripple);
    setTimeout(() => ripple.remove(), 500);
  }

  // Ripple nur auf Header-Buttons
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll(
      '#rct-nav-toggle, #rct-fullscreen-toggle, .rct-nav-search, #rct-right-toggle, ' +
      '#rct-scroll-top, .theme-trigger, .layout-trigger'
    ).forEach(el => el.addEventListener('click', createRipple));
  });

  // ── Chart Bars: Intersection Observer + Counter Animation ────────────────
  (function initChartBars() {
    if (!window.IntersectionObserver) return;

    function animateCounter(el, target, duration) {
      var start     = null;
      var startVal  = 0;
      function step(ts) {
        if (!start) start = ts;
        var progress = Math.min((ts - start) / duration, 1);
        // ease-out cubic
        var eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(startVal + (target - startVal) * eased);
        if (progress < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    var observer = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (!entry.isIntersecting) return;
        var chart = entry.target;
        chart.classList.add('is-animated');

        // Counter für alle sichtbaren Value-Spans (Balken)
        chart.querySelectorAll('.rct-chart-bar-value').forEach(function(span) {
          var target  = parseInt(span.getAttribute('data-target'), 10) || 0;
          var barEl   = span.closest('.rct-chart-bar');
          var delay   = parseFloat(getComputedStyle(barEl).getPropertyValue('--bar-delay')) || 0;
          setTimeout(function() {
            animateCounter(span, target, 850);
          }, delay * 1000);
        });

        // Counter für Pie-Legende
        chart.querySelectorAll('.rct-pie-legend-value').forEach(function(span, i) {
          var target = parseInt(span.getAttribute('data-target'), 10) || 0;
          setTimeout(function() {
            animateCounter(span, target, 900);
          }, 300 + i * 100);
        });

        // Donut-Fills: dasharray aus data-full-dasharray Attribut setzen (triggert CSS-transition)
        chart.querySelectorAll('.rct-donut-fill').forEach(function(circle) {
          var full = circle.getAttribute('data-full-dasharray');
          if (full) {
            requestAnimationFrame(function() {
              circle.setAttribute('stroke-dasharray', full);
            });
          }
        });

        // Counter für Donut-Mitte
        chart.querySelectorAll('.rct-donut-value').forEach(function(span, i) {
          var target = parseInt(span.getAttribute('data-target'), 10) || 0;
          setTimeout(function() {
            animateCounter(span, target, 1100);
          }, 150 + i * 80);
        });

        observer.unobserve(chart);
      });
    }, { threshold: 0.2 });

    function observeCharts() {
      document.querySelectorAll('.rct-chart-bars:not(.is-animated)').forEach(function(el) {
        observer.observe(el);
      });
    }

    // Sofort auslösen wenn DOM schon bereit, sonst auf DOMContentLoaded warten
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', observeCharts);
    } else {
      observeCharts();
    }
    document.addEventListener('rct:page-ready', observeCharts);
  })();

  // ── Klaro-Öffner: jeder Link <a href="#klaro"> öffnet den Consent-Manager ──
  (function initKlaroTrigger() {
    function handler(e) {
      if (!window.klaro) return;
      e.preventDefault();
      window.klaro.show();
    }
    function attach() {
      document.querySelectorAll('a[href="#klaro"], [data-klaro-show], .js-klaro-show').forEach(function(el) {
        if (el.dataset.rctKlaroBound) return;
        el.dataset.rctKlaroBound = '1';
        el.addEventListener('click', handler);
      });
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', attach);
    } else {
      attach();
    }
    document.addEventListener('rct:page-ready', attach);
  })();

  // ── Icon-Referenz: Klick kopiert tabler:<slug> in die Zwischenablage ──
  (function initIconReference() {
    function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
      }
      // Fallback für HTTP / alte Browser
      return new Promise(function(resolve, reject) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy') ? resolve() : reject();
        } catch (e) { reject(e); }
        document.body.removeChild(ta);
      });
    }

    function attach() {
      var cells = document.querySelectorAll('.rct-icon-reference-cell');
      if (!cells.length) return;
      cells.forEach(function(cell) {
        if (cell.dataset.rctIrBound) return;
        cell.dataset.rctIrBound = '1';
        cell.addEventListener('click', function(e) {
          e.preventDefault();
          var value = cell.getAttribute('data-copy') || '';
          if (!value) return;
          copyText(value).then(function() {
            cell.classList.add('is-copied');
            setTimeout(function() { cell.classList.remove('is-copied'); }, 1200);
          });
        });
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', attach);
    } else {
      attach();
    }
    document.addEventListener('rct:page-ready', attach);
  })();

  // ── Timeline: Intersection Observer — Items einzeln einblenden ──────────
  (function initTimeline() {
    if (!window.IntersectionObserver) return;

    var observer = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-animated');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.15 });

    function observeTimeline() {
      document.querySelectorAll('.rct-timeline-item:not(.is-animated)').forEach(function(el) {
        observer.observe(el);
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', observeTimeline);
    } else {
      observeTimeline();
    }
    document.addEventListener('rct:page-ready', observeTimeline);
  })();

  // ── Stat Box: Intersection Observer + Counter Animation ──────────────────
  (function initStatBoxes() {
    if (!window.IntersectionObserver) return;

    function animateStatCounter(el, target, decimals, duration) {
      var start = null;
      function step(ts) {
        if (!start) start = ts;
        var progress = Math.min((ts - start) / duration, 1);
        var eased    = 1 - Math.pow(1 - progress, 3); // ease-out cubic
        var current  = target * eased;
        el.textContent = decimals > 0
          ? current.toFixed(decimals)
          : Math.round(current).toLocaleString('de-DE');
        if (progress < 1) requestAnimationFrame(step);
        else el.textContent = decimals > 0
          ? target.toFixed(decimals)
          : target.toLocaleString('de-DE');
      }
      requestAnimationFrame(step);
    }

    var observer = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (!entry.isIntersecting) return;
        var box      = entry.target;
        var target   = parseFloat(box.getAttribute('data-stat-value'))   || 0;
        var decimals = parseInt(box.getAttribute('data-stat-decimals'), 10) || 0;
        var delay    = parseFloat(getComputedStyle(box).getPropertyValue('--stat-delay')) || 0;

        box.classList.add('is-animated');

        var counter = box.querySelector('.rct-stat-counter');
        if (counter) {
          // Startfähiger Wert damit's nicht leer aussieht
          counter.textContent = decimals > 0 ? (0).toFixed(decimals) : '0';
          setTimeout(function() {
            animateStatCounter(counter, target, decimals, 1400);
          }, delay * 1000 + 150); // leichter Offset nach der Entrance-Anim
        }

        observer.unobserve(box);
      });
    }, { threshold: 0.25 });

    function observeStatBoxes() {
      document.querySelectorAll('.rct-stat-box:not(.is-animated)').forEach(function(el) {
        observer.observe(el);
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', observeStatBoxes);
    } else {
      observeStatBoxes();
    }
    document.addEventListener('rct:page-ready', observeStatBoxes);
  })();

  // ── Alert Dismiss ──────────────────────────────────────────────
  (function() {
    function initAlerts() {
      document.querySelectorAll('.rct-alert-dismiss').forEach(function(btn) {
        if (btn._rctBound) return;
        btn._rctBound = true;
        btn.addEventListener('click', function() {
          var alert = btn.closest('.rct-alert');
          if (!alert) return;
          alert.classList.add('is-dismissed');
          setTimeout(function() { alert.remove(); }, 350);
        });
      });
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAlerts);
    } else {
      initAlerts();
    }
    document.addEventListener('rct:page-ready', initAlerts);
  })();

  // ── Tabs ───────────────────────────────────────────────────────
  (function() {
    function initTabs() {
      document.querySelectorAll('.rct-tabs:not([data-rct-tabs])').forEach(function(widget) {
        widget.setAttribute('data-rct-tabs', '1');
        var btns   = widget.querySelectorAll('.rct-tabs-btn');
        var panels = widget.querySelectorAll('.rct-tabs-panel');

        btns.forEach(function(btn, i) {
          btn.addEventListener('click', function() {
            if (btn.classList.contains('is-active')) return;

            // deactivate all
            btns.forEach(function(b) {
              b.classList.remove('is-active');
              b.setAttribute('aria-selected', 'false');
            });
            panels.forEach(function(p) {
              p.classList.remove('is-active');
              p.setAttribute('hidden', '');
            });

            // activate clicked
            btn.classList.add('is-active');
            btn.setAttribute('aria-selected', 'true');
            var panel = panels[i];
            if (panel) {
              panel.classList.add('is-active');
              panel.removeAttribute('hidden');
            }
          });
        });
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initTabs);
    } else {
      initTabs();
    }
    document.addEventListener('rct:page-ready', initTabs);
  })();


  /* ── Sidebar Logo Neural-Network-Animation ──────────────────
     Bei jedem mouseenter: 6 Paths je 3x durch zufällige Theme-
     Farben schicken (gestaffelt), auf Endfarbe stehen bleiben.
     Kein Reset auf Originalfarben — Netz bleibt "wach".
  ──────────────────────────────────────────────────────────── */
  (function initNeuralLogo() {
    var pathIds = [
      'hellblauRechtsOben', 'hellblauRechtsUnten',
      'dunkeblauUnten',     'dunkelblauRechtsOben',
      'grauLinksUnten',     'grauRechtsOben_1_'
    ];
    var stagger = [0, 55, 30, 100, 70, 130]; /* ms Versatz pro Path */

    function getColors() {
      var cs = getComputedStyle(document.documentElement);
      return [
        cs.getPropertyValue('--rct-accent').trim()      || '#27c4f4',
        cs.getPropertyValue('--rct-primary').trim()     || '#2950c7',
        cs.getPropertyValue('--rct-logo-muted').trim()  || '#C8CDD0'
      ];
    }

    function rnd(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    function fireNeural(logo) {
      var theme = document.documentElement.getAttribute('data-theme') || 'default';
      var cfg = (typeof RCT_CANVAS_CONFIG !== 'undefined' && RCT_CANVAS_CONFIG[theme]) || {};
      if (cfg.neuralLogo === false) return;
      var colors = getColors();
      pathIds.forEach(function(id, i) {
        var path = logo.querySelector('#' + id);
        if (!path) return;
        setTimeout(function() {
          path.style.transition = 'fill 0.11s ease-in-out';
          path.style.fill = rnd(colors);
          setTimeout(function() {
            path.style.fill = rnd(colors);
            setTimeout(function() {
              path.style.fill = rnd(colors);
            }, 120);
          }, 120);
        }, stagger[i]);
      });
    }

    function bindNeural() {
      var sel = '#left .mod_navigation a, #right .mod_navigation a, '
              + '#left .bottom-legal-links a, #right .bottom-legal-links a';
      document.querySelectorAll(sel).forEach(function(link) {
        link.addEventListener('mouseenter', function() {
          var logo = this.closest('#left, #right').querySelector('.rct-sidebar-logo');
          if (logo) fireNeural(logo);
        });
      });
    }

    if (document.readyState !== 'loading') {
      bindNeural();
    } else {
      document.addEventListener('DOMContentLoaded', bindNeural);
    }
    document.addEventListener('rct:page-ready', bindNeural);
  })();


  /* ------------------------------------------------------------------
     SIDEBAR NAV-HÖHE RESERVIEREN (Single-Open-Akkordeon)
     Mit Single-Open ist immer nur EIN L1-Submenu auf einmal offen.
     Worst-Case-Hoehe: Basis (alle zu) + groesster L1-Zweig (mit allen
     seinen nested Subs aufgeklappt). Damit sitzt das Logo fest unter
     diesem Worst-Case und springt nie — aber ohne Multi-Open-Overshoot.
  ------------------------------------------------------------------ */
  (function initSidebarNavReserve() {

    function measureWorstCaseHeight(nav) {
      // Aktuellen Open-State sichern, alle schliessen fuer saubere Messung
      var savedOpen = Array.from(nav.querySelectorAll('li.submenu.is-open'));
      savedOpen.forEach(function(li) { li.classList.remove('is-open'); });

      var maxH = nav.scrollHeight; // Basis: alle zu

      // Pro L1-Submenu: oeffnen + alle nested submenus oeffnen, scrollHeight messen
      var l1Items = nav.querySelectorAll('ul.level_1 > li.submenu');
      l1Items.forEach(function(l1) {
        var allInBranch = [l1].concat(Array.from(l1.querySelectorAll('li.submenu')));
        allInBranch.forEach(function(li) { li.classList.add('is-open'); });
        var h = nav.scrollHeight;
        if (h > maxH) maxH = h;
        allInBranch.forEach(function(li) { li.classList.remove('is-open'); });
      });

      // Original-State wiederherstellen
      savedOpen.forEach(function(li) { li.classList.add('is-open'); });
      return maxH;
    }

    function reserveNavHeight() {
      ['#left', '#right'].forEach(function(sel) {
        var sidebar = document.querySelector(sel);
        if (!sidebar) return;
        var nav = sidebar.querySelector('.inside.sitenavigation');
        if (!nav) return;

        nav.style.height = '';
        var h = measureWorstCaseHeight(nav);
        if (h > 0) nav.style.height = h + 'px';
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', reserveNavHeight);
    } else {
      reserveNavHeight();
    }
    document.addEventListener('rct:page-ready', reserveNavHeight);
  })();

  // === RCT News Pager — Tastatur + Touch-Swipe (progressive enhancement) ===
  // FE-Modul mod_rct_news_pager rendert <nav class="rct-news-pager"> mit
  // data-pager-keyboard="1" und/oder data-pager-swipe="1" je nach DCA-Toggle.
  // Greift NUR wenn mind. ein Pager im DOM ist.
  (function rctNewsPager() {
    function getNav(direction) {
      var pager = document.querySelector('.rct-news-pager');
      if (!pager) return null;
      var sel = direction === 'next' ? '.rct-pager-next' : '.rct-pager-prev';
      var link = pager.querySelector(sel + ':not(.rct-pager-link--disabled)');
      return link && link.href ? link : null;
    }
    function navigate(direction) {
      var link = getNav(direction);
      if (link) window.location.href = link.href;
    }
    function init() {
      var first = document.querySelector('.rct-news-pager');
      if (!first) return;

      if (first.dataset.pagerKeyboard === '1') {
        document.addEventListener('keydown', function(e) {
          // nur wenn kein Input/Textarea/Contenteditable fokussiert ist
          var t = document.activeElement;
          if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
          if (e.key === 'ArrowLeft')  navigate('prev');
          if (e.key === 'ArrowRight') navigate('next');
        });
      }

      if (first.dataset.pagerSwipe === '1') {
        var startX = 0, startY = 0, threshold = 60;
        document.addEventListener('touchstart', function(e) {
          if (!e.touches[0]) return;
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
        }, { passive: true });
        document.addEventListener('touchend', function(e) {
          if (!e.changedTouches[0]) return;
          var dx = e.changedTouches[0].clientX - startX;
          var dy = e.changedTouches[0].clientY - startY;
          // nur horizontale Wischer (sonst Scroll-Konflikt)
          if (Math.abs(dx) < threshold || Math.abs(dy) > Math.abs(dx) * 0.6) return;
          navigate(dx < 0 ? 'next' : 'prev');
        }, { passive: true });
      }
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  })();


})();