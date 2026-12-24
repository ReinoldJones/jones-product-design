/* Jones Product Design LLC — animated Event Horizon backdrop for the website.
   Ports the game's multi-stage background (src/game/art/drawBackground.ts, drawHorizon.ts)
   and Vanguard's in-game thruster (src/game/art/drawShip.ts) to a fixed full-screen canvas.
   Zero dependencies. Respects prefers-reduced-motion (renders one static frame). */
(function () {
  'use strict';

  var ASSETS = '/assets/';
  var canvas = document.createElement('canvas');
  canvas.id = 'eh-backdrop';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var page = document.body.getAttribute('data-page') || 'home';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

  // Game design space (portrait 430 x 932, horizon line at y = 852).
  var DESIGN_W = 430, DESIGN_H = 932, HORIZON_Y = 852;
  var BACKDROP_RIM = 0.8063, RIM_IN_LAYER = 0.4319;

  function load(name) {
    var img = new Image();
    img.decoding = 'async';
    img.src = ASSETS + name;
    return img;
  }
  var nebula = load('backdrop-nebula.webp');
  var rim = load('backdrop-rim.webp');
  var vanguard = load(page === 'home' ? 'ship-vanguard-hero.webp' : 'ship-vanguard.webp');
  var jet = load('vfx-jet-ironclad.webp');
  var fallback = load('backdrop-horizon.webp');

  // Distant drifting wrecks / megastructures, in the game's order (drawSingleDistant).
  var DISTANT = [
    { img: load('megastructure-fueler.webp'), width: 440, y: 150 },
    { img: load('warship-rust.webp'), width: 400, y: 228 },
    { img: load('debris-station.webp'), width: 188, y: 36 },
    { img: load('warship-escape-teal.webp'), width: 430, y: 132 },
    { img: load('warship-split.webp'), width: 460, y: 196, tilt: (35 * Math.PI) / 180 },
    { img: load('warship-ring.webp'), width: 420, y: 210 },
    { img: load('megastructure-refinery.webp'), width: 420, y: 118 },
    { img: load('warship-escape-olive.webp'), width: 430, y: 140 },
    { img: load('megastructure-ring.webp'), width: 450, y: 176 }
  ];
  var DISTANT_PAUSE = 210, DISTANT_FACTOR = 0.15, DISTANT_PHASE = 370;

  // Same seeded starfield as the game (120 stars, 3 parallax depths).
  function randStep(seed) {
    var t = (seed + 0x6d2b79f5) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    var v = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return [v, (seed + 0x6d2b79f5) | 0];
  }
  var STARS = (function () {
    var stars = [], seed = 11;
    for (var i = 0; i < 120; i++) {
      var a = randStep(seed); seed = a[1];
      var b = randStep(seed); seed = b[1];
      var c = randStep(seed); seed = c[1];
      stars.push({ x: a[0] * DESIGN_W, y: b[0] * DESIGN_H * 0.82, r: c[0] > 0.94 ? 1.7 : 0.7, a: 0.28 + c[0] * 0.55, layer: i % 3 });
    }
    return stars;
  })();

  function ready(img) { return img && img.complete && img.naturalWidth > 0; }

  // Feathered nebula band (edge fade) cached once, like nebulaBand() in the game.
  var feathered = null;
  function smooth01(t) { var x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); }
  function addEdgeFade(g, lead, trail) {
    for (var i = 0; i <= 12; i++) {
      var t = i / 12, a = smooth01(t);
      g.addColorStop(lead * t, 'rgba(0,0,0,' + a + ')');
      g.addColorStop(1 - trail * t, 'rgba(0,0,0,' + a + ')');
    }
  }
  function nebulaBand() {
    if (feathered) return feathered;
    var c = document.createElement('canvas');
    c.width = nebula.naturalWidth; c.height = nebula.naturalHeight;
    var g = c.getContext('2d');
    g.drawImage(nebula, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    var h = g.createLinearGradient(0, 0, c.width, 0); addEdgeFade(h, 0.32, 0.32);
    g.fillStyle = h; g.fillRect(0, 0, c.width, c.height);
    var v = g.createLinearGradient(0, 0, 0, c.height); addEdgeFade(v, 0.11, 0.17);
    g.fillStyle = v; g.fillRect(0, 0, c.width, c.height);
    feathered = c;
    return c;
  }

  // Cool violet wash on distant wrecks, cached per sprite (coolWash() in the game).
  var washes = [];
  function coolWash(piece) {
    if (piece.wash) return piece.wash;
    var c = document.createElement('canvas');
    c.width = piece.img.naturalWidth; c.height = piece.img.naturalHeight;
    var g = c.getContext('2d');
    g.drawImage(piece.img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(78, 70, 140, 0.22)';
    g.fillRect(0, 0, c.width, c.height);
    piece.wash = c;
    return c;
  }

  var W = 0, H = 0, dpr = 1, scale = 1, ox = 0, oy = 0, tileW = 0;

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    // Scale the portrait design so the horizon rim sits near the bottom of the viewport,
    // and tile the design horizontally to fill wide screens.
    scale = Math.max(H / 900, W / 1500);
    if (W / H < 0.8) scale = Math.max(W / DESIGN_W, H / 900); // phones: fill width
    tileW = DESIGN_W * scale;
    oy = H - (DESIGN_H - 6) * scale; // horizon arc near bottom edge
    ox = 0;
  }

  function drawVoid() {
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b0914');
    sky.addColorStop(0.55, '#07060e');
    sky.addColorStop(1, '#10080c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
  }

  // Stars: drawn in screen space across the whole viewport, drifting left at 3 depths.
  function drawStars(cameraX, time) {
    var factors = [0.03, 0.04, 0.05];
    var span = Math.max(W, tileW);
    var k = scale;
    for (var copy = 0; copy < 2; copy++) {
      for (var i = 0; i < STARS.length; i++) {
        var s = STARS[i];
        var base = (s.x / DESIGN_W) * span + copy * 0; // distribute across viewport width
        var drift = cameraX * factors[s.layer] * k * 3.2 + time * (2 + s.layer * 2);
        var x = ((base - drift) % span + span) % span;
        var y = (s.y / (DESIGN_H * 0.82)) * (H * 0.86);
        var tw = reduceMotion && reduceMotion.matches ? 1 : 0.8 + 0.2 * Math.sin(time * (1.2 + s.layer) + i);
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.r > 1.4 ? '#fff4dc' : '#d7e6ff';
        ctx.beginPath();
        ctx.arc(x, y, s.r * Math.max(1, k * 0.9), 0, Math.PI * 2);
        ctx.fill();
        if (s.r > 1.4) {
          var L = 6 * Math.max(1, k * 0.9);
          ctx.globalAlpha = s.a * tw * 0.55;
          ctx.fillRect(x - L, y - 0.45, L * 2, 0.9);
          ctx.fillRect(x - 0.45, y - L, 0.9, L * 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawNebula(cameraX) {
    if (!ready(nebula)) return;
    var band = nebulaBand();
    var bandW = 720, gap = 460, period = bandW + gap;
    var tileH = bandW * (nebula.naturalHeight / nebula.naturalWidth);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    var viewW = W / scale;
    var x = (DESIGN_W - bandW) * 0.35 - cameraX * 0.1;
    x %= period;
    if (x > 0) x -= period;
    while (x < viewW) {
      if (x + bandW > 0) ctx.drawImage(band, x, -36 - oy / scale, bandW, tileH);
      x += period;
    }
    ctx.restore();
  }

  function drawDistant(cameraX, time) {
    var pieces = DISTANT.filter(function (p) { return ready(p.img); });
    if (!pieces.length) return;
    var viewW = W / scale;
    var cycle = 0, i;
    for (i = 0; i < pieces.length; i++) { pieces[i].span = viewW + pieces[i].width + DISTANT_PAUSE; cycle += pieces[i].span; }
    var travel = (cameraX * DISTANT_FACTOR * 2.2 + DISTANT_PHASE) % cycle;
    if (travel < 0) travel += cycle;
    for (i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (travel >= p.span) { travel -= p.span; continue; }
      if (travel >= viewW + p.width) return;
      var hgt = p.width * (p.img.naturalHeight / p.img.naturalWidth);
      var x = viewW - travel;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.globalAlpha = 0.82;
      if (p.tilt) {
        ctx.translate(x + p.width / 2, p.y + hgt / 2);
        ctx.rotate(p.tilt);
        ctx.translate(-(x + p.width / 2), -(p.y + hgt / 2));
      }
      ctx.drawImage(coolWash(p), x, p.y - oy / scale * 0.0, p.width, hgt);
      ctx.restore();
      return;
    }
  }

  // Glowing accretion rim along the bottom, with the game's drifting additive shimmer.
  function drawRim(time) {
    if (!ready(rim)) {
      if (ready(fallback)) {
        var fh = H * 1.15, fw = fh * (fallback.naturalWidth / fallback.naturalHeight);
        ctx.drawImage(fallback, (W - fw) / 2, H - fh, fw, fh);
      }
      return;
    }
    var fullH = HORIZON_Y / BACKDROP_RIM;
    var height = fullH * 0.3405;
    var width = height * (rim.naturalWidth / rim.naturalHeight);
    var y = HORIZON_Y - RIM_IN_LAYER * height;
    // Stretch the rim to cover the viewport width (keep aspect; crop vertically if needed).
    var rScale = Math.max(scale, W / width);
    var rw = width * rScale, rh = height * rScale;
    var rx = (W - rw) / 2;
    var ry = oy + y * scale - (RIM_IN_LAYER * 0) ;
    // Keep the bright limb near the bottom: align limb (RIM_IN_LAYER of layer) with horizon.
    ry = oy + HORIZON_Y * scale - RIM_IN_LAYER * rh;
    ctx.drawImage(rim, rx, ry, rw, rh);
    var drift = (time * 18 * rScale) % rw;
    var hy = oy + HORIZON_Y * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, hy - 48 * scale, W, 78 * scale);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28;
    ctx.drawImage(rim, rx + drift, ry, rw, rh);
    ctx.drawImage(rim, rx + drift - rw, ry, rw, rh);
    ctx.restore();
    var breath = 0.18 + 0.08 * Math.sin(time * 1.4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var sh = ctx.createLinearGradient(0, hy - 26 * scale, 0, hy + 16 * scale);
    sh.addColorStop(0, 'rgba(255, 170, 60, 0)');
    sh.addColorStop(0.5, 'rgba(255, 214, 130, ' + breath + ')');
    sh.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, hy - 26 * scale, W, 42 * scale);
    ctx.restore();
  }

  // Vanguard with its in-game jet (nozzle at sprite fraction 0.006, 0.5195; diameter 0.235 of height).
  var stage = document.getElementById('ship-stage');

  // Vanguard with its in-game jet (nozzle at sprite fraction 0.006, 0.5195; diameter 0.235 of height).
  function drawVanguard(time) {
    if (!ready(vanguard)) return;
    var mobile = W < 700;
    var shipW, cx, cy, alpha, maxH = Infinity;
    if (page === 'home' && stage) {
      // Home: centered in the showcase band below the hero buttons and above "About the game".
      // The band lives in page flow, so follow it as the page scrolls.
      var rect = stage.getBoundingClientRect();
      if (rect.bottom < -200 || rect.top > H + 200) return;
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
      maxH = rect.height * 0.92;
      shipW = mobile ? Math.min(rect.width * 0.74, 300) : Math.min(rect.width * 0.56, 460);
      alpha = 1;
    } else if (page === 'home') {
      shipW = mobile ? 240 : 380; cx = W / 2; cy = H * 0.62; alpha = 1;
    } else {
      // Support / Privacy: subtle, tucked in the upper-right corner away from the text column.
      shipW = mobile ? Math.min(W * 0.42, 170) : Math.min(W * 0.17, 250);
      cx = mobile ? W * 0.80 : W * 0.88;
      cy = mobile ? H * 0.10 : H * 0.20;
      alpha = 0.38;
    }
    var aspect = vanguard.naturalHeight / vanguard.naturalWidth;
    // Include the trailing jet (about 0.35 of ship width) when fitting into the band.
    if (shipW * aspect > maxH) shipW = maxH / aspect;
    if (page === 'home') cx += shipW * 0.12; // recentre hull + trailing flame as one group
    var shipH = shipW * aspect;
    var still = reduceMotion && reduceMotion.matches;
    var bob = still ? 0 : Math.sin(time * 1.1) * shipH * 0.05;
    var sway = still ? 0 : Math.sin(time * 0.5) * shipW * 0.008;
    var tilt = still ? -0.03 : -0.03 + Math.sin(time * 0.8) * 0.02;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx + sway, cy + bob);
    ctx.rotate(tilt);

    if (ready(jet)) {
      var flicker = 0.82 + 0.18 * Math.abs(Math.sin(time * 31));
      var shimmer = Math.sin(time * 47) * 0.5 + Math.sin(time * 23) * 0.5;
      if (still) { flicker = 0.9; shimmer = 0; }
      var dia = shipH * 0.235;
      var jh = dia / 0.8;
      var jw = jh * (150 / 104) * (0.96 + 0.04 * flicker + 0.02 * shimmer);
      var nx = (0.006 - 0.5) * shipW;
      var ny = (0.5195 - 0.5) * shipH;
      // Exhaust is painted before the hull so the nozzle lip hides the flame root (as in game).
      ctx.save();
      ctx.globalAlpha = alpha * (0.9 + 0.1 * flicker);
      ctx.drawImage(jet, nx - jw + dia * 0.06, ny - jh / 2, jw, jh);
      ctx.restore();
    }
    // Home hero showcase: drawn above the readability scrim so Vanguard shines at full game brightness.
    if (page === 'home') {
      ctx.shadowColor = 'rgba(255, 190, 90, 0.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
    }
    ctx.drawImage(vanguard, -shipW / 2, -shipH / 2, shipW, shipH);
    ctx.restore();
  }

  var start = performance.now();
  var raf = 0;
  var SPEED = 60; // design px per second of camera travel

  function drawScrim() {
    var rad = ctx.createRadialGradient(W * 0.5, H * 0.38, 0, W * 0.5, H * 0.38, Math.max(W, H) * 0.85);
    rad.addColorStop(0, 'rgba(5, 3, 10, 0.44)');
    rad.addColorStop(0.6, 'rgba(5, 3, 10, 0.48)');
    rad.addColorStop(1, 'rgba(5, 3, 10, 0.28)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);
    var lin = ctx.createLinearGradient(0, 0, 0, H);
    lin.addColorStop(0, 'rgba(5, 3, 10, 0.44)');
    lin.addColorStop(0.55, 'rgba(5, 3, 10, 0.36)');
    lin.addColorStop(1, 'rgba(5, 3, 10, 0.08)');
    ctx.fillStyle = lin;
    ctx.fillRect(0, 0, W, H);
  }

  function frame(now) {
    var time = (now - start) / 1000;
    var cameraX = time * SPEED;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawVoid();
    drawStars(cameraX, time);
    drawNebula(cameraX);
    drawDistant(cameraX, time);
    drawRim(time);
    drawScrim();
    drawVanguard(time);
    if (!(reduceMotion && reduceMotion.matches) && !document.hidden) raf = requestAnimationFrame(frame);
    else raf = 0;
  }

  function kick() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (reduceMotion && reduceMotion.matches) frame(start + 6000);
    else raf = requestAnimationFrame(frame);
  }

  var all = [nebula, rim, vanguard, jet, fallback].concat(DISTANT.map(function (p) { return p.img; }));
  var pending = all.length;
  all.forEach(function (img) {
    var done = function () { pending--; kick(); };
    if (img.complete) done(); else { img.addEventListener('load', done); img.addEventListener('error', done); }
  });

  window.addEventListener('resize', function () { resize(); kick(); });
  // Keep Vanguard pinned to its showcase band while scrolling (also when motion is reduced).
  window.addEventListener('scroll', function () { if (!raf) { if (reduceMotion && reduceMotion.matches) frame(start + 6000); else kick(); } }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });
  if (reduceMotion && reduceMotion.addEventListener) reduceMotion.addEventListener('change', kick);
  resize();
  kick();
})();
