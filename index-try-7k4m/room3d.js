/* JEAME Index — SPIKE (throwaway experiment, 16 Dec 2026): a raw 3D room that guides the form.
   - Plain canvas 2D, no libraries, nothing downloaded or sent: everything runs on the phone.
   - Model = the numbers in the form (depth, width, ceiling, windows, direction) plus, if a LiDAR scan
     was imported, its floor outline and the openings found in its walls.
   - "Interpreting" the scan is plain geometry on the phone (no AI service): wall planes, then holes in them.
   Room frame used everywhere here: x along the window wall (0..W), y into the room (0..D, window wall at y = 0),
   z up from the floor (0..H). */
(function (root) {
  'use strict';
  const DEF_H = 2.7, DEF_SILL = 0.9;
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) && n > 0 ? n : null; };
  const num0 = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) && n >= 0 ? n : null; };
  const BEARING = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

  // ---------- Openings in the walls of a scan ----------
  // For each of the 4 walls: points close to the wall plane (≤ 12 cm) mark wall; cells with no wall points are
  // holes. A hole is only trusted if the scanner could see that spot: something standing 12 cm–1 m in front of it
  // (a wardrobe) means "hidden", not "open". Points beyond the wall (seen through glass) count for "open".
  function detectOpenings(mesh, r, samplePoints) {
    const F = r && r.frame; if (!F) return [];
    const P0 = mesh.positions, pos = F.unit === 1 ? P0 : P0.map(v => v * F.unit);
    const pts = samplePoints({ positions: pos, indices: mesh.indices }, 0.04, 400000);
    const rad = F.angle * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
    const C = 0.1, H = F.height, nz = Math.max(1, Math.round(H / C));
    const walls = [
      { id: 'y0', len: F.x1 - F.x0, along: (X) => X - F.x0, dist: (X, Y) => Y - F.y0 },
      { id: 'y1', len: F.x1 - F.x0, along: (X) => F.x1 - X, dist: (X, Y) => F.y1 - Y },
      { id: 'x0', len: F.y1 - F.y0, along: (X, Y) => F.y1 - Y, dist: (X) => X - F.x0 },
      { id: 'x1', len: F.y1 - F.y0, along: (X, Y) => Y - F.y0, dist: (X) => F.x1 - X },
    ].map(w => ({ ...w, na: Math.max(1, Math.round(w.len / C)), plane: null, front: null, beyond: null }));
    for (const w of walls) { const n = w.na * nz; w.plane = new Uint16Array(n); w.front = new Uint16Array(n); w.beyond = new Uint16Array(n); }
    const n = pts.length / 3;
    for (let i = 0; i < n; i++) {
      const a = pts[i * 3 + F.ua], b = pts[i * 3 + F.ub], z = (pts[i * 3 + F.up] - F.floor) * F.dir;
      if (z < 0 || z >= H) continue;
      const X = a * c + b * s, Y = -a * s + b * c, kz = Math.min(nz - 1, Math.floor(z / C));
      for (const w of walls) {
        const d = w.dist(X, Y); if (d < -60 || d > 1.0) continue;   // anything beyond the wall (the street through glass) counts
        const al = w.along(X, Y); if (al < 0 || al >= w.len) continue;
        const k = kz * w.na + Math.min(w.na - 1, Math.floor(al / C));
        if (d >= -0.12 && d <= 0.12) w.plane[k]++; else if (d > 0.12) w.front[k]++; else w.beyond[k]++;
      }
    }
    const out = [];
    for (const w of walls) {
      // 0 wall, 1 open, 2 hidden
      const st = new Uint8Array(w.na * nz);
      for (let k = 0; k < st.length; k++) st[k] = w.plane[k] ? 0 : (w.front[k] >= 2 && !w.beyond[k]) ? 2 : 1;
      const seen = new Uint8Array(st.length);
      for (let k0 = 0; k0 < st.length; k0++) {
        if (st[k0] !== 1 || seen[k0]) continue;
        const stack = [k0]; seen[k0] = 1; let a0 = 1e9, a1 = -1, z0 = 1e9, z1 = -1, cnt = 0, thru = 0;
        while (stack.length) {
          const k = stack.pop(), ka = k % w.na, kz = (k - ka) / w.na; cnt++; if (w.beyond[k]) thru++;
          if (ka < a0) a0 = ka; if (ka > a1) a1 = ka; if (kz < z0) z0 = kz; if (kz > z1) z1 = kz;
          for (const [da, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const aa = ka + da, zz = kz + dz; if (aa < 0 || zz < 0 || aa >= w.na || zz >= nz) continue;
            const kk = zz * w.na + aa; if (!seen[kk] && st[kk] === 1) { seen[kk] = 1; stack.push(kk); }
          }
        }
        const ww = (a1 - a0 + 1) * C, hh = (z1 - z0 + 1) * C, sill = z0 * C;
        // ignore the strip along the ceiling (scans often miss it), slivers and ragged gaps
        if (ww < 0.4 || hh < 0.5 || cnt < (a1 - a0 + 1) * (z1 - z0 + 1) * 0.6) continue;
        if (a0 === 0 && a1 === w.na - 1) continue;             // a whole band along the wall = scan gap, not an opening
        if (sill + hh > H - 0.05 && sill > 0.6) continue;      // gap under the ceiling only
        // the bottom 10-20 cm next to the floor is blurred by floor points: an opening that starts that low reaches the floor (a door)
        const kind = sill < 0.25 && hh + sill > 1.7 ? 'door' : 'window';
        const s2 = kind === 'door' ? 0 : sill, h2 = kind === 'door' ? hh + sill : hh;
        out.push({ wall: w.id, wallLen: Math.round(w.len * 100) / 100, a: Math.round(a0 * C * 100) / 100, w: Math.round(ww * 100) / 100,
          s: Math.round(s2 * 100) / 100, h: Math.round(h2 * 100) / 100, kind, seenThrough: thru > 0 });
      }
    }
    return out;
  }
  // which wall has the windows (most window area); null if none
  function windowWall(openings) {
    const area = {}; for (const o of openings) if (o.kind === 'window') area[o.wall] = (area[o.wall] || 0) + o.w * o.h;
    let best = null; for (const k in area) if (!best || area[k] > area[best]) best = k; return best;
  }
  // scan frame → room frame (window wall at y = 0)
  function wallDims(F, wall) {
    const dx = F.x1 - F.x0, dy = F.y1 - F.y0;
    return wall === 'y0' || wall === 'y1' ? { W: dx, D: dy } : { W: dy, D: dx };
  }
  // the scan's floor cells as room-frame rectangles (10 cm), for the outline drawn on the floor
  function floorCells(r, wall) {
    const p = r && r.plan; if (!p || !p.grid) return null;
    const G = p.w / p.gw, Gy = p.h / p.gh, out = [];
    for (let gy = 0; gy < p.gh; gy++) for (let gx = 0; gx < p.gw; gx++) {
      if (!p.grid[gy * p.gw + gx]) continue;
      const X = gx * G, Y = gy * Gy; let x, y, w = G, h = Gy;
      if (wall === 'y1') { x = p.w - X - G; y = p.h - Y - Gy; }
      else if (wall === 'x0') { x = p.h - Y - Gy; y = X; w = Gy; h = G; }
      else if (wall === 'x1') { x = Y; y = p.w - X - G; w = Gy; h = G; }
      else { x = X; y = Y; }
      out.push([x, y, w, h]);
    }
    return out;
  }
  // run-length text for saving the outline with the space (small)
  function packCells(cells, W, D) {
    if (!cells) return null;
    const g = 0.1, gw = Math.max(1, Math.round(W / g)), gh = Math.max(1, Math.round(D / g)), b = new Uint8Array(gw * gh);
    for (const [x, y] of cells) { const i = Math.min(gw - 1, Math.max(0, Math.round(x / g))), j = Math.min(gh - 1, Math.max(0, Math.round(y / g))); b[j * gw + i] = 1; }
    let s = '', cur = 0, run = 0; for (const v of b) { if (v === cur) run++; else { s += run + ','; cur = v; run = 1; } } s += run;
    if (s.length > 3999) return null;   // too detailed to keep: the model falls back to the rectangle
    return { gw, gh, g, rle: s };
  }
  function unpackCells(pk) {
    if (!pk || !pk.rle) return null; const out = []; let i = 0, v = 0;
    for (const t of pk.rle.split(',')) { const r = +t; for (let k = 0; k < r; k++, i++) if (v) out.push([(i % pk.gw) * pk.g, Math.floor(i / pk.gw) * pk.g, pk.g, pk.g]); v = 1 - v; }
    return out;
  }

  // ---------- The model from the form ----------
  function modelFromSpace(sp) {
    const room = sp.room || {}, m = { known: {} };
    const d = num(room.depth), w = num(room.width), h = num(room.ceil);
    m.known = { depth: d != null, width: w != null, ceil: h != null };
    m.W = w || 4; m.D = d || 4.5; m.H = h || DEF_H;
    m.areaTyped = num(room.area);
    m.windows = (sp.windows || []).map((x, i) => ({ i, w: num(x.w), h: num(x.h), s: num0(x.s), est: !!(sp.winEst || [])[i] }));
    m.dir = sp.dir || null;
    m.skyEl = sp.skyEl != null ? +sp.skyEl : null;
    const sc = sp.meta && sp.meta.scan3d;
    if (sc) { m.cells = unpackCells(sc.floor); m.openings = sc.openings || []; m.scanWall = sc.wall || null; m.doors = (sc.openings || []).filter(o => o.kind === 'door'); }
    m.checks = checks(m);
    return m;
  }
  // honest checks: things that look wrong in the numbers
  function checks(m) {
    const L = [];
    const ws = m.windows.filter(w => w.w);
    const sumW = ws.reduce((a, w) => a + w.w, 0);
    if (m.known.width && sumW > m.W + 0.01) L.push({ k: 'windows', t: `The windows add up to ${sumW.toFixed(2)} m, wider than the ${m.W.toFixed(2)} m wall. Are they all on this wall?` });
    for (const w of m.windows) {
      const s = w.s == null ? DEF_SILL : w.s;
      if (w.h && s + w.h > m.H + 0.01) L.push({ k: 'window:' + w.i, t: `Window ${w.i + 1} reaches ${(s + w.h).toFixed(2)} m, above the ${m.H.toFixed(2)} m ceiling.` });
      if (w.w && w.w > 4 && !m.known.width) L.push({ k: 'window:' + w.i, t: `Window ${w.i + 1} is ${w.w} m wide: is that in metres?` });
    }
    if (m.areaTyped && m.known.depth && m.known.width) {
      const rect = m.W * m.D;
      if (m.areaTyped > rect * 1.02) L.push({ k: 'area', t: `Floor area ${m.areaTyped} m² is more than depth × width (${rect.toFixed(1)} m²).` });
    }
    if (m.H < 2.2 || m.H > 6) L.push({ k: 'ceil', t: `Ceiling ${m.H} m looks unusual.` });
    return L;
  }

  // ---------- Renderer ----------
  const V = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  function css(name, fb) { try { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fb; } catch (e) { return fb; } }

  const NAMES = { width: 'Width', depth: 'Depth', ceil: 'Ceiling' };   // a size not typed yet shows its name, so the model says what to measure
  // Jeame in the model: 1.75 m tall, walks from where they are (never jumps to a new place) to show the size being typed
  const JEAME_M = 1.75, PACE = 1.5;
  function mount(host, opt) {
    opt = opt || {}; const was = opt.from || {};
    const cv = document.createElement('canvas'); cv.className = 'r3cv'; cv.setAttribute('role', 'img');
    host.appendChild(cv);
    const g = cv.getContext('2d');
    const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let model = null, focus = null, az = Math.PI + Math.sin(-1.2) * 0.6, el = 0.62, ph = -1.2, base = Math.PI, auto = !reduce && !was.held, drag = null, raf = 0, shown = null, last = 0, alive = true;
    if (was.az != null) { az = was.az; el = was.el; ph = was.ph; }
    const GD = opt.guide === false ? null : root.JEAMEGuide, who = GD && GD.performer('idle'), paint = GD && GD.sprite();
    let walk = null, side = 1, goalKey = '', leg = 0, face = 1, awake = 0;
    const clock = () => performance.now() / 1000;
    const spot = (w, q) => { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), k = L ? Math.max(0, Math.min(1, (q - w.t) * PACE / L)) : 1; return { x: w.a[0] + (w.b[0] - w.a[0]) * k, y: w.a[1] + (w.b[1] - w.a[1]) * k, gone: L * k, left: L * (1 - k) }; };
    // where to stand and what to do for the focused size; depth and width are walked up and down
    function plan() {
      const W = model.W, D = model.D, m = 0.35, x = v => Math.max(m, Math.min(W - m, v)), y = v => Math.max(m, Math.min(D - m, v));
      if (focus === 'depth') return { p: [[x(W * 0.72), y(0)], [x(W * 0.72), y(D)]], act: 'idle' };
      if (focus === 'width') return { p: [[x(0), y(0.8)], [x(W), y(0.8)]], act: 'idle' };
      if (focus === 'area') return { p: [[x(0), y(D)], [x(W), y(0)]], act: 'idle' };
      if (focus === 'ceil') return { p: [[x(W * 0.6), y(D * 0.5)]], act: 'reach' };
      if (focus && focus.startsWith('window:')) { const wn = lastPlaced.find(q => 'window:' + q.i === focus); const c = wn ? wn.x + (wn.sw || wn.w) : W * 0.7; return { p: [[x(c + 0.45 > W - m ? (wn ? wn.x : W * 0.3) - 0.45 : c + 0.45), y(0.55)]], act: 'point', look: [wn ? wn.x + (wn.sw || wn.w) / 2 : W / 2, 0] }; }
      return { p: [[x(W * 0.64), y(D * 0.48)]], act: 'idle' };
    }
    let lastPlaced = [], look = null;
    function direct(t) {
      if (!walk) { const s = was.at || plan().p[0]; walk = { a: s, b: s, t: t - 9 }; }
      const pl = plan(), key = (focus || '') + '|' + pl.p.map(q => q.map(v => v.toFixed(1)).join()).join(';'), s = spot(walk, t);
      if (key !== goalKey) { goalKey = key; leg = 0; walk = { a: [s.x, s.y], b: pl.p[0], t }; look = pl.look || null; who.to('idle', t); awake = t + 8; }
      else if (s.left === 0) {
        if (pl.p.length > 1 && !reduce) { leg++; walk = { a: [s.x, s.y], b: pl.p[leg % 2], t: t + 0.4 }; }
        else who.to(pl.act, t);
      }
      if (reduce) { walk = { a: pl.p[pl.p.length - 1], b: pl.p[pl.p.length - 1], t: t - 9 }; who.to(pl.act, t - 9); }
      return spot(walk, t);
    }
    // smooth changes: the drawn sizes ease towards the typed ones
    const ease = (a, b, k) => a + (b - a) * k;

    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, az, el }; auto = false; cv.setPointerCapture(e.pointerId); });
    // turns all the way round, and tilts from eye level to straight above (a floor plan). Two taps bring the start view back.
    cv.addEventListener('pointermove', e => { if (!drag) return; az = drag.az + (e.clientX - drag.x) * 0.012; el = Math.max(0.04, Math.min(1.5, drag.el + (e.clientY - drag.y) * 0.01)); if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true; kick(); });
    let tapT = -9;
    cv.addEventListener('pointerup', () => { if (drag && !drag.moved) { const t = clock(); if (t - tapT < 0.35) { az = Math.PI + Math.sin(-1.2) * 0.6; el = 0.62; tapT = -9; kick(); } else tapT = t; } drag = null; });
    cv.addEventListener('pointercancel', () => { drag = null; });

    let swayTill = clock() + 14;
    function kick() { if (!raf && alive) raf = requestAnimationFrame(frame); }
    function frame(t) {
      raf = 0; if (!alive || !model) return;
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
      if (auto && clock() < swayTill) { ph += dt * 0.35; az = base + Math.sin(ph) * 0.6; }   // sway in front of the window wall (seen from inside the room), never behind it
      const k = reduce ? 1 : Math.min(1, dt * 8);
      if (!shown) shown = { W: model.W, D: model.D, H: model.H };
      shown.W = ease(shown.W, model.W, k); shown.D = ease(shown.D, model.D, k); shown.H = ease(shown.H, model.H, k);
      draw(t / 1000);
      const settling = Math.abs(shown.W - model.W) + Math.abs(shown.D - model.D) + Math.abs(shown.H - model.H) > 0.002;
      const moving = GD && !reduce && walk && (spot(walk, clock()).left > 0 || clock() < awake);
      if ((auto && clock() < swayTill) || settling || (focus && !reduce) || moving) kick(); else last = 0;   // rests when nothing happens, to spare the battery
    }

    function draw(time) {
      const dpr = Math.min(2, root.devicePixelRatio || 1), cw = cv.clientWidth || 320, ch = cv.clientHeight || 220;
      if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
      const ink = css('--ink', '#0A0A0A'), muted = css('--muted', '#8A877F'), paper = css('--card', '#FFFFFF'), acc = css('--c-light', '#E8A33D');
      const { W, D, H } = shown, m = model;
      const T = [W / 2, D / 2, H / 2], R = Math.hypot(W, D, H) * 1.8;
      const C = [T[0] + R * Math.cos(el) * Math.sin(az), T[1] - R * Math.cos(el) * Math.cos(az), T[2] + R * Math.sin(el)];
      const f = V.norm(V.sub(T, C)), rt = V.norm(V.cross(f, [0, 0, 1])), up = V.cross(rt, f);
      // fit to the panel: project the room and its dimension lines, then scale and centre them (no clipping at any angle)
      const raw = p => { const v = V.sub(p, C), z = V.dot(v, f); return [V.dot(v, rt) / z, -V.dot(v, up) / z, z]; };
      const o0 = 0.45, box = [[-o0, -o0, 0], [W + o0, -o0, 0], [W + o0, D + o0, 0], [-o0, D + o0, 0], [0, 0, H], [W, 0, H], [W + o0, D, H], [0, D, H]].map(raw);
      const bx0 = Math.min(...box.map(q => q[0])), bx1 = Math.max(...box.map(q => q[0])), by0 = Math.min(...box.map(q => q[1])), by1 = Math.max(...box.map(q => q[1]));
      const pad = 9, foc = Math.min((cw - 2 * pad) / (bx1 - bx0), (ch - 2 * pad) / (by1 - by0));
      const ox = cw / 2 - (bx0 + bx1) / 2 * foc, oy = ch / 2 - (by0 + by1) / 2 * foc;
      const P = p => { const q = raw(p); return [ox + q[0] * foc, oy + q[1] * foc, q[2]]; };
      const poly = (pts, fill, stroke, lw, dash) => { const q = pts.map(P); g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
        if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.setLineDash(dash || []); g.lineWidth = lw || 1; g.strokeStyle = stroke; g.stroke(); g.setLineDash([]); } };
      const line = (a, b, stroke, lw, dash) => { const p = P(a), q = P(b); g.setLineDash(dash || []); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.lineWidth = lw || 1; g.strokeStyle = stroke; g.stroke(); g.setLineDash([]); };
      const used = [];
      const label = (p3, txt, col, bold) => { const p = P(p3); g.font = `${bold ? 700 : 500} 12px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        // labels never sit on each other: a taken place moves the label up or down, and it always stays inside the panel
        const hw = g.measureText(txt).width / 2 + 3, x = Math.max(hw, Math.min(cw - hw, p[0])); let y = Math.max(9, Math.min(ch - 9, p[1]));
        const hit = yy => used.some(u => Math.abs(u[0] - x) < u[2] + hw && Math.abs(u[1] - yy) < 15);
        for (const d of [0, 15, -15, 30, -30, 45, -45]) { const yy = p[1] + d; if (yy > 8 && yy < ch - 8 && !hit(yy)) { y = yy; break; } }
        used.push([x, y, hw]);
        g.lineWidth = 4; g.strokeStyle = paper; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); };
      const pulse = 0.55 + 0.45 * Math.sin(time * 4);
      const isF = k => focus && (focus === k || focus.startsWith(k + ':'));

      // floor: the scan outline if there is one, else the rectangle
      poly([[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]], m.cells ? 'rgba(0,0,0,0.03)' : 'rgba(0,0,0,0.06)', muted, 1, m.cells ? [3, 3] : null);
      if (m.cells) { const sx = W / m.W, sy = D / m.D; for (const [x, y, w, h] of m.cells) poly([[x * sx, y * sy, 0], [(x + w) * sx, y * sy, 0], [(x + w) * sx, (y + h) * sy, 0], [x * sx, (y + h) * sy, 0]], 'rgba(10,10,10,0.10)'); }

      // window layout on the window wall: typed sizes, spaced evenly (or where the scan found them)
      const wins = m.windows.filter(w => w.w && w.h);
      const scanW = (m.openings || []).filter(o => o.wall === m.scanWall && o.kind === 'window');
      let placed = [];
      if (scanW.length === wins.length && scanW.length) placed = wins.map((w, j) => ({ ...w, x: scanW[j].a * W / (scanW[j].wallLen || W) }));
      else { const sum = wins.reduce((a, w) => a + w.w, 0), sc = sum > W ? W / sum * 0.98 : 1, gap = Math.max(0, (W - sum * sc) / (wins.length + 1)); let x = gap;
        placed = wins.map(w => { const o = { ...w, x, sw: w.w * sc }; x += w.w * sc + gap; return o; }); }

      lastPlaced = placed;

      // sun patch on the floor: noon around the equinox in Milan (~44°), only for windows facing the sun's side
      const b = m.dir && BEARING[m.dir] != null ? BEARING[m.dir] : null;
      if (b != null && !['N', 'NE', 'NW'].includes(m.dir)) {
        const tanE = Math.tan(44 * Math.PI / 180), skew = Math.sin((b - 180) * Math.PI / 180) * 0.6;
        for (const w of placed) { const s = w.s == null ? DEF_SILL : w.s, ww = w.sw || w.w, y1 = Math.min(D, s / tanE), y2 = Math.min(D, (s + w.h) / tanE);
          if (y1 >= D) continue; const x1 = w.x + skew * y1, x2 = w.x + skew * y2;
          poly([[x1, y1, 0.002], [x1 + ww, y1, 0.002], [x2 + ww, y2, 0.002], [x2, y2, 0.002]], 'rgba(255,196,64,0.28)'); }
      }

      // walls: the ones behind the room are solid, the ones in front are outlines (a dollhouse cut-away)
      const walls = [
        { id: 'win', n: [0, 1, 0], q: [[0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H]], o: [W / 2, 0, H / 2] },
        { id: 'back', n: [0, -1, 0], q: [[0, D, 0], [W, D, 0], [W, D, H], [0, D, H]], o: [W / 2, D, H / 2] },
        { id: 'left', n: [1, 0, 0], q: [[0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H]], o: [0, D / 2, H / 2] },
        { id: 'right', n: [-1, 0, 0], q: [[W, 0, 0], [W, D, 0], [W, D, H], [W, 0, H]], o: [W, D / 2, H / 2] },
      ].map(w => ({ ...w, behind: V.dot(w.n, V.sub(C, w.o)) > 0, dist: V.dot(V.sub(w.o, C), f) })).sort((a, b) => b.dist - a.dist);
      const winRects = w => { const s = w.s == null ? DEF_SILL : w.s, ww = w.sw || w.w; return [[w.x, 0, s], [w.x + ww, 0, s], [w.x + ww, 0, s + w.h], [w.x, 0, s + w.h]]; };
      let hint = false;
      for (const w of walls) {
        if (w.behind) poly(w.q, w.id === 'win' ? 'rgba(255,255,255,0.92)' : 'rgba(246,244,239,0.95)', muted, 1);
        if (w.id === 'win') for (const wn of placed) {
          const f1 = isF('window:' + wn.i);
          poly(winRects(wn), w.behind ? 'rgba(150,200,235,0.55)' : 'rgba(150,200,235,0.18)', f1 ? acc : ink, f1 ? 2 + pulse * 2 : 1.4, wn.est ? [4, 3] : null);
        }
        // no window typed yet: a dashed one marks the window wall
        if (w.id === 'win' && !placed.length) { poly([[W * 0.3, 0, H * 0.33], [W * 0.7, 0, H * 0.33], [W * 0.7, 0, H * 0.8], [W * 0.3, 0, H * 0.8]], w.behind ? 'rgba(150,200,235,0.25)' : null, muted, 1.2, [4, 4]); hint = w.behind; }
        if (w.id === 'back' && m.doors && m.scanWall) { /* doors are shown in the list, not drawn: their wall is uncertain */ }
      }
      for (const w of walls) if (!w.behind) poly(w.q, null, 'rgba(10,10,10,0.35)', 1, [2, 4]);

      // dimension lines: focused one highlighted; unknown values dashed with "?"
      const dim = (a, b, txtPos, key, val, known) => { const fk = isF(key); line(a, b, fk ? acc : (known ? ink : muted), fk ? 2.5 + pulse : 1.2, known ? null : [4, 4]);
        label(txtPos, known ? `${val.toFixed(2)} m` : NAMES[key], fk ? acc : (known ? ink : muted), fk); };
      const o = 0.28;
      dim([0, -o, 0], [W, -o, 0], [W / 2, -o - 0.25, 0], 'width', m.W, m.known.width);
      dim([W + o, 0, 0], [W + o, D, 0], [W + o + 0.3, D / 2, 0], 'depth', m.D, m.known.depth);
      dim([W + o, D, 0], [W + o, D, H], [W + o + 0.35, D, H / 2], 'ceil', m.H, m.known.ceil);
      if (isF('area')) poly([[0, 0, 0.004], [W, 0, 0.004], [W, D, 0.004], [0, D, 0.004]], `rgba(232,163,61,${0.15 + 0.15 * pulse})`);
      if (hint) label([W / 2, 0, H * 0.565], 'Window', muted);
      // window sizes, for the focused window
      for (const wn of placed) if (isF('window:' + wn.i)) { const s = wn.s == null ? DEF_SILL : wn.s, ww = wn.sw || wn.w;
        label([wn.x + ww / 2, -0.05, s + wn.h + 0.15], `${wn.w.toFixed(2)} × ${wn.h.toFixed(2)} m`, acc, true);
        line([wn.x + ww / 2, -0.02, 0], [wn.x + ww / 2, -0.02, s], acc, 1.5, [3, 3]); label([wn.x + ww / 2 + 0.25, -0.05, s / 2], `${s.toFixed(2)}`, acc, true); }

      // Jeame last, so no line or label cuts through the drawing
      if (GD) {
        const t = clock(), s = direct(t), w0 = walk, foot = P([s.x, s.y, 0]), top = P([s.x, s.y, JEAME_M]), sx = p => P([p[0], p[1], 0])[0];
        if (s.left > 0) { const d = sx(w0.b) - sx(w0.a); if (Math.abs(d) > 4) face = d > 0 ? 1 : -1; } else if (look) face = sx(look) > foot[0] ? 1 : -1;
        const U = JEAME_M / GD.TALL, pose = q => { const z = spot(w0, q), k = Math.max(0, Math.min(1, z.left / 0.25, z.gone / 0.2 + 0.2)); const p = who.pose(q);
          return z.left > 0 ? root.JeamePerson.mix(p, Object.assign({}, root.JeamePerson.REST, root.JeamePerson.stroll(z.gone / U, 64, 1)), k) : p; };
        paint(g, foot[0], foot[1], Math.max(24, foot[1] - top[1]), pose, t, face, ink);
      }

      // compass: the window wall faces m.dir; north arrow on the floor
      if (b != null) {
        const a = (0 - b) * Math.PI / 180, nx = -Math.sin(a), ny = -Math.cos(a), cx = W * 0.12 + 0.3, cy = D * 0.85;
        line([cx, cy, 0.01], [cx + nx * 0.55, cy + ny * 0.55, 0.01], isF('dir') ? acc : ink, isF('dir') ? 3 : 1.6);
        label([cx + nx * 0.8, cy + ny * 0.8, 0.01], 'N', isF('dir') ? acc : ink, true);
      }
    }

    return {
      update(m, fk) { model = m; if (fk !== undefined) focus = fk; cv.setAttribute('aria-label', describe(m)); awake = clock() + 4; kick(); },
      focus(fk) { focus = fk; awake = clock() + 8; kick(); },
      // so a redrawn step continues where this one was
      where() { const s = walk ? spot(walk, clock()) : null; return { az, el, ph, held: !auto, at: s ? [s.x, s.y] : null }; },
      play(on) { auto = !!on && !reduce; kick(); },
      destroy() { alive = false; if (raf) cancelAnimationFrame(raf); cv.remove(); },
    };
  }
  function describe(m) {
    return `Room model: ${m.known.width ? m.W.toFixed(2) : 'width unknown'} by ${m.known.depth ? m.D.toFixed(2) : 'depth unknown'} metres, ceiling ${m.H.toFixed(2)} m, ${m.windows.filter(w => w.w && w.h).length} window(s) on the window wall.`;
  }

  root.JEAMERoom3D = { detectOpenings, windowWall, wallDims, floorCells, packCells, unpackCells, modelFromSpace, checks, mount, BEARING };
})(typeof window !== 'undefined' ? window : globalThis);
