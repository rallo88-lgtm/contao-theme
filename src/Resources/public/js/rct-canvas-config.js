/**
 * RCT Canvas Config
 * Alle Background-Animations-Presets pro Theme.
 *
 * Farben: Hex-Strings "#RRGGBB" oder "rgb(r,g,b)"
 * Speed:  1.0 = normale Geschwindigkeit (intern normalisiert)
 *
 * vertexShader_*     → Aurora/Blob Vertex-Shader Parameter
 * fragmentShader_*   → Fragment-Shader Effekt Parameter
 * shaderMode         → 0=Aurora Blobs  | 1=Isolinien    | 2=Linien+Aurora
 *                      3=Linien flat   | 4=Strahlen     | 5=Lemniskate+Maus
 *                      6=Honig-Tropfen | 7=Rosenblätter (Rhodonea+Fibonacci)
 *                      8=Claudy Sky    (FBM-Wolken, honoris causa)
 *                      10=Magnetfeld   (Dipol-Feldlinien + Lemniskaten-Pole)
 *                      11=Neon Grid    (Synthwave Perspektivgitter, Maus-reaktiv)
 *                      20=Datenmeer    (Raymarching-Meer, Lichtpunkte + Mond-Reflexe)
 * fragmentWithVertex → true=Aurora im Hintergrund | false=flacher BG
 */
