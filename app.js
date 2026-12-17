/* Birthday countdown rings.
 *
 * Each ring shows what is LEFT of its unit, the same number as the clock:
 * the hours ring is 9/24 full when the clock says 09 hours. Rings move in
 * whole steps with a short springy "tick"; when a ring runs out it refills
 * with a sweep and the ring outside it ticks down one step.
 *
 * URL options (for testing):
 *   ?fps=1                   frame-rate meter, top left
 *   ?demo=midnight|last10|birthday|100days|300days
 *   ?at=2026-12-18T23:59:50  start the clock at this local time
 *   ?speed=60                run time faster (60 = a minute per second)
 *   ?name=Jacqueline&day=12-19
 *   ?center=cake|crown       what sits in the middle of the rings
 *   ?still=1                 no animation (for screenshots)
 */
(() => {
  'use strict';

  // ───────────── Settings ─────────────
  const CONFIG = {
    name: 'Jacqueline',
    birthday: '12-19',       // MM-DD
    centerpiece: 'cake',     // 'cake' or 'crown'
  };

  // Daylight: rich colours on warm cream. Rings are listed outside in, each
  // [colour, deeper tail of its gradient, darker shade for small text on cream].
  // Raspberry → orange → honey → pear is one continuous run of hues.
  const PAL = {
    bg: ['#fffaf0', '#fdf2de', '#f6e3c8'],
    rings: [
      [[134, 178, 72], [92, 146, 56], [92, 142, 48]],     // leaf green
      [[238, 122, 138], [218, 86, 118], [206, 66, 102]],  // raspberry
      [[248, 160, 106], [236, 124, 84], [216, 98, 52]],   // orange
      [[246, 196, 88], [234, 158, 48], [190, 124, 20]],   // honey
      [[198, 210, 88], [152, 182, 56], [116, 142, 34]],   // pear
    ],
    ink: [74, 40, 62], soft: [136, 98, 116], sep: [214, 186, 178], pop: [214, 58, 100],
    track: [120, 60, 70, 0.07],
    cake: [[238, 122, 138], [218, 86, 118]], icing: [255, 252, 244], lilac: [190, 140, 206],
  };

  const STILL = new URLSearchParams(location.search).has('still'); // no animation, for screenshots
  const TICK_MS = STILL ? 1 : 260;    // one-step tick
  const SWEEP_MS = STILL ? 1 : 800;   // refill sweep (and any jump bigger than one step)
  const INTRO_MS = STILL ? 1 : 1700;  // rings sweeping in on load

  // ───────────── Geometry (design stage is 1600×1000) ─────────────
  const STAGE_W = 1600, STAGE_H = 1000;
  const CX = 500, CY = 500;
  const RING_W = 56;       // band thickness
  const RING_GAP = 14;     // space between bands
  const CORNER = 8;        // corner rounding on the flat ends
  const OUTER = 434;       // outer edge of the outermost ring
  const TRACK = `rgba(${PAL.track.join(', ')})`;
  const TAU = Math.PI * 2, NORTH = -Math.PI / 2;
  const DAY = 86400000, HOUR = 3600000, MIN = 60000, SEC = 1000;

  // Outside in. `deep` is the tail end of each ring's gradient.
  const RINGS = [
    { label: 'DAYS',    r: OUTER - RING_W / 2 - 0 * (RING_W + RING_GAP), color: PAL.rings[0][0], deep: PAL.rings[0][1], text: PAL.rings[0][2], font: 18 },
    { label: 'HOURS',   r: OUTER - RING_W / 2 - 1 * (RING_W + RING_GAP), color: PAL.rings[1][0], deep: PAL.rings[1][1], text: PAL.rings[1][2], font: 18 },
    { label: 'MINUTES', r: OUTER - RING_W / 2 - 2 * (RING_W + RING_GAP), color: PAL.rings[2][0], deep: PAL.rings[2][1], text: PAL.rings[2][2], font: 18 },
    { label: 'SECONDS', r: OUTER - RING_W / 2 - 3 * (RING_W + RING_GAP), color: PAL.rings[3][0], deep: PAL.rings[3][1], text: PAL.rings[3][2], font: 18 },
    { label: '1/100',   r: OUTER - RING_W / 2 - 4 * (RING_W + RING_GAP), color: PAL.rings[4][0], deep: PAL.rings[4][1], text: PAL.rings[4][2], font: 16 },
  ];
  const LABEL_TRACKING = 0.2; // letter spacing, in em
  const LABEL_INSET = 13;     // gap between 12 o'clock and the first letter

  // ───────────── Options & clock ─────────────
  const q = new URLSearchParams(location.search);
  const NAME = q.get('name') || CONFIG.name;
  const BDAY = parseDay(q.get('day')) || parseDay(CONFIG.birthday);
  const SPEED = Math.max(0, parseFloat(q.get('speed')) || 1);

  function parseDay(s) {
    const m = /^(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim());
    return m ? { mo: +m[1] - 1, d: +m[2] } : null;
  }

  // Local wall-clock time as a plain number, so DST changes never shift a day boundary.
  const wall = (t) => t - new Date(t).getTimezoneOffset() * MIN;

  // The birthday-to-birthday year that `t` falls in. The birthday itself is party day.
  function cycleAt(t) {
    const y0 = new Date(t).getFullYear();
    for (let y = y0 - 1; y <= y0 + 1; y++) {
      const start = new Date(y, BDAY.mo, BDAY.d).getTime();
      const end = new Date(y, BDAY.mo, BDAY.d + 1).getTime();
      if (t < end) {
        const prev = new Date(y - 1, BDAY.mo, BDAY.d).getTime();
        return { start, end, daysInYear: Math.round((wall(start) - wall(prev)) / DAY) };
      }
    }
  }

  const realStart = Date.now();
  let simStart = realStart;
  (() => {
    const cy = cycleAt(realStart);
    const demo = q.get('demo');
    const at = q.get('at') ? new Date(q.get('at')).getTime() : NaN;
    if (!isNaN(at)) simStart = at;
    else if (demo === 'midnight') {
      const d = new Date(realStart);
      simStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 6000;
    } else if (demo === 'last10') simStart = cy.start - 10500;
    else if (demo === 'birthday') simStart = cy.start - 1500;
    else if (demo === '100days') simStart = cy.start - (100 * DAY + 7 * HOUR + 18 * MIN);
    else if (demo === '300days') simStart = cy.start - (300 * DAY + 7 * HOUR + 18 * MIN);
  })();
  const now = () => simStart + (Date.now() - realStart) * SPEED;

  function countdown(t) {
    const cy = cycleAt(t);
    const party = t >= cy.start;
    const R = party ? 0 : Math.max(0, wall(cy.start) - wall(t));
    return {
      cy, party, R,
      counts: [Math.floor(R / DAY), Math.floor(R / HOUR) % 24, Math.floor(R / MIN) % 60, Math.floor(R / SEC) % 60, Math.floor(R / 10) % 100],
      steps: [cy.daysInYear, 24, 60, 60, 100],
      sleeps: Math.ceil(R / DAY),
    };
  }

  // ───────────── Easing ─────────────
  const easeOutBack = (p) => { const s = 1.7; p -= 1; return 1 + p * p * ((s + 1) * p + s); };
  const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const easeOutQuart = (p) => 1 - Math.pow(1 - p, 4);

  // Per-ring animation: the drawn fraction eases from `from` to `to`.
  const anims = RINGS.map(() => ({ key: null, from: 0, to: 0, t0: 0, dur: 1, ease: easeOutQuart }));
  function animValue(a, tn) {
    if (STILL) return a.to;
    const p = (tn - a.t0) / a.dur;
    if (p >= 1) return a.to;
    if (p <= 0) return a.from;
    return a.from + (a.to - a.from) * a.ease(p);
  }

  // ───────────── DOM ─────────────
  const $ = (id) => document.getElementById(id);
  const canvas = $('rings');
  const ctx = canvas.getContext('2d');
  const stage = $('stage');
  const el = {
    countdown: $('countdown'), party: $('party'),
    dnum: $('dnum'), dword: $('dword'), hh: $('hh'), mm: $('mm'), ss: $('ss'), cc: $('cc'),
    snum: $('snum'), sword: $('sword'), dots: $('dots'),
  };
  const setText = (node, v) => { if (node._v !== v) { node._v = v; node.textContent = v; } };
  const setDigits = (node, n) => { setText(node.children[0], String(Math.floor(n / 10))); setText(node.children[1], String(n % 10)); };
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));

  document.querySelectorAll('.js-name').forEach((n) => (n.textContent = NAME));
  RINGS.forEach((r, i) => document.documentElement.style.setProperty(`--ring${i}`, rgb(r.text)));
  for (const k of ['ink', 'soft', 'sep', 'pop']) document.documentElement.style.setProperty(`--${k}`, rgb(PAL[k]));
  document.title = `${NAME}'s birthday countdown`;

  // ───────────── Layout ─────────────
  let vw = 0, vh = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
  let driftX = 0, driftY = 0, lastDriftAt = -1e9;
  let specks = [];

  function layout() {
    vw = window.innerWidth; vh = window.innerHeight;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    scale = Math.min(vw / STAGE_W, vh / STAGE_H);
    ox = (vw - STAGE_W * scale) / 2;
    oy = (vh - STAGE_H * scale) / 2;
    applyTransform();
    makeSpecks();
  }

  // A few pixels of very slow drift, so nothing sits on the same OLED pixels for days.
  function updateDrift(tn) {
    if (tn - lastDriftAt < 10000) return;
    lastDriftAt = tn;
    const m = Date.now() / 60000;
    driftX = Math.round(6 * Math.sin(m * TAU / 17));
    driftY = Math.round(6 * Math.sin(m * TAU / 23 + 1));
    applyTransform();
  }

  function applyTransform() {
    const tx = Math.round(ox + driftX * scale), ty = Math.round(oy + driftY * scale);
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    const cx = tx + CX * scale, cy = ty + CY * scale;
    $('bg').style.background =
      `radial-gradient(circle at ${cx}px ${cy}px, ${PAL.bg[0]} 0%, ${PAL.bg[1]} ${Math.round(430 * scale)}px, ${PAL.bg[2]} ${Math.round(1150 * scale)}px)`;
  }

  // Faint confetti dust across the whole screen.
  function makeSpecks() {
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const x0 = -ox / scale, x1 = (vw - ox) / scale, y0 = -oy / scale, y1 = (vh - oy) / scale;
    specks = [];
    for (let i = 0; i < 110; i++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
      specks.push({
        x, y, r: 0.7 + rnd() * 1.6, ph: rnd() * TAU, sp: 0.25 + rnd() * 0.7,
        c: rnd() < 0.3 ? PAL.lilac : RINGS[Math.floor(rnd() * 5)].color,
        a: 0.12 + rnd() * 0.3,
      });
    }
  }

  function makeGrain() {
    const g = document.createElement('canvas');
    g.width = g.height = 220;
    const gc = g.getContext('2d');
    const img = gc.createImageData(220, 220);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    gc.putImageData(img, 0, 0);
    $('grain').style.backgroundImage = `url(${g.toDataURL()})`;
  }

  // ───────────── Ring drawing ─────────────
  // A thick arc with flat, softly rounded ends, as a fillable/clippable path.
  function bandPath(c, r, a0, a1) {
    const ro = r + RING_W / 2, ri = r - RING_W / 2;
    if (a1 - a0 >= TAU - 1e-6) {
      c.moveTo(CX + ro, CY);
      c.arc(CX, CY, ro, 0, TAU);
      c.moveTo(CX + ri, CY);
      c.arc(CX, CY, ri, 0, TAU, true);
      return;
    }
    const P = (rad, a) => [CX + rad * Math.cos(a), CY + rad * Math.sin(a)];
    const cr = Math.min(CORNER, ((a1 - a0) * ri) / 2.2);
    c.moveTo(...P(ro, a0 + cr / ro));
    c.arc(CX, CY, ro, a0 + cr / ro, a1 - cr / ro);
    c.arcTo(...P(ro, a1), ...P(ro - cr, a1), cr);
    c.arcTo(...P(ri, a1), ...P(ri, a1 - cr / ri), cr);
    c.arc(CX, CY, ri, a1 - cr / ri, a0 + cr / ri, true);
    c.arcTo(...P(ri, a0), ...P(ri + cr, a0), cr);
    c.arcTo(...P(ro, a0), ...P(ro, a0 + cr / ro), cr);
    c.closePath();
  }

  function drawTrack(c, ring) {
    c.fillStyle = TRACK;
    c.beginPath();
    bandPath(c, ring.r, 0, TAU);
    c.fill();
  }

  // `shimmer` (birthday only): angle of a light that slowly circles each ring.
  function drawArc(c, ring, frac, shimmer) {
    if (frac <= 0.0005) return;
    const a0 = NORTH, span = TAU * Math.min(1, frac);
    let fill = rgb(ring.color);
    if (c.createConicGradient && shimmer != null) {
      const g = c.createConicGradient(shimmer, CX, CY);
      g.addColorStop(0, rgb(ring.deep));
      g.addColorStop(0.5, rgb(ring.color));
      g.addColorStop(1, rgb(ring.deep));
      fill = g;
    } else if (c.createConicGradient) {
      // a quiet gradient: deeper at 12 o'clock, lighter at the moving end
      const g = c.createConicGradient(a0, CX, CY);
      g.addColorStop(0, rgb(ring.deep));
      g.addColorStop(Math.max(0.001, span / TAU), rgb(ring.color));
      g.addColorStop(1, rgb(ring.color));
      fill = g;
    }
    c.fillStyle = fill;
    c.beginPath();
    bandPath(c, ring.r, a0, a0 + span);
    c.fill();
  }

  // Label set along the ring, starting at 12 o'clock and running clockwise.
  // Where the coloured arc runs under it, the letters are cut out of the arc.
  const glyphCache = new Map();
  function layoutLabel(c, text, size) {
    const key = text + '|' + size;
    let g = glyphCache.get(key);
    if (g) return g;
    c.font = `500 ${size}px Jost, sans-serif`;
    const track = size * LABEL_TRACKING;
    let x = LABEL_INSET;
    const chars = [];
    for (const ch of text) {
      const w = c.measureText(ch).width;
      chars.push({ ch, mid: x + w / 2 });
      x += w + track;
    }
    const capH = c.measureText('H').actualBoundingBoxAscent || size * 0.7;
    g = { chars, capH, font: c.font, width: x };
    if (glyphCache.size > 400) glyphCache.clear();
    glyphCache.set(key, g);
    return g;
  }

  function drawGlyphs(c, ring, g) {
    const [k, ex, ey] = baseT;
    for (const ch of g.chars) {
      const a = NORTH + ch.mid / ring.r;
      const cos = Math.cos(a), sin = Math.sin(a);
      // glyph upright, its baseline along the ring: rotate by a + 90°
      c.setTransform(-k * sin, k * cos, -k * cos, -k * sin, ex + k * (CX + ring.r * cos), ey + k * (CY + ring.r * sin));
      c.fillText(ch.ch, 0, g.capH / 2);
    }
    c.setTransform(k, 0, 0, k, ex, ey);
  }

  function sectorPath(c, r, a0, a1) {
    c.moveTo(CX + (r + RING_W / 2) * Math.cos(a0), CY + (r + RING_W / 2) * Math.sin(a0));
    c.arc(CX, CY, r + RING_W / 2, a0, a1);
    c.arc(CX, CY, r - RING_W / 2, a1, a0, true);
    c.closePath();
  }

  function drawLabel(c, ring, text, frac) {
    if (!text) return;
    const g = layoutLabel(c, text, ring.font);
    c.font = g.font;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const span = TAU * Math.min(1, Math.max(0, frac));
    const labelSpan = g.width / ring.r;
    const onTrack = () => { c.fillStyle = rgb(ring.text); drawGlyphs(c, ring, g); };
    // on the arc the letters are punched out, so the background shows through
    const punched = () => {
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000';
      drawGlyphs(c, ring, g);
      c.globalCompositeOperation = 'source-over';
    };

    if (frac <= 0.0005) return onTrack();
    if (span > labelSpan + 0.03) return punched();

    // The arc ends somewhere inside the label: split it, clipping only around the label.
    c.save();
    c.beginPath();
    sectorPath(c, ring.r, NORTH - 0.05, NORTH + labelSpan + 0.05);
    bandPath(c, ring.r, NORTH, NORTH + span);
    c.clip('evenodd');
    onTrack();
    c.restore();
    c.save();
    c.beginPath();
    bandPath(c, ring.r, NORTH, NORTH + span);
    c.clip();
    punched();
    c.restore();
  }

  // ───────────── Centrepiece, in the hole in the middle (radius 98) ─────────────
  const CENTERPIECE = (q.get('center') || CONFIG.centerpiece) === 'crown' ? 'crown' : 'cake';
  const CREAM = PAL.icing, SOFT = PAL.soft;
  const GOLD = [246, 206, 104], GOLD_DEEP = [222, 160, 60];
  const CANDLES = RINGS.map((r) => r.color); // decorative: one per ring colour

  function rrect(c, x, y, w, h, r) {
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
  }

  // A four-pointed sparkle with concave sides.
  function starPath(c, x, y, s) {
    c.moveTo(x, y - s);
    c.quadraticCurveTo(x, y, x + s, y);
    c.quadraticCurveTo(x, y, x, y + s);
    c.quadraticCurveTo(x, y, x - s, y);
    c.quadraticCurveTo(x, y, x, y - s);
  }

  // Sparkles that now and then wink on and off. [x, y, size, speed, phase]
  function twinkle(c, sec, party, stars) {
    const ga = c.globalAlpha;
    for (const [x, y, size, sp, ph] of stars) {
      const w = Math.pow(Math.max(0, Math.sin(sec * sp + ph)), party ? 2 : 6);
      if (w < 0.01) continue;
      c.globalAlpha = ga * w * 0.95;
      c.fillStyle = rgb(GOLD_DEEP);
      c.beginPath();
      starPath(c, x, y, size * (0.35 + 0.65 * w));
      c.fill();
    }
    c.globalAlpha = ga;
  }

  // A teardrop flame standing on (0, 0), `h` tall.
  function flamePath(c, h, r) {
    c.moveTo(0, -h);
    c.bezierCurveTo(r * 0.5, -h * 0.72, r * 1.15, -h * 0.42, r, -r);
    c.arc(0, -r, r, 0, Math.PI);
    c.bezierCurveTo(-r * 1.15, -h * 0.42, -r * 0.5, -h * 0.72, 0, -h);
  }

  const CAKE_STARS = [[-66, -34, 7, 0.83, 0.3], [62, -50, 6, 0.67, 2.2], [70, 6, 5, 0.91, 4.1], [-72, 10, 5, 0.59, 5.3], [36, -66, 4.5, 0.74, 1.2]];
  const DRIPS = [[38, 10, 12], [21, 9, 7], [4, 11, 16], [-14, 9, 9], [-33, 10, 13]]; // [x, width, length]

  function drawCake(c, sec, party) {
    c.save();
    c.translate(CX, CY - 6);
    c.scale(1.1, 1.1);

    // stand
    c.fillStyle = rgb(SOFT, 0.4);
    c.beginPath();
    rrect(c, -66, 38, 132, 6, 3);
    rrect(c, -4.5, 44, 9, 9, 0);
    rrect(c, -22, 53, 44, 5, 2.5);
    c.fill();

    // sponge, with a row of piped pearls
    const body = c.createLinearGradient(0, -2, 0, 38);
    body.addColorStop(0, rgb(PAL.cake[0]));
    body.addColorStop(1, rgb(PAL.cake[1]));
    c.fillStyle = body;
    c.beginPath();
    rrect(c, -50, -2, 100, 40, [6, 6, 3, 3]);
    c.fill();
    c.fillStyle = rgb(CREAM, 0.85);
    c.beginPath();
    for (let x = -42; x <= 42; x += 10.5) { c.moveTo(x + 2, 30); c.arc(x, 30, 2, 0, TAU); }
    c.fill();

    // icing, dripping down the sides
    const f = 2.5, edge = 8;
    c.fillStyle = rgb(CREAM);
    c.beginPath();
    c.moveTo(-50, edge);
    c.lineTo(-50, 4);
    c.arcTo(-50, -2, -44, -2, 6);
    c.lineTo(44, -2);
    c.arcTo(50, -2, 50, 4, 6);
    c.lineTo(50, edge);
    for (const [x, w, len] of DRIPS) {
      const x1 = x + w / 2, x0 = x - w / 2;
      c.lineTo(x1 + f, edge);
      c.quadraticCurveTo(x1, edge, x1, edge + f);
      c.lineTo(x1, edge + len - w / 2);
      c.arc(x, edge + len - w / 2, w / 2, 0, Math.PI);
      c.lineTo(x0, edge + f);
      c.quadraticCurveTo(x0, edge, x0 - f, edge);
    }
    c.closePath();
    c.fill();

    // candles, in the ring colours
    const gap = 17;
    const xs = CANDLES.map((_, i) => (i - (CANDLES.length - 1) / 2) * gap);
    xs.forEach((x, i) => {
      c.fillStyle = rgb(CANDLES[i]);
      c.beginPath();
      rrect(c, x - 3, -24, 6, 23, [2, 2, 0, 0]);
      c.fill();
      c.save();
      c.clip();
      c.strokeStyle = rgb(CREAM, 0.5);
      c.lineWidth = 1.6;
      c.beginPath();
      for (let y = -26; y < 2; y += 6) { c.moveTo(x - 4, y + 4); c.lineTo(x + 4, y); }
      c.stroke();
      c.restore();
    });
    c.strokeStyle = rgb(PAL.sep);
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    c.beginPath();
    for (const x of xs) { c.moveTo(x, -24); c.lineTo(x, -28.5); }
    c.stroke();

    // flames: an amber glow, then the flame with a darker rim so it reads on cream,
    // each flickering on its own
    const grow = party ? 1.12 : 1;
    xs.forEach((x, i) => {
      const ph = i * 2.39;
      const f1 = Math.sin(sec * 6.1 + ph), f2 = Math.sin(sec * 9.7 + ph * 1.7), f3 = Math.sin(sec * 1.9 + ph * 0.6);
      const halo = c.createRadialGradient(x, -34, 0, x, -34, 18);
      halo.addColorStop(0, rgb([255, 168, 60], 0.42 + 0.06 * f1));
      halo.addColorStop(1, rgb([255, 168, 60], 0));
      c.fillStyle = halo;
      c.fillRect(x - 18, -52, 36, 36);

      c.save();
      c.translate(x, -26.5);
      c.rotate(0.07 * f3 + 0.025 * f2);
      c.scale(grow * (1 - 0.03 * f1), grow * (1 + 0.06 * f1 + 0.035 * f2));
      const h = 16;
      const g = c.createLinearGradient(0, 0, 0, -h);
      g.addColorStop(0, 'rgb(255, 226, 110)');
      g.addColorStop(0.45, 'rgb(255, 170, 48)');
      g.addColorStop(1, 'rgb(240, 92, 44)');
      c.fillStyle = g;
      c.beginPath();
      flamePath(c, h, 4.2);
      c.fill();
      c.strokeStyle = 'rgb(226, 92, 36)';
      c.lineWidth = 0.9;
      c.stroke();
      c.restore();
    });

    twinkle(c, sec, party, CAKE_STARS);
    c.restore();
  }

  const CROWN_TIPS = [[-54, -14], [-27, -28], [0, -38], [27, -28], [54, -14]];
  const CROWN_STARS = [[-68, -40, 7, 0.83, 0.3], [64, -46, 6, 0.67, 2.2], [74, 8, 5, 0.91, 4.1], [-74, 12, 5, 0.59, 5.3], [30, -68, 4.5, 0.74, 1.2]];

  function crownPath(c) {
    c.moveTo(-49, 14);
    c.lineTo(...CROWN_TIPS[0]);
    for (let i = 1; i < 5; i++) {
      c.lineTo((CROWN_TIPS[i - 1][0] + CROWN_TIPS[i][0]) / 2, 0);
      c.lineTo(...CROWN_TIPS[i]);
    }
    c.lineTo(49, 14);
    c.closePath();
  }
  function bandPath2(c) {
    c.moveTo(-51, 12);
    c.quadraticCurveTo(0, 19, 51, 12);
    c.lineTo(51, 30);
    c.quadraticCurveTo(0, 37, -51, 30);
    c.closePath();
  }

  function drawCrown(c, sec, party) {
    c.save();
    c.translate(CX, CY + 2);
    c.scale(1.05, 1.05);
    const gold = c.createLinearGradient(0, -40, 0, 34);
    gold.addColorStop(0, rgb(mix(GOLD, CREAM, 0.35)));
    gold.addColorStop(1, rgb(GOLD_DEEP));
    c.lineJoin = 'round';
    c.lineWidth = 5; // a stroke in the fill colour rounds off the points
    c.fillStyle = c.strokeStyle = gold;
    c.beginPath(); crownPath(c); c.fill(); c.stroke();

    const band = rgb(mix(GOLD_DEEP, [200, 140, 90], 0.25));
    c.fillStyle = c.strokeStyle = band;
    c.lineWidth = 3;
    c.beginPath(); bandPath2(c); c.fill(); c.stroke();

    // pearls on the points, jewels on the band
    for (const [x, y] of CROWN_TIPS) {
      const pg = c.createRadialGradient(x - 1.5, y - 5.5, 0.5, x, y - 4, 5.5);
      pg.addColorStop(0, '#fffaf0');
      pg.addColorStop(1, rgb(SOFT));
      c.fillStyle = pg;
      c.beginPath(); c.arc(x, y - 4, 5, 0, TAU); c.fill();
    }
    const gem = (x, y, rx, ry, col) => {
      c.fillStyle = rgb(col);
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255, 250, 240, 0.55)';
      c.beginPath(); c.ellipse(x - rx * 0.3, y - ry * 0.35, rx * 0.32, ry * 0.25, -0.5, 0, TAU); c.fill();
    };
    gem(0, 24.5, 7, 5.5, RINGS[0].color);
    gem(-27, 23, 4, 4, RINGS[3].color);
    gem(27, 23, 4, 4, RINGS[3].color);

    // now and then a soft gleam slides across the gold
    const T = 7, p = (sec % T) / 1.6;
    if (p < 1) {
      c.save();
      c.beginPath(); crownPath(c); bandPath2(c);
      c.clip();
      const x = -90 + easeInOutCubic(p) * 180;
      const sh = c.createLinearGradient(x - 22, 0, x + 22, 0);
      sh.addColorStop(0, 'rgba(255, 251, 240, 0)');
      sh.addColorStop(0.5, 'rgba(255, 251, 240, 0.4)');
      sh.addColorStop(1, 'rgba(255, 251, 240, 0)');
      c.fillStyle = sh;
      c.transform(1, 0, -0.35, 1, 0, 0);
      c.fillRect(x - 40, -50, 80, 100);
      c.restore();
    }

    twinkle(c, sec, party, CROWN_STARS);
    c.restore();
  }

  // ───────────── Particles ─────────────
  let sparks = [];
  let confetti = [];
  let confettiDue = 0;
  const CONFETTI_PER_SEC = 28;

  function sparkle(i, frac, n) {
    const ring = RINGS[i];
    const a = NORTH + TAU * frac;
    const x = CX + ring.r * Math.cos(a), y = CY + ring.r * Math.sin(a);
    for (let k = 0; k < n; k++) {
      const d = Math.random() * TAU, v = 0.3 + Math.random() * 1.5;
      sparks.push({
        x: x + Math.cos(d) * Math.random() * RING_W * 0.4, y: y + Math.sin(d) * Math.random() * RING_W * 0.4,
        vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: 1, decay: 0.006 + Math.random() * 0.01,
        r: 1.2 + Math.random() * 2.4, c: Math.random() < 0.35 ? ring.deep : ring.color,
      });
    }
    if (sparks.length > 500) sparks = sparks.slice(sparks.length - 500);
  }

  const CONFETTI_COLORS = RINGS.map((r) => r.color).concat([PAL.pop, PAL.lilac]);
  function addConfetti(x, y, vx, vy) {
    confetti.push({
      x, y, vx, vy, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.15,
      w: 9 + Math.random() * 8, h: 5 + Math.random() * 5, ph: Math.random() * TAU,
      css: rgb(CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)], 0.9),
    });
  }

  function drawParticles(c, dt, sec, party) {
    if (sparks.length) {
      const keep = [];
      for (const p of sparks) {
        p.vx *= Math.pow(0.97, dt); p.vy *= Math.pow(0.97, dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
        if (p.life <= 0) continue;
        keep.push(p);
        c.fillStyle = rgb(p.c, (p.life * 0.9).toFixed(3));
        c.beginPath(); c.arc(p.x, p.y, p.r * (0.4 + 0.6 * p.life), 0, TAU); c.fill();
      }
      sparks = keep;
    }

    if (party) {
      confettiDue += (CONFETTI_PER_SEC * dt) / 60;
      for (; confettiDue >= 1; confettiDue--) {
        addConfetti(-ox / scale + Math.random() * (vw / scale), -30, (Math.random() - 0.5) * 1.2, 1 + Math.random() * 1.6);
      }
    }
    if (confetti.length) {
      const keep = [];
      const bottom = (vh - oy) / scale + 40;
      for (const p of confetti) {
        p.vx *= Math.pow(0.985, dt);
        if (p.vy > 2.6) p.vy *= Math.pow(0.97, dt); else p.vy += 0.07 * dt;
        p.x += (p.vx + Math.sin(sec * 1.8 + p.ph) * 0.5) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y > bottom) continue;
        keep.push(p);
        // translate · rotate · squash (the flutter), straight into one matrix
        const [k, ex, ey] = baseT;
        const cos = Math.cos(p.rot), sin = Math.sin(p.rot), sy = Math.abs(Math.cos(sec * 2.6 + p.ph)) * 0.9 + 0.1;
        c.setTransform(k * cos, k * sin, -k * sin * sy, k * cos * sy, ex + k * p.x, ey + k * p.y);
        c.fillStyle = p.css;
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      c.setTransform(baseT[0], 0, 0, baseT[0], baseT[1], baseT[2]);
      confetti = keep.length > 400 ? keep.slice(keep.length - 400) : keep;
    }
  }

  // ───────────── Frame ─────────────
  // On the birthday the rings sing.
  const partyLabels = ['HAPPY BIRTHDAY', 'DEAR ' + NAME.toUpperCase(), 'HAPPY BIRTHDAY TO YOU', '', ''];
  const baseT = [1, 0, 0]; // stage → device pixels: scale, x offset, y offset
  let lastTs = 0, lastSleeps = null, wasParty = null, introAt = 0;

  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = lastTs ? Math.min(4, (ts - lastTs) / 16.667) : 1;
    lastTs = ts;
    const t0 = performance.now();
    try { step(ts, dt); } catch (e) { if (!frame.err) { frame.err = true; console.error(e); } }
    fpsTick(ts, performance.now() - t0);
  }

  function step(tn, dt) {
    updateDrift(tn);
    const st = countdown(now());
    const { counts, steps, party } = st;

    // ── ring targets
    for (let i = 0; i < 4; i++) {
      const a = anims[i];
      const key = party ? 'party' : counts[i];
      if (a.key === key) continue;
      const from = animValue(a, tn);
      const to = party ? 1 : counts[i] / steps[i];
      let dur = SWEEP_MS, ease = easeInOutCubic, delay = 0;
      if (a.key === null) { dur = INTRO_MS; ease = easeOutQuart; delay = STILL ? 0 : i * 110; }
      else if (party) { delay = STILL ? 0 : i * 160; }
      else if (typeof a.key === 'number' && a.key - counts[i] === 1) {
        dur = TICK_MS; ease = easeOutBack;
        if (SPEED === 1) {
          if (i === 0) sparkle(0, to, 60);        // midnight: one sleep fewer
          else if (i === 1) sparkle(1, to, 16);   // every hour
        }
      }
      Object.assign(a, { key, from, to, t0: tn + delay, dur, ease });
    }
    if (!introAt) introAt = tn;
    const fracs = anims.slice(0, 4).map((a) => animValue(a, tn));
    // the 1/100 ring changes faster than the screen refreshes: show it as is
    fracs.push(party ? 1 : counts[4] / 100);
    const innerAlpha = STILL ? 1 : Math.min(1, Math.max(0, (tn - introAt - 450) / 700));

    // ── party transitions
    if (party !== wasParty) {
      if (party && wasParty === false) {
        for (let i = 0; i < 220; i++) {
          const d = Math.random() * TAU, v = 3 + Math.random() * 9;
          addConfetti(CX, CY, Math.cos(d) * v, Math.sin(d) * v - 3);
        }
      }
      if (!party) confetti = [];
      el.countdown.hidden = party;
      el.party.hidden = !party;
      wasParty = party;
    }

    // ── canvas
    const c = ctx;
    const k = dpr * scale;
    baseT[0] = k;
    baseT[1] = dpr * Math.round(ox + driftX * scale);
    baseT[2] = dpr * Math.round(oy + driftY * scale);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.setTransform(k, 0, 0, k, baseT[1], baseT[2]);

    const sec = tn / 1000;
    for (const s of specks) {
      c.fillStyle = rgb(s.c, (s.a * (0.45 + 0.55 * Math.sin(sec * s.sp + s.ph))).toFixed(3));
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
    }

    for (let i = 0; i < 5; i++) {
      const ring = RINGS[i];
      c.globalAlpha = i === 4 ? innerAlpha : 1;
      drawTrack(c, ring);
      drawArc(c, ring, fracs[i], party ? NORTH + sec * 0.5 * (i % 2 ? -1 : 1) + i : null);
      const text = party ? partyLabels[i] : i === 4 ? ring.label : `${ring.label} · ${counts[i]}`;
      drawLabel(c, ring, text, fracs[i]);
    }
    c.globalAlpha = innerAlpha;
    if (CENTERPIECE === 'crown') drawCrown(c, sec, party);
    else drawCake(c, sec, party);
    c.globalAlpha = 1;
    drawParticles(c, dt, sec, party);

    // ── text panel
    if (!party) {
      const [d, h, m, s, cs] = counts;
      setText(el.dnum, String(d));
      setText(el.dword, d === 1 ? 'day' : 'days');
      setDigits(el.hh, h); setDigits(el.mm, m); setDigits(el.ss, s); setDigits(el.cc, cs);
      setText(el.snum, String(st.sleeps));
      setText(el.sword, st.sleeps === 1 ? 'sleep' : 'sleeps');
      if (st.sleeps !== lastSleeps) { lastSleeps = st.sleeps; renderDots(st.sleeps); }
    }
  }

  // Shrink the lines with the name in them until they fit the panel.
  function fitName() {
    for (const [sel, weight, max] of [['.title', 400, 58], ['.pname', 900, 210]]) {
      const node = document.querySelector(sel);
      ctx.font = `${weight} ${max}px 'Londrina Solid'`;
      node.style.fontSize = `${Math.min(max, Math.floor((max * 530) / ctx.measureText(node.textContent).width))}px`;
    }
  }

  // One dot per sleep, for the last two weeks.
  function renderDots(n) {
    el.dots.textContent = '';
    if (n < 1 || n > 14) return;
    const stops = RINGS.map((r) => r.color);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      const f = t * (stops.length - 1), j = Math.min(stops.length - 2, Math.floor(f));
      const dot = document.createElement('i');
      dot.style.background = rgb(mix(stops[j], stops[j + 1], f - j));
      el.dots.appendChild(dot);
    }
  }

  // ───────────── FPS meter (?fps=1) ─────────────
  const fpsEl = q.get('fps') ? Object.assign(document.createElement('div'), { id: 'fps' }) : null;
  if (fpsEl) document.body.appendChild(fpsEl);
  let fpsN = 0, fpsT = 0, worst = 0, prevTs = 0, work = 0;
  function fpsTick(ts, cost) {
    if (!fpsEl) return;
    if (prevTs) worst = Math.max(worst, ts - prevTs);
    prevTs = ts;
    fpsN++; work += cost;
    if (ts - fpsT >= 1000) {
      fpsEl.textContent = `${Math.round((fpsN * 1000) / (ts - fpsT))} fps · longest gap ${worst.toFixed(1)} ms · ` +
        `draw ${(work / fpsN).toFixed(2)} ms/frame · ${vw}×${vh} @${dpr}x`;
      window.__fps = fpsEl.textContent;
      fpsN = 0; fpsT = ts; worst = 0; work = 0;
    }
  }

  // ───────────── Full screen, screen-on, offline ─────────────
  let wakeLock = null;
  async function keepAwake() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => (wakeLock = null));
      }
    } catch (e) { /* not allowed here (e.g. not https); the screen may sleep */ }
  }
  document.addEventListener('visibilitychange', keepAwake);

  const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  const hint = $('hint');
  if (!standalone && document.documentElement.requestFullscreen) {
    hint.classList.add('show');
    setTimeout(() => hint.classList.remove('show'), 7000);
  }
  document.addEventListener('pointerup', () => {
    hint.classList.remove('show');
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
    keepAwake();
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // ───────────── Start ─────────────
  window.addEventListener('resize', layout);
  makeGrain();
  layout();
  keepAwake();
  const fontsReady = document.fonts
    ? Promise.race([Promise.all([document.fonts.load('500 18px Jost'), document.fonts.load("400 58px 'Londrina Solid'"), document.fonts.load("900 210px 'Londrina Solid'")]), new Promise((r) => setTimeout(r, 1500))])
    : Promise.resolve();
  fontsReady.then(() => { glyphCache.clear(); fitName(); requestAnimationFrame(frame); });
})();
