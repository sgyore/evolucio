// Adatbetöltés és a térképi rajzolás közös részei (földgömb-textúra és lapos térkép).
'use strict';

// ---------- betöltés: az adatfájlok <script>-ként töltődnek, így szerver nélkül is működik
const _scripts = {};
function loadScript(src) {
  if (_scripts[src]) return _scripts[src];
  _scripts[src] = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => { s.remove(); resolve(); };
    s.onerror = () => { s.remove(); delete _scripts[src]; reject(new Error('Nem tölthető be: ' + src)); };
    document.head.appendChild(s);
  });
  return _scripts[src];
}
function stepName(t) { return 't' + String(t).padStart(3, '0'); }
function ensureLand(t) { return PALEO.land[t] ? Promise.resolve() : loadScript('data/land/' + stepName(t) + '.js'); }
function ensureBorders(t) {
  if (PALEO.borders[t]) return Promise.resolve();
  // a mai (t=0) állapot kell az összehasonlításhoz, ezért azt töltjük be először
  const first = PALEO.bordersRaw0 ? Promise.resolve() : loadScript('data/borders/t000.js');
  return first.then(() => PALEO.borders[t] ? null : loadScript('data/borders/' + stepName(t) + '.js'));
}
function ensureFossilIndex() { return PALEO.fossilIndex ? Promise.resolve() : loadScript('data/fossils/index.js'); }
function ensureFossils(t) {
  return ensureFossilIndex().then(() => {
    const e = PALEO.fossilIndex[t];
    if (!e || PALEO.fossils[t]) return;
    return loadScript('data/fossils/' + e[0] + '.js');
  });
}
function snapStep(age) { return Math.max(0, Math.min(MAX_AGE, Math.round(age / STEP) * STEP)); }

// ---------- geometria-előkészítés
function _norm180(d) { while (d > 180) d -= 360; while (d < -180) d += 360; return d; }

// Egy gyűrű "kiterítése": a dátumvonalon átnyúló alakzatok folytonosak lesznek, a sarkot körülölelők lezárulnak a sarkon át.
function _unwrapRing(c) {
  const n = c.length;
  if (n < 3) return null;
  const out = new Float32Array(n * 2 + 4);
  let k = 0, prevRaw = c[0][0], prev = c[0][0], latSum = c[0][1];
  out[k++] = prev; out[k++] = c[0][1];
  for (let i = 1; i < n; i++) {
    const x = c[i][0];
    prev = prev + _norm180(x - prevRaw); prevRaw = x;
    out[k++] = prev; out[k++] = c[i][1]; latSum += c[i][1];
  }
  const first = out[0], last = out[k - 2];
  if (Math.abs(last - first) > 180) {           // sarkot körülölelő gyűrű
    const pole = latSum / n >= 0 ? 90 : -90;
    out[k++] = last; out[k++] = pole; out[k++] = first; out[k++] = pole;
  }
  const ring = out.subarray(0, k);
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < k; i += 2) { if (ring[i] < minX) minX = ring[i]; if (ring[i] > maxX) maxX = ring[i]; }
  const mid = (minX + maxX) / 2;
  const shift = mid > 180 ? -360 : mid < -180 ? 360 : 0;
  if (shift) for (let i = 0; i < k; i += 2) ring[i] += shift;
  return { ring, minX: minX + shift, maxX: maxX + shift };
}

function PALEO_prepLand(gj) {
  const polys = [];
  for (const f of gj.features) {
    const g = f.geometry; if (!g) continue;
    const list = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of list) {
      const rings = []; let minX = Infinity, maxX = -Infinity;
      for (const r of p) {
        const u = _unwrapRing(r); if (!u) continue;
        rings.push(u.ring); minX = Math.min(minX, u.minX); maxX = Math.max(maxX, u.maxX);
      }
      if (!rings.length) continue;
      const offsets = [0]; if (minX < -180) offsets.push(360); if (maxX > 180) offsets.push(-360);
      polys.push({ rings, offsets });
    }
  }
  return polys;
}

// Határvonalak: törésekkel (null = a pont abban a korban nem létezett; nagy ugrás = lemezhatár vagy dátumvonal)
// Egy szakasz akkor szakad el, ha visszamozgatva sokkal hosszabb lett, mint ma (a két végpontja más-más lemezen van).
function _segLen(x1, y1, x2, y2) {
  const dx = _norm180(x2 - x1) * Math.cos((y1 + y2) * Math.PI / 360);
  return Math.hypot(dx, y2 - y1);
}
function PALEO_prepBorders(t, a) {
  if (t === 0) PALEO.bordersRaw0 = a;
  const raw0 = PALEO.bordersRaw0;
  const lines = [];
  a.forEach(([hu, pts], ri) => {
    const orig = raw0 && raw0[ri] ? raw0[ri][1] : null;
    let cur = [];
    const flush = () => { if (cur.length >= 4) lines.push({ hu: !!hu, pts: Float32Array.from(cur) }); cur = []; };
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i], y = pts[i + 1];
      if (x === null || y === null) { flush(); continue; }
      if (cur.length) {
        const px = pts[i - 2], py = pts[i - 1];
        const d = _segLen(px, py, x, y);
        const d0 = orig ? _segLen(orig[i - 2], orig[i - 1], orig[i], orig[i + 1]) : 20;
        if (Math.abs(x - px) > 180 || d > d0 * 1.3 + 0.8) flush();
      }
      cur.push(x, y);
    }
    flush();
  });
  return lines;
}