const RCT_CANVAS_CONFIG = {

  default: {
    vertexShader_amp:          320,
    vertexShader_seed:         5,
    vertexShader_freqX:        14e-5,
    vertexShader_freqY:        29e-5,
    vertexShader_freqDelta:    1e-5,
    vertexShader_timeSpeed:    1.0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#0F0F14',
    fragmentWithVertex:        true,
    shaderMode:                0,
  },

  lime: {
    vertexShader_amp:          280,
    vertexShader_seed:         3,
    vertexShader_freqX:        12e-5,
    vertexShader_freqY:        24e-5,
    vertexShader_freqDelta:    1e-5,
    vertexShader_timeSpeed:    0.8,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#0F1408',
    fragmentWithVertex:        true,
    shaderMode:                0,
  },

  purple: {
    vertexShader_amp:          350,
    vertexShader_seed:         8,
    vertexShader_freqX:        16e-5,
    vertexShader_freqY:        32e-5,
    vertexShader_freqDelta:    2e-5,
    vertexShader_timeSpeed:    0.7,
    vertexShader_density:      [0.06, 0.18],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#0A0612',
    fragmentWithVertex:        true,
    shaderMode:                4,
    fragmentShader_lineCount:  16,
    fragmentShader_lineWidth:  0.125,
    fragmentShader_lineSpeed:  0.7,
    fragmentShader_lineColor:  '#A832F8',
  },

  'dark-cherry': {
    vertexShader_amp:          260,
    vertexShader_seed:         12,
    vertexShader_freqX:        10e-5,
    vertexShader_freqY:        20e-5,
    vertexShader_freqDelta:    0.5e-5,
    vertexShader_timeSpeed:    0.9,
    vertexShader_density:      [0.05, 0.14],
    vertexShader_activeColors: [1, 1, 1, 0],
    vertexShader_bgColor:      '#0F0305',
    fragmentWithVertex:        true,
    shaderMode:                2,
    fragmentShader_lineCount:  30,
    fragmentShader_lineWidth:  1.5,
    fragmentShader_lineSpeed:  0.6,
    fragmentShader_lineColor:  '#CC1A33',
  },

  'honey-moon': {
    bgImage:               '../img/honeycombs.jpg',
    vertexShader_amp:          0,
    vertexShader_seed:         7,
    vertexShader_freqX:        11e-5,
    vertexShader_freqY:        22e-5,
    vertexShader_freqDelta:    1e-5,
    vertexShader_timeSpeed:    0.0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#080401',
    fragmentWithVertex:        false,
    shaderMode:                6,
    fragmentShader_lineCount:  12,
    fragmentShader_lineWidth:  4.0,
    fragmentShader_lineSpeed:  0.025,
    fragmentShader_lineColor:  '#F2AE0D',
    fragmentShader_waveStrength: 0.2,
  },

  'candy-chaos': {
    vertexShader_amp:          420,
    vertexShader_seed:         2,
    vertexShader_freqX:        20e-5,
    vertexShader_freqY:        38e-5,
    vertexShader_freqDelta:    3e-5,
    vertexShader_timeSpeed:    3.0,
    vertexShader_density:      [0.08, 0.20],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#0F0F14',
    fragmentWithVertex:        true,
    shaderMode:                0,
    fragmentShader_lineCount:  6,
    fragmentShader_lineWidth:  0.4,
    fragmentShader_lineSpeed:  0.0,
    fragmentShader_lineColor:  '#CCBB66',
  },

  sparta: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#0A0A0A',
    fragmentWithVertex:        false,
    shaderMode:                0,
    neuralLogo:                false,
  },

  'sparta2': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#ffffff',
    fragmentWithVertex:        false,
    shaderMode:                0,
    neuralLogo:                false,
  },


  'dark-cherry-bloom': {
    vertexShader_amp:          160,
    vertexShader_seed:         12,
    vertexShader_freqX:        8e-5,
    vertexShader_freqY:        16e-5,
    vertexShader_freqDelta:    0.3e-5,
    vertexShader_timeSpeed:    0.4,
    vertexShader_density:      [0.03, 0.10],
    vertexShader_activeColors: [1, 1, 0, 0],
    vertexShader_bgColor:      '#060001',
    fragmentWithVertex:        true,
    shaderMode:                7,
    fragmentShader_lineCount:  5,      // Fibonacci: 5 Blätter — Baccara-Rose
    fragmentShader_lineWidth:  1.0,    // Größe: ax=0.78, ay=0.43 → 88% Breite, kein Clip
    fragmentShader_lineSpeed:  0.125,
    fragmentShader_lineColor:  '#8B0020', // Baccara: fast schwarz-rot, samtig
    frameSkip:                 3,         // 20fps — Rose dreht zu langsam für 30fps-Overhead
  },

  'claudy-sky': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#1a3870',
    fragmentWithVertex:        false,
    shaderMode:                8,
    fragmentShader_lineCount:  2,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.2,
    fragmentShader_lineColor:  '#87CEEB',
    frameSkip:                 2,   // 15fps — Wolken brauchen kein 30fps
    mouseParallax:             true,
  },

  'glass-tank': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#08090a',
    fragmentWithVertex:        false,
    shaderMode:                9,
    fragmentShader_lineCount:  20,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  1.0,
    fragmentShader_lineColor:  '#aab4be',
    frameSkip:                 2,
  },

  'neon-grid': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#07020f',
    fragmentWithVertex:        false,
    shaderMode:                11,
    fragmentShader_lineCount:  1,      // reserviert
    fragmentShader_lineWidth:  1.0,    // Liniendicke (>1 = dicker)
    fragmentShader_lineSpeed:  1.25,   // Scroll-Geschwindigkeit
    fragmentShader_lineColor:  '#ff2d78', // Hot Pink → Querlinien; Tiefenlinien = Komplement
    frameSkip:                 1,      // 30fps — pure Mathe
    mouseParallax:             true,
  },

  'magnetic-field': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#03040a',
    fragmentWithVertex:        false,
    shaderMode:                10,
    fragmentShader_lineCount:  14,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.18,
    fragmentShader_lineColor:  '#27c4f4',
    frameSkip:                 1,         // 30fps — reine Mathe, kein Loop
    mouseParallax:             true,
  },

  'toxic-green': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#000000',
    bgImage:                   '../img/theme-bg-toxic-green.webp',
    fragmentWithVertex:        false,
    shaderMode:                6,
    fragmentShader_lineCount:  11,
    fragmentShader_lineWidth:  1.95,
    fragmentShader_lineSpeed:  0.035,
    fragmentShader_lineColor:  '#22FF44',
    fragmentShader_waveStrength: 0.6,
    fragmentShader_slimeMode:  1.0,
  },

  // Plasma — iterative Domain-Warping, fließende Lavalampen-Optik
  plasma: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#180828',   // tiefes Plasma-Violett
    fragmentWithVertex:        false,
    shaderMode:                13,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.04,
    fragmentShader_lineColor:  '#ff7d3c',    // warmes Lava-Orange als Akzent
    frameSkip:                 2,            // 15fps — Plasma fließt langsam
  },

  // Fire — Flammen + Funken + Rauch via Simplex-Noise
  fire: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#0a0202',   // Burgund-Schwarz
    fragmentWithVertex:        false,
    shaderMode:                16,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.025,
    fragmentShader_lineColor:  '#ffaa44',    // warm-gelb für Sparks
    frameSkip:                 2,            // 15fps — heavy noise
  },

  // Wave — Prozeduraler Ozean mit Sonne, hellblau (light variant)
  wave: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#062035',   // tiefes Marineblau
    fragmentWithVertex:        false,
    shaderMode:                17,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.07,
    fragmentShader_lineColor:  '#4fc3f7',    // hellblau als zusätzlicher Tint
    frameSkip:                 2,            // 15fps, hohe Settings
  },

  // Starry Planes — fliegende Sternen-Ebenen auf gekruemmter Kamerabahn
  // (CC0 adapted from mrange, ~2-3x guenstiger als Wave-Light)
  starry: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#000000',   // Tiefschwarz fuer Sternen-Look
    fragmentWithVertex:        false,
    shaderMode:                18,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.08,         // Plane-March-Speed (planeDist*time)
    fragmentShader_lineColor:  '#ffffff',    // neutraler Tint (Sterne sind farbig)
    frameSkip:                 2,            // 15fps
  },
  // Datenmeer — nächtliches Meer aus Lichtpunkten + Mond-Reflexen (Ralph 10.11.2026, a-web-service.de)
  datenmeer: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#002334',   // Petrol-Nachtblau
    fragmentWithVertex:        false,
    shaderMode:                20,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.05,         // × 0,02 × ms = Sekunden-Takt wie im Prototyp
    fragmentShader_lineColor:  '#10adcd',
    frameSkip:                 2,            // Raymarching – sparsam
  },
  // Wald — Buchenwald mit Lichtflecken, Lichtstrahlen und Schwebeteilchen (Ralph 06.12.2026, aus Shader-Labor Exp. 37, BI Ginsterbusch)
  wald: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#9fb79a',
    fragmentWithVertex:        false,
    shaderMode:                22,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.05,
    fragmentShader_lineColor:  '#7fb23a',
    frameSkip:                 1,
    renderHeight:              900,
    // params: Waldboden, Grünkraft, Wind, Stammdichte, Tempo, Dunst, Lichtflecken, Lichtstrahlen, Licht klettert, Schwebeteilchen, Hügel, Waldweg
    params:  [0.3, 0.85, 1, 1, 0.6, 1, 0.2, 0.7, 1, 1, 1.6, 1],
    // cparams: Himmel/Licht, Dunst, Laub, Waldboden, Rinde, Sonne
    cparams: ['#e9f2d8', '#9fb79a', '#7fb23a', '#4a3a26', '#9aa0a0', '#ffe6a0'],
  },
  // Floß im Datenmeer — Datenmeer + Floß/Sofa/Missi als Bilder im Shader, Scroll-Kamera, Hover-Leuchten (Ralph 12.11.2026, aus Shader-Labor Exp. 32; JS: rct-floss-meer.js)
  'floss-meer': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#002334',
    fragmentWithVertex:        false,
    shaderMode:                21,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.05,
    fragmentShader_lineColor:  '#10adcd',
    frameSkip:                 2,
    renderHeight:              1024,         // Desktop: Mondrand scharf (Ralph: 1024 „perfekt“)
    renderHeightMobile:        600,          // Handy (Touch oder < 768 px): 1024 ruckelt, 600 läuft flüssig (Ralph gemessen)
    // params: Horizont, Wellenhöhe, Kamerahöhe, Punktdichte, Punktgröße, Reflexe, Wolken, Sichtweite, Hover-Stärke, Hover-Radius, Nachglühen, –
    params:  [0.56, 0.47, 1.5, 1, 1, 1, 1, 0.014, 1.07, 0.2, 0.03, 0],
    paramsPortrait: { 0: 0.45, 2: 1.0 },     // Handy hochkant: Neigung + Kamerahöhe so, dass der Horizont auf Halshöhe der Figur liegt (gemessen 12.11.)
    paramsLeise:         { 0: 0.72, 1: 0.35, 2: 2.6, 4: 0.85 },   // Seiten ohne Klasse „rct-floss“ (Ralph 12.11.: selber Shader, andere Kamera): höher, Horizont weiter oben, flachere Wellen, kleinere Punkte (Variante A)
    paramsLeisePortrait: { 0: 0.6 },
    scrollLeise:         [-0.25, 0.15],      // sanfte Scroll-Kamera auf leisen Seiten (Sinkflug, Neigung pro Bildschirmhöhe)
    flossKorrektur: [[358, 10, 30, 0.12, 0.04], [448, 10, 30, 0, 0.04], [716, 10, 30, -0.16, 0.04], [782, 10, 30, -0.16, 0.03], [800, 10.0, 40.0, -0.16, 0.0], [900, -16.8, 129.1, 0.243, 0.065], [1024, -15.4, 120.8, 0.21, 0.058], [1280, -0.1, 120.1, 0.132, 0.057], [1600, 0.0, 81.1, 0.16, 0.109], [1920, -2.8, 91.3, 0.114, 0.08], [2240, -76.4, 0.8, 0.024, 0.146], [2560, -190.0, -80.0, -0.12, 0.16]],   // [breite, dx px, dy px, größe ±, horizont ±] – Ralph 14.11.: feste Stützpunkte 800/900/1024/1280/1600/1920/2240/2560 (+ Handy darunter), dazwischen linear; Kamera rechnet sich danach (Korrektur-Werkzeug der Contao-Vorschau)
    // cparams: Reflex hell, Reflex selten, Wolke Türkis, Wolke Lila, Hover-Farbe
    cparams: ['#9ad2df', '#5e2392', '#285c7c', '#5e5591', '#701f76'],
  },

  // Inversion — Möbius-Inversion + Mat2-Rotation, fraktal-galaktischer Look
  inversion: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#040814',   // Tiefschwarz mit Blau-Tönung
    fragmentWithVertex:        false,
    shaderMode:                14,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.08,
    fragmentShader_lineColor:  '#5fcfff',    // helles Cyan als Akzent
    frameSkip:                 2,            // 15fps — heavy Math
  },

  // Aquarell-Wolken — Soft Edition WebGL-Krone für soft-sage.
  // FBM-Noise mit Salbei/Cream/Off-White Palette, sehr langsame Drift,
  // Default-Maske + max 0.4 Opacity-Blend (BG-Tint scheint durch).
  'soft-sage': {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#f5f7f0',   // Cream/Salbei-BG (= --rct-bg von soft-sage)
    fragmentWithVertex:        false,
    shaderMode:                19,
    fragmentShader_lineCount:  1,
    fragmentShader_lineWidth:  1.0,
    fragmentShader_lineSpeed:  0.015,        // halb so schnell — Aquarell-Drift fast meditativ
    fragmentShader_lineColor:  '#7a9070',    // Salbei-Akzent für Theme-Tint
    frameSkip:                 2,            // 15fps reichen für so langsame Drift
  },

  // Lotus — Polar-Vortex/Kaleidoskop, statisch (kein Aurora-Background)
  lotus: {
    vertexShader_amp:          0,
    vertexShader_seed:         0,
    vertexShader_freqX:        0,
    vertexShader_freqY:        0,
    vertexShader_freqDelta:    0,
    vertexShader_timeSpeed:    0,
    vertexShader_density:      [0.06, 0.16],
    vertexShader_activeColors: [1, 1, 1, 1],
    vertexShader_bgColor:      '#0a0612',   // tiefes Nachtviolett
    fragmentWithVertex:        false,        // statischer BG, kein Aurora
    shaderMode:                12,
    fragmentShader_lineCount:  1,            // unbenutzt im Lotus-Mode
    fragmentShader_lineWidth:  1.0,          // unbenutzt
    fragmentShader_lineSpeed:  0.25,         // ruhig pulsierende Vortex-Geschwindigkeit (sanft)
    fragmentShader_lineColor:  '#d8b4fe',    // Lavendel-Akzent als Blütenblatt-Tint
    frameSkip:                 2,            // 15fps — Vortex bewegt sich langsam
  },

};