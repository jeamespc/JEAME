/* JEAME Index — skyline from the camera, picture checks and picture privacy (dev team, Dev report 2).
   Pure functions over plain pixel arrays and numbers: no DOM, no network, so the app and the Deno tests share them.

   How the skyline works
   1. The person stands at the window and sweeps the phone slowly across the view, upright, rooftops in the frame.
   2. Each analysed frame (a small copy, ~96 px wide) is scanned column by column from the top: the sky/obstruction
      boundary is the first row where the pixels stop looking like this frame's sky (brightness, hue, local gradient).
   3. A boundary row becomes an elevation angle with the camera's pitch (from DeviceOrientation beta/gamma) and its
      vertical field of view (pinhole model): el = pitch + atan((0.5 − row/H) · 2 · tan(vfov/2)).
   4. Each column also has a compass heading (camera heading + its horizontal offset in the frame). Elevations are
      put in 36 bins of 10° (bin k covers k·10 − 5 … k·10 + 5, so bin 0 wraps 355°–5°). Each bin keeps the median.
   5. The value the score uses (skyEl) is the mean of the bins within ±30° of the window's direction, or of all
      measured bins when the direction is unknown. Only the 36 numbers are saved, never the pictures.
   Assumption (documented in Dev report 2): with no calibration the camera's LONG side spans 65°, the short side follows
   from the frame's aspect ratio (iPhone main camera ≈ 26 mm equivalent: 67° long side on a 4:3 frame). A one-minute
   calibration in the app (a level edge, two taps) replaces it. */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DEFAULT_LONG_FOV = 65;

  // ---------- Camera geometry ----------
  // Field of view of the frame's vertical and horizontal sides, from the long-side FOV and the frame size.
  function fovs(w, h, longFov = DEFAULT_LONG_FOV) {
    const L = Math.max(w, h), S = Math.min(w, h);
    const tl = Math.tan(longFov / 2 * D2R), short = 2 * Math.atan(tl * S / L) * R2D;
    return h >= w ? { v: longFov, h: short } : { v: short, h: longFov };
  }
  // The back camera's elevation above the horizon (degrees) from DeviceOrientation beta and gamma (W3C Z-X'-Y'').
  // The camera looks along the device's −Z axis; its world-up component is −cos β · cos γ.
  // Upright portrait (β 90, γ 0) → 0°; tipped back to β 120 → 30°. Same formula in landscape.
  function pitchOf(beta, gamma) {
    if (beta == null || gamma == null || !isFinite(beta) || !isFinite(gamma)) return null;
    return Math.asin(clamp(-Math.cos(beta * D2R) * Math.cos(gamma * D2R), -1, 1)) * R2D;
  }
  // How far the picture is rolled (degrees; 0 = horizon level on screen). angle = screen.orientation.angle
  // (0 portrait, 90 or 270 landscape). Screen "right" in device axes is cos·X − sin·Y; its world-up part is the roll.
  function rollOf(beta, gamma, angle = 0) {
    if (beta == null || gamma == null) return null;
    const b = beta * D2R, g = gamma * D2R, a = (angle || 0) * D2R;
    const xz = -Math.cos(b) * Math.sin(g), yz = Math.sin(b);   // world-up part of the device X and Y axes
    const rightZ = Math.cos(a) * xz - Math.sin(a) * yz;
    return Math.asin(clamp(rightZ, -1, 1)) * R2D;
  }
  // Compass heading of the camera from an ABSOLUTE alpha (Android deviceorientationabsolute). World x = east,
  // y = north; the camera's horizontal direction is −(R · e_z). Returns null when the phone points straight up/down.
  function cameraHeading(alpha, beta, gamma) {
    if ([alpha, beta, gamma].some(v => v == null || !isFinite(v))) return null;
    const a = alpha * D2R, b = beta * D2R, g = gamma * D2R;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    const x = -(ca * sg + sa * sb * cg), y = -(sa * sg - ca * sb * cg);
    if (Math.hypot(x, y) < 0.15) return null;
    return (Math.atan2(x, y) * R2D + 360) % 360;
  }
  // Elevation of a row (0 = top edge, H = bottom edge), pinhole camera.
  function rowElevation(row, H, pitch, vfov) { return pitch + Math.atan((0.5 - row / H) * 2 * Math.tan(vfov / 2 * D2R)) * R2D; }
  // Heading offset of a column (pinhole camera).
  function colOffset(col, W, hfov) { return Math.atan(((col + 0.5) / W - 0.5) * 2 * Math.tan(hfov / 2 * D2R)) * R2D; }
  // Calibration: a level edge sits on the middle line at pitch A; tilt until it touches a row at fraction r (0 top … 1 bottom),
  // pitch B. Then tan(vfov/2) = tan(A − B) / ((0.5 − r) · 2). Returns the vertical FOV in degrees, or null.
  function vfovFromCalibration(pitchA, pitchB, r) {
    const k = (0.5 - r) * 2; if (!isFinite(pitchA) || !isFinite(pitchB) || Math.abs(k) < 0.2) return null;
    const t = Math.tan((pitchA - pitchB) * D2R) / k; if (!(t > 0)) return null;
    const v = 2 * Math.atan(t) * R2D; return v > 20 && v < 120 ? v : null;
  }

  // ---------- Pixels ----------
  function hsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, s = mx ? d / mx : 0;
    let h = 0; if (d) h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4); if (h < 0) h += 360;
    return [h, s, mx];
  }
  function grey(px, W, H) { const g = new Float32Array(W * H); for (let i = 0; i < W * H; i++) g[i] = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]; return g; }

  // ---------- Sky segmentation: one boundary row per column ----------
  // Returns { rows: Int16Array (boundary row per column; 0 = no sky at the top, H = sky to the bottom),
  //           skyFrac, ref } . ref = the frame's sky colour (median of the bright, smooth pixels in the top fifth).
  function segment(px, W, H) {
    const G = grey(px, W, H);
    const grad = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      // one-sided differences, the smaller of each pair: a sky pixel next to a thin cable keeps one smooth side
      const i = y * W + x;
      const gx = Math.min(x + 1 < W ? Math.abs(G[i + 1] - G[i]) : 0, x > 0 ? Math.abs(G[i] - G[i - 1]) : 0);
      const gy = Math.min(y + 1 < H ? Math.abs(G[i + W] - G[i]) : 0, y > 0 ? Math.abs(G[i] - G[i - W]) : 0);
      grad[i] = 2 * (gx + gy);
    }
    // frame brightness scale: the 95th percentile, so the sky is "bright for this frame" whatever the exposure
    const sorted = Float32Array.from(G).sort(), p95 = sorted[Math.floor(sorted.length * 0.95)] || 1;
    // 2 = surely sky (blue, or blown out), 1 = maybe sky (white or grey: also checked against this frame's sky), 0 = not
    const looksSky = (i) => {
      const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255, [h, s, v] = hsv(r, g, b);
      if (v > 0.97 && s < 0.12) return 2;                                     // blown-out sky or sun glare
      if (G[i] < p95 * 0.55) return 0;                                        // too dark for this frame's sky
      if (h >= 185 && h <= 255 && s > 0.08 && b >= r) return 2;               // blue sky (lighter towards the horizon is fine)
      return s < 0.14 && v > 0.55 ? 1 : 0;                                    // white or grey overcast
    };
    // the frame's sky colour from the top fifth
    const cand = [];
    for (let y = 0; y < Math.max(1, Math.floor(H / 5)); y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (looksSky(i) && grad[i] < 40) cand.push(i); }
    const med = k => { const a = cand.map(i => px[i * 4 + k]).sort((p, q) => p - q); return a.length ? a[a.length >> 1] : null; };
    const ref = cand.length ? [med(0), med(1), med(2)] : null;
    const isSky = new Uint8Array(W * H);
    let n = 0;
    for (let i = 0; i < W * H; i++) {
      const k = looksSky(i); let s = k > 0;
      if (k === 1 && ref) {   // white or grey: close to this frame's sky colour, about as bright, and smooth (a wall has edges)
        const d = Math.abs(px[i * 4] - ref[0]) + Math.abs(px[i * 4 + 1] - ref[1]) + Math.abs(px[i * 4 + 2] - ref[2]);
        const refV = Math.max(ref[0], ref[1], ref[2]), v = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
        s = d < 60 && v >= refV * 0.9 && grad[i] < 40;
      } else if (k === 2 && px[i * 4] <= 247) s = grad[i] < 60;
      if (s) { isSky[i] = 1; n++; }
    }
    // column scan from the top: the boundary is the first of 3 non-sky rows in a row (thin wires and leaves are skipped)
    const rows = new Int16Array(W);
    for (let x = 0; x < W; x++) {
      let b = H;
      for (let y = 0; y < H; y++) {
        if (isSky[y * W + x]) continue;
        let run = 1; while (run < 3 && y + run < H && !isSky[(y + run) * W + x]) run++;
        if (run >= 3 || y + run >= H) { b = y; break; }
      }
      rows[x] = b;
    }
    // smooth across columns: median of 3
    const sm = Int16Array.from(rows);
    for (let x = 1; x < W - 1; x++) { const a = [rows[x - 1], rows[x], rows[x + 1]].sort((p, q) => p - q); sm[x] = a[1]; }
    return { rows: sm, skyFrac: n / (W * H), ref };
  }

  // ---------- Picture checks ----------
  // Laplacian variance of the grey picture (0–255 scale): low = blurred.
  function laplacianVar(px, W, H) {
    const G = grey(px, W, H); let s = 0, s2 = 0, n = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, L = G[i - 1] + G[i + 1] + G[i - W] + G[i + W] - 4 * G[i];
      s += L; s2 += L * L; n++;
    }
    return n ? s2 / n - (s / n) * (s / n) : 0;
  }
  const LIMITS = { dark: 0.12, blur: 18, tilt: 8, minSky: 0.02, overexposed: 0.35 };
  const MESSAGES = {
    dark: 'Too dark to see the sky. Try again in daylight.',
    blur: 'Blurred. Move the phone more slowly, or wipe the lens.',
    tilted: 'The phone is tilted sideways. Hold it straight.',
    nosky: 'No sky in the picture. Tilt the phone up until you see some.',
    overexposed: 'The window is too bright to read. Step back from the glass, or try when the sun has moved.',
  };
  // pixels: RGBA of the analysed copy. o.roll in degrees (or null when unknown). o.blurPx = optional larger copy for blur.
  function quality(px, W, H, o = {}) {
    let lum = 0, blown = 0;
    for (let i = 0; i < W * H; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      lum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (r > 247 && g > 247 && b > 247) blown++;
    }
    lum /= W * H; const over = blown / (W * H);
    const seg = o.seg || segment(px, W, H);
    const bp = o.blurPx || { px, W, H };
    const lap = laplacianVar(bp.px, bp.W, bp.H);
    const issues = [];
    if (lum < LIMITS.dark) issues.push('dark');
    else {
      if (over > LIMITS.overexposed) issues.push('overexposed');
      if (lap < LIMITS.blur) issues.push('blur');
      if (seg.skyFrac < LIMITS.minSky && !issues.includes('overexposed')) issues.push('nosky');
    }
    if (o.roll != null && Math.abs(o.roll) > LIMITS.tilt) issues.push('tilted');
    return { ok: issues.length === 0, issues, messages: issues.map(k => MESSAGES[k]), lum, over, lap, skyFrac: seg.skyFrac };
  }

  // ---------- One frame → elevations by heading ----------
  // seg from segment(); cam = { pitch, heading (or null), vfov, hfov }. Returns [{ off, heading, el, cens }], where cens is
  // 'high' (no sky at the top: the obstruction is at least this high) or 'low' (sky to the bottom: at most this high).
  function frameSamples(seg, W, H, cam) {
    const out = [];
    for (let x = 0; x < W; x++) {
      const r = seg.rows[x], off = colOffset(x, W, cam.hfov);
      let el = rowElevation(r, H, cam.pitch, cam.vfov), cens = null;
      if (r <= 0) cens = 'high';
      else if (r >= H) { cens = 'low'; if (el <= 0) { el = 0; cens = null; } }   // sky down to below the horizon: open
      out.push({ off, heading: cam.heading == null ? null : ((cam.heading + off) % 360 + 360) % 360, el: clamp(el, 0, 90), cens });
    }
    return out;
  }

  // ---------- 36 bins of 10° ----------
  const binOf = h => Math.round((((h % 360) + 360) % 360) / 10) % 36;     // bin 0 = 355°…5°
  function newSkyline() { return { bins: Array.from({ length: 36 }, () => []), rel: [] }; }
  // Add the samples of one frame. Censored samples count only when nothing better is known for that bin.
  function addSamples(sk, samples) {
    for (const s of samples) {
      if (s.heading == null) { sk.rel.push(s); if (sk.rel.length > 4000) sk.rel.splice(0, 1000); continue; }
      const b = sk.bins[binOf(s.heading)]; b.push(s); if (b.length > 400) b.splice(0, 100);
    }
    return sk;
  }
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function binValue(list) {
    if (!list.length) return null;
    const clean = list.filter(s => !s.cens).map(s => s.el);
    if (clean.length >= Math.max(2, list.length * 0.3)) return { el: median(clean), cens: null, n: clean.length };
    const hi = list.filter(s => s.cens === 'high').map(s => s.el), lo = list.filter(s => s.cens === 'low').map(s => s.el);
    if (hi.length >= lo.length) return { el: median(hi), cens: 'high', n: hi.length };
    return { el: median(lo), cens: 'low', n: lo.length };
  }
  // The 36 saved numbers: whole degrees, or null where nothing was measured. Also which ones are only bounds.
  function finish(sk) {
    const angles = [], cens = [];
    for (const b of sk.bins) { const v = binValue(b); angles.push(v ? Math.round(v.el) : null); cens.push(v ? v.cens : null); }
    const relV = binValue(sk.rel);
    return { angles, cens, measured: angles.filter(a => a != null).length, rel: relV ? Math.round(relV.el) : null, relCens: relV ? relV.cens : null };
  }
  // The single obstruction angle for the score: the mean of the bins within ±30° of the window's direction (or all bins).
  function skyElFrom(angles, windowHeading = null, half = 30) {
    if (!Array.isArray(angles) || angles.length !== 36) return null;
    const use = [];
    angles.forEach((a, k) => {
      if (a == null) return;
      if (windowHeading != null) { const d = Math.abs(((k * 10 - windowHeading) % 360 + 540) % 360 - 180); if (d > half) return; }
      use.push(a);
    });
    return use.length ? Math.round(use.reduce((x, y) => x + y, 0) / use.length) : null;
  }

  // ---------- Window size from a photo, with an A4 sheet on the glass ----------
  // Homography from 4 image points to 4 plane points (direct linear transform, 8 unknowns, h33 = 1).
  function homography(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const n = 8;   // Gaussian elimination with partial pivoting
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
    }
    const h = new Array(n);
    for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k]; h[r] = s / A[r][r]; }
    return [...h, 1];
  }
  const apply = (h, [x, y]) => { const w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  const A4 = [0.210, 0.297];
  // sheet: 4 tapped corners of the A4 sheet in order top-left, top-right, bottom-right, bottom-left (portrait sheet);
  // win: 4 tapped corners of the glass, same order. Returns { w, h } in metres (estimated), or null.
  function windowFromA4(sheet, win, landscapeSheet = false) {
    if (!Array.isArray(sheet) || !Array.isArray(win) || sheet.length !== 4 || win.length !== 4) return null;
    const [sw, sh] = landscapeSheet ? [A4[1], A4[0]] : A4;
    const H = homography(sheet, [[0, 0], [sw, 0], [sw, sh], [0, sh]]); if (!H) return null;
    const p = win.map(q => apply(H, q));
    if (p.some(q => !isFinite(q[0]) || !isFinite(q[1]))) return null;
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const w = (d(p[0], p[1]) + d(p[3], p[2])) / 2, h = (d(p[0], p[3]) + d(p[1], p[2])) / 2;
    // the sheet must be a real part of the picture, and the window bigger than the sheet
    if (!(w > sw * 1.15 && h > sh && w < 8 && h < 6)) return null;
    return { w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100 };
  }

  // ---------- Picture privacy ----------
  // JPEG segments before the picture data. A canvas re-encode writes only APP0 (JFIF); a camera file carries APP1 (Exif,
  // with GPS) and others. Returns [{ marker, name, len }].
  function jpegSegments(bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), out = [];
    if (u[0] !== 0xFF || u[1] !== 0xD8) return null;
    let i = 2;
    while (i + 4 <= u.length && u[i] === 0xFF) {
      const m = u[i + 1]; if (m === 0xD9 || m === 0xDA) break;
      const len = (u[i + 2] << 8) | u[i + 3];
      let name = '';
      if (m >= 0xE0 && m <= 0xEF) for (let k = 0; k < 6 && i + 4 + k < u.length; k++) { const c = u[i + 4 + k]; if (c >= 32 && c < 127) name += String.fromCharCode(c); else break; }
      out.push({ marker: m, name, len });
      i += 2 + len;
    }
    return out;
  }
  // Does this JPEG still carry Exif/GPS, XMP or other APPn data (anything but the plain JFIF header)?
  function jpegHasMeta(bytes) { const s = jpegSegments(bytes); return !!s && s.some(x => (x.marker >= 0xE1 && x.marker <= 0xEF) || x.marker === 0xFE); }
  // A second net after the canvas: drop every APP1–APP15 and comment segment. Returns a new Uint8Array.
  function stripJpegMeta(bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u[0] !== 0xFF || u[1] !== 0xD8) return u;
    const parts = [u.subarray(0, 2)]; let i = 2;
    while (i + 4 <= u.length && u[i] === 0xFF) {
      const m = u[i + 1]; if (m === 0xD9 || m === 0xDA) break;
      const len = (u[i + 2] << 8) | u[i + 3];
      if (!((m >= 0xE1 && m <= 0xEF) || m === 0xFE)) parts.push(u.subarray(i, i + 2 + len));
      i += 2 + len;
    }
    parts.push(u.subarray(i));
    const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  // ---------- 30-day clean-up ----------
  const DAY = 86400000;
  // ids of picture records older than `days` (a record with no valid date counts as old: it can't be shown as fresh)
  function expiredIds(list, now = Date.now(), days = 30) {
    return (Array.isArray(list) ? list : []).filter(m => m && m.id != null && !(typeof m.at === 'number' && isFinite(m.at) && now - m.at < days * DAY)).map(m => m.id);
  }

  root.JEAMESkyline = {
    DEFAULT_LONG_FOV, LIMITS, MESSAGES, fovs, pitchOf, rollOf, cameraHeading, rowElevation, colOffset, vfovFromCalibration,
    segment, laplacianVar, quality, frameSamples, binOf, newSkyline, addSamples, finish, skyElFrom, median,
    homography, windowFromA4, jpegSegments, jpegHasMeta, stripJpegMeta, expiredIds,
  };
})(typeof window !== 'undefined' ? window : globalThis);