// ---------- rajzolás egyenközű (plate carrée) vászonra
const COL = {
  ocean: '#1c5290',
  shelf1: 'rgba(78,150,198,0.55)',
  shelf2: 'rgba(120,186,214,0.55)',
  coast: 'rgba(64,56,34,0.55)',
  border: 'rgba(255,255,255,0.6)',
  hu: 'rgba(255,58,48,0.95)',
};

let _landPattern = null;
function landPattern(ctx) {
  if (_landPattern) return _landPattern;
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = '#7f8b4e'; g.fillRect(0, 0, s, s);
  const tones = ['#6c7f43', '#8f8a57', '#9c8c5d', '#5f7740', '#87905a', '#a39467'];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    const x = rnd() * s, y = rnd() * s, r = 2 + rnd() * 14;
    g.globalAlpha = 0.18 + rnd() * 0.22; g.fillStyle = tones[(rnd() * tones.length) | 0];
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 6.2832); g.fill(); }
  }
  _landPattern = ctx.createPattern(c, 'repeat');
  return _landPattern;
}

function _pathPoly(ctx, poly, off, W, H) {
  const sx = W / 360, sy = H / 180;
  for (const r of poly.rings) {
    ctx.moveTo((r[0] + off + 180) * sx, (90 - r[1]) * sy);
    for (let i = 2; i < r.length; i += 2) ctx.lineTo((r[i] + off + 180) * sx, (90 - r[i + 1]) * sy);
    ctx.closePath();
  }
}

function drawLand(ctx, polys, W, H) {
  ctx.lineJoin = 'round';
  // sekély talapzat a partok mentén (két halvány, széles vonal)
  for (const [col, w] of [[COL.shelf1, W / 420], [COL.shelf2, W / 1100]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    for (const p of polys) for (const off of p.offsets) { ctx.beginPath(); _pathPoly(ctx, p, off, W, H); ctx.stroke(); }
  }
  // kitöltés + azonos mintázatú vékony körvonal, hogy a szomszédos lemezdarabok között ne látszódjon varrat
  ctx.fillStyle = landPattern(ctx);
  ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1.5, W / 2000);
  for (const p of polys) for (const off of p.offsets) {
    ctx.beginPath(); _pathPoly(ctx, p, off, W, H); ctx.fill('evenodd'); ctx.stroke();
  }
}

function drawBorderLines(ctx, lines, W, H, opts) {
  const sx = W / 360, sy = H / 180;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const pass of [false, true]) {          // előbb a többi ország, utána Magyarország
    ctx.strokeStyle = pass ? COL.hu : (opts.color || COL.border);
    ctx.lineWidth = pass ? Math.max(2, W / 1300) : Math.max(1, W / 3200);
    ctx.beginPath();
    for (const l of lines) {
      if (l.hu !== pass) continue;
      const p = l.pts;
      ctx.moveTo((p[0] + 180) * sx, (90 - p[1]) * sy);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo((p[i] + 180) * sx, (90 - p[i + 1]) * sy);
    }
    ctx.stroke();
  }
}

function drawOutline(ctx, polys, W, H) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, W / 2600);
  ctx.setLineDash([W / 700, W / 900]);
  for (const p of polys) for (const off of p.offsets) { ctx.beginPath(); _pathPoly(ctx, p, off, W, H); ctx.stroke(); }
  ctx.restore();
}

// Egy időlépés teljes képe (óceán + szárazföld + opcionális mai kontúrok)
function renderStepCanvas(t, W, overlay) {
  const H = W / 2, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = COL.ocean; ctx.fillRect(0, 0, W, H);
  drawLand(ctx, PALEO.land[t], W, H);
  if (overlay === 'moved' && PALEO.borders[t]) drawBorderLines(ctx, PALEO.borders[t], W, H, {});
  if (overlay === 'fixed' && PALEO.land[0]) {
    drawOutline(ctx, PALEO.land[0], W, H);
    if (PALEO.borders[0]) drawBorderLines(ctx, PALEO.borders[0].filter(l => l.hu), W, H, {});
  }
  return c;
}

function overlayNeeds(t, overlay) {
  const p = [ensureLand(t)];
  if (overlay === 'moved') p.push(ensureBorders(t).catch(() => {}));
  if (overlay === 'fixed') { p.push(ensureLand(0)); p.push(ensureBorders(0).catch(() => {})); }
  return Promise.all(p);
}
