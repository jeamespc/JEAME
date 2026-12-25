/* JEAME Index — capture: frames from the guided videos, photos, picture analysis on the phone, and LiDAR scan files.
   Everything here runs on the phone. Pictures are kept in this browser's IndexedDB, never in the saved files.
   Beta (dev team, Dev report 2): every picture is re-drawn through a canvas, which drops Exif/GPS, and checked again
   (skyline.js jpegHasMeta / stripJpegMeta); pictures are deleted the first time the app opens 30 days after they were
   taken; frames used only for numbers keep their numbers and lose the picture unless the person keeps them.
   Pictures could only leave the phone through "Get AI suggestions", which is switched off in the beta (app.js FLAGS.ai).
   The scan readers and the room maths are plain functions (no DOM) so they can be tested outside the browser. */
(function (root) {
  'use strict';

  // ---------- Picture store (IndexedDB) ----------
  const DB_NAME = 'jeameIndexMedia', STORE = 'media';
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(new Error('This browser can’t keep pictures.'));
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: 'id' }); s.createIndex('space', 'space'); };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => { dbp = null; reject(r.error || new Error('Picture store unavailable.')); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(d => new Promise((resolve, reject) => {
      const t = d.transaction(STORE, mode), s = t.objectStore(STORE); let out;
      Promise.resolve(fn(s)).then(v => { out = v; });
      t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    }));
  }
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const Media = {
    add(rec) { rec.id = rec.id || 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); rec.at = rec.at || Date.now(); return tx('readwrite', s => req(s.put(rec))).then(() => rec); },
    list(space) { return tx('readonly', s => req(s.index('space').getAll(space))).then(a => (a || []).sort((x, y) => x.at - y.at)); },
    del(id) { return tx('readwrite', s => req(s.delete(id))); },
    async delWhere(space, kind) { const all = await Media.list(space); await Promise.all(all.filter(m => !kind || m.kind === kind).map(m => Media.del(m.id))); },
    clear() { return tx('readwrite', s => req(s.clear())); },
    all() { return tx('readonly', s => req(s.getAll())).then(a => a || []); },
    // keep the numbers (stats), drop the picture
    async dropPictures(space, kind) { const all = await Media.list(space);
      await tx('readwrite', s => Promise.all(all.filter(m => m.blob && (!kind || m.kind === kind)).map(m => { const r = Object.assign({}, m); delete r.blob; r.dropped = true; return req(s.put(r)); }))); },
    // the 30-day rule: delete every record taken 30 days ago or more. Returns how many went.
    async purgeOld(days = 30, now = Date.now()) {
      const S = root.JEAMESkyline, all = await Media.all();
      const ids = S ? S.expiredIds(all, now, days) : all.filter(m => !(now - m.at < days * 86400000)).map(m => m.id);
      if (ids.length) await tx('readwrite', s => Promise.all(ids.map(id => req(s.delete(id)))));
      return ids.length;
    },
    // removes the whole picture store, not only its contents ("Delete everything")
    destroy() { return new Promise(res => { const go = () => { try { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch (e) { res(); } };
      if (dbp) dbp.then(d => { d.close(); dbp = null; go(); }, () => { dbp = null; go(); }); else go(); }); },
  };

  // ---------- Pictures ----------
  // Low-memory phones (navigator.deviceMemory ≤ 2 GB, where known) keep smaller pictures.
  const LOW_MEM = !!(root.navigator && navigator.deviceMemory && navigator.deviceMemory <= 2);
  const MAX_SIDE = LOW_MEM ? 768 : 1024, QUALITY = 0.72;
  function canvasFrom(src, w, h, max = MAX_SIDE) {
    const k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  // Canvas → JPEG. The canvas writes only the pixels (no Exif, no GPS, no camera name); the bytes are checked once more
  // and any metadata segment is cut out, so a browser that ever copied metadata could not leak it.
  const toBlob = c => new Promise(res => c.toBlob(b => res(b), 'image/jpeg', QUALITY)).then(async b => {
    const S = root.JEAMESkyline; if (!b || !S) return b;
    const u = new Uint8Array(await b.arrayBuffer());
    return S.jpegHasMeta(u) ? new Blob([S.stripJpegMeta(u)], { type: 'image/jpeg' }) : b;
  });
  const freeCanvas = c => { try { c.width = 0; c.height = 0; } catch (e) {} };
  // A small RGBA copy for the skyline and the picture checks: { px, W, H }
  function pixelsOf(src, w, h, targetW = 96) {
    const W = targetW, H = Math.max(1, Math.round(h / w * W));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data; freeCanvas(c);
    return { px, W, H };
  }
  // one frame of a playing <video> → { blob, w, h, stats }
  async function grabVideo(video) {
    const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return null;
    const c = canvasFrom(video, w, h);
    const out = { blob: await toBlob(c), w: c.width, h: c.height, stats: analyse(c) }; freeCanvas(c);
    return out;
  }
  // a photo file → { blob, w, h, stats }, turned the right way up
  async function fromImageFile(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { bmp = await new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('That picture can’t be opened.')); }; i.src = u; }); }
    const c = canvasFrom(bmp, bmp.width || bmp.naturalWidth, bmp.height || bmp.naturalHeight);
    if (bmp.close) bmp.close();
    const out = { blob: await toBlob(c), w: c.width, h: c.height, stats: analyse(c) }; freeCanvas(c);
    return out;
  }
  // n evenly spaced frames from a video file (no sound: phones adjust the recording volume, so it can't be measured)
  async function framesFromVideoFile(file, n = 8) {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('That video can’t be opened here.')); });
    // Some recorders (MediaRecorder WebM) write no length: seek far ahead once so the browser finds it (dev team fix).
    if (!isFinite(v.duration) || !(v.duration > 0)) await new Promise(res => { const t = setTimeout(res, 3000), ok = () => { if (isFinite(v.duration)) { clearTimeout(t); v.removeEventListener('durationchange', ok); res(); } };
      v.addEventListener('durationchange', ok); try { v.currentTime = 1e7; } catch (e) { clearTimeout(t); res(); } });
    const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 0, out = [];
    if (!dur) n = 1;   // length still unknown: one picture, not eight copies of the first frame
    for (let i = 0; i < n; i++) {
      const t = dur ? dur * (i + 0.5) / n : 0;
      await new Promise(res => { const done = () => { v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 2500); });
      const f = await grabVideo(v); if (f) out.push(f);
    }
    URL.revokeObjectURL(v.src);
    return { frames: out, secs: dur };
  }
  function blobToBase64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  }

  // ---------- Picture analysis (rough, on the phone) ----------
  // The phone camera sets its own exposure and colour balance, so these are estimates to confirm, not measurements.
  function analyse(canvas) {
    const W = 96, H = Math.max(1, Math.round(canvas.height / canvas.width * W));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, 0, 0, W, H);
    const st = statsOf(g.getImageData(0, 0, W, H).data, W, H); freeCanvas(c);
    return st;
  }
  function statsOf(px, W, H) {
    let n = 0, green = 0, sky = 0, dark = 0, bright = 0, lum = 0, warmN = 0, warm = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn, s = mx ? d / mx : 0;
      let h = 0; if (d) h = mx === r ? 60 * (((gg - b) / d) % 6) : mx === gg ? 60 * ((b - r) / d + 2) : 60 * ((r - gg) / d + 4); if (h < 0) h += 360;
      const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
      n++; lum += L;
      if (h >= 65 && h <= 165 && s > 0.2 && mx > 0.15) green++;                                    // leaves, plants
      if (y < H * 0.6 && mx > 0.55 && ((h >= 185 && h <= 250 && s > 0.08) || (s < 0.08 && mx > 0.82))) sky++;   // sky, cloud
      if (mx < 0.12) dark++;
      if (mx > 0.92) bright++;
      if (mx > 0.35 && mx < 0.92) { warm += (r - b) / (r + b + 1e-6); warmN++; }                    // colour of lit surfaces
    }
    return { green: green / n, sky: sky / n, dark: dark / n, bright: bright / n, lum: lum / n, warm: warmN ? warm / warmN : 0 };
  }
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const maxOf = a => a.length ? Math.max(...a) : null;
  // summary of a set of frames
  function summarise(list) {
    const st = list.map(x => x.stats || x).filter(Boolean);
    return { n: st.length, green: maxOf(st.map(s => s.green)), greenAvg: mean(st.map(s => s.green)), sky: maxOf(st.map(s => s.sky)),
      dark: mean(st.map(s => s.dark)), bright: mean(st.map(s => s.bright)), lum: mean(st.map(s => s.lum)), warm: mean(st.map(s => s.warm)) };
  }

  // ---------- LiDAR scans: OBJ, PLY, GLB ----------
  function parseOBJ(text) {
    const v = [], f = [];
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (line.charCodeAt(0) === 118 && line.charCodeAt(1) === 32) {           // "v "
        const p = line.trim().split(/\s+/); v.push(+p[1], +p[2], +p[3]);
      } else if (line.charCodeAt(0) === 102 && line.charCodeAt(1) === 32) {    // "f "
        const p = line.trim().split(/\s+/).slice(1).map(t => { const k = parseInt(t, 10); return k < 0 ? v.length / 3 + k : k - 1; });
        for (let i = 1; i + 1 < p.length; i++) f.push(p[0], p[i], p[i + 1]);
      }
    }
    if (!v.length) throw new Error('No points in this OBJ file.');
    return { positions: Float32Array.from(v), indices: f.length ? Uint32Array.from(f) : null, defaultUp: 1 };
  }
  function parsePLY(buf) {
    const bytes = new Uint8Array(buf);
    const headEnd = (() => { const s = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 65536))); const i = s.indexOf('end_header'); if (i < 0) throw new Error('Not a PLY file.'); return { s: s.slice(0, i), len: s.slice(0, i).length + 'end_header'.length + (s[i + 10] === '\r' ? 2 : 1) }; })();
    const head = headEnd.s.split(/\r?\n/);
    const fmt = (head.find(l => l.startsWith('format')) || '').split(/\s+/)[1];
    const elements = []; let el = null;
    for (const l of head) {
      const p = l.trim().split(/\s+/);
      if (p[0] === 'element') { el = { name: p[1], count: +p[2], props: [] }; elements.push(el); }
      else if (p[0] === 'property' && el) el.props.push(p[1] === 'list' ? { list: true, ct: p[2], it: p[3], name: p[4] } : { type: p[1], name: p[2] });
    }
    const vert = elements.find(e => e.name === 'vertex'); if (!vert) throw new Error('No points in this PLY file.');
    const ix = ['x', 'y', 'z'].map(k => vert.props.findIndex(p => p.name === k));
    if (ix.some(i => i < 0)) throw new Error('This PLY file has no x, y, z.');
    const pos = new Float32Array(vert.count * 3); const idx = [];
    if (fmt === 'ascii') {
      const lines = new TextDecoder().decode(bytes.subarray(headEnd.len)).split(/\r?\n/).filter(l => l.trim()); let li = 0;
      for (const e of elements) for (let k = 0; k < e.count; k++) {
        const p = (lines[li++] || '').trim().split(/\s+/).map(Number);
        if (e === vert) { pos[k * 3] = p[ix[0]]; pos[k * 3 + 1] = p[ix[1]]; pos[k * 3 + 2] = p[ix[2]]; }
        else if (e.name === 'face') { const n = p[0]; for (let i = 2; i < n; i++) idx.push(p[1], p[i], p[i + 1]); }
      }
    } else {
      const le = fmt === 'binary_little_endian'; if (!le && fmt !== 'binary_big_endian') throw new Error('Unknown PLY format.');
      const dv = new DataView(buf); let o = headEnd.len;
      const SZ = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };
      const rd = t => { let v; switch (t) {
        case 'char': case 'int8': v = dv.getInt8(o); break; case 'uchar': case 'uint8': v = dv.getUint8(o); break;
        case 'short': case 'int16': v = dv.getInt16(o, le); break; case 'ushort': case 'uint16': v = dv.getUint16(o, le); break;
        case 'int': case 'int32': v = dv.getInt32(o, le); break; case 'uint': case 'uint32': v = dv.getUint32(o, le); break;
        case 'float': case 'float32': v = dv.getFloat32(o, le); break; default: v = dv.getFloat64(o, le); }
        o += SZ[t]; return v; };
      for (const e of elements) for (let k = 0; k < e.count; k++) {
        const vals = [];
        for (const p of e.props) {
          if (p.list) { const n = rd(p.ct), l = []; for (let i = 0; i < n; i++) l.push(rd(p.it)); vals.push(l); }
          else vals.push(rd(p.type));
        }
        if (e === vert) { pos[k * 3] = vals[ix[0]]; pos[k * 3 + 1] = vals[ix[1]]; pos[k * 3 + 2] = vals[ix[2]]; }
        else if (e.name === 'face') { const l = vals.find(Array.isArray) || []; for (let i = 1; i + 1 < l.length; i++) idx.push(l[0], l[i], l[i + 1]); }
      }
    }
    return { positions: pos, indices: idx.length ? Uint32Array.from(idx) : null, defaultUp: 2 };
  }
  function parseGLB(buf) {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Not a GLB file.');
    let o = 12, json = null, bin = null;
    while (o < buf.byteLength) {
      const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 8, len)));
      else if (type === 0x004E4942) bin = new Uint8Array(buf, o + 8, len);
      o += 8 + len;
    }
    if (!json || !bin) throw new Error('This GLB file is incomplete.');
    if ((json.extensionsUsed || []).some(x => /draco|meshopt/i.test(x))) throw new Error('This GLB is compressed. Export it uncompressed, or as OBJ or PLY.');
    const acc = i => {
      const a = json.accessors[i], bv = json.bufferViews[a.bufferView], comps = { SCALAR: 1, VEC3: 3, VEC4: 4, VEC2: 2 }[a.type];
      const CT = { 5126: [Float32Array, 4], 5125: [Uint32Array, 4], 5123: [Uint16Array, 2], 5121: [Uint8Array, 1] }[a.componentType];
      if (!CT) throw new Error('Unsupported GLB data.');
      const stride = bv.byteStride || comps * CT[1], base = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
      const out = new Float64Array(a.count * comps), d2 = new DataView(bin.buffer);
      for (let k = 0; k < a.count; k++) for (let c = 0; c < comps; c++) {
        const p = base + k * stride + c * CT[1];
        out[k * comps + c] = CT[0] === Float32Array ? d2.getFloat32(p, true) : CT[0] === Uint32Array ? d2.getUint32(p, true) : CT[0] === Uint16Array ? d2.getUint16(p, true) : d2.getUint8(p);
      }
      return out;
    };
    const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
    const trs = n => {
      if (n.matrix) return n.matrix.slice();
      const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx_, ty, tz] = n.translation || [0, 0, 0];
      return [(1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0,
        (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0,
        (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx_, ty, tz, 1];
    };
    const pos = [], idx = [];
    const visit = (ni, parent) => {
      const n = json.nodes[ni], m = mul(parent, trs(n));
      if (n.mesh != null) for (const prim of json.meshes[n.mesh].primitives) {
        if (prim.attributes.POSITION == null || (prim.mode != null && prim.mode !== 4 && prim.mode !== 0)) continue;
        const p = acc(prim.attributes.POSITION), start = pos.length / 3;
        for (let k = 0; k < p.length; k += 3) { const x = p[k], y = p[k + 1], z = p[k + 2];
          pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); }
        if (prim.mode !== 0) { if (prim.indices != null) { const ii = acc(prim.indices); for (let k = 0; k < ii.length; k++) idx.push(start + ii[k]); } else for (let k = 0; k < p.length / 3; k++) idx.push(start + k); }
      }
      (n.children || []).forEach(c => visit(c, m));
    };
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const scene = json.scenes ? json.scenes[json.scene || 0] : { nodes: json.nodes.map((_, i) => i) };
    scene.nodes.forEach(n => visit(n, I));
    if (!pos.length) throw new Error('No geometry in this GLB file.');
    return { positions: Float32Array.from(pos), indices: idx.length ? Uint32Array.from(idx) : null, defaultUp: 1 };
  }
  function parseScan(name, buf) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (ext === 'usdz' || ext === 'usd') throw new Error('USDZ can’t be read here. Export OBJ, PLY or GLB from the scan app.');
    if (ext !== 'obj' && ext !== 'ply' && ext !== 'glb') throw new Error('Use an OBJ, PLY or GLB file.');
    let mesh;
    try {
      mesh = ext === 'obj' ? parseOBJ(new TextDecoder().decode(new Uint8Array(buf))) : ext === 'ply' ? parsePLY(buf) : parseGLB(buf);
    } catch (e) {
      // our own messages are plain Errors; anything else means the file is cut short or damaged (dev team fix)
      if (e && e.constructor === Error) throw e;
      throw new Error('This ' + ext.toUpperCase() + ' file is damaged or cut short. Export it again from the scan app.');
    }
    // drop triangles that point past the list of points (they would turn into NaN)
    if (mesh.indices) {
      const nv = mesh.positions.length / 3, I = mesh.indices; let bad = false;
      for (let i = 0; i < I.length; i++) if (!(I[i] < nv)) { bad = true; break; }
      if (bad) { const keep = []; for (let t = 0; t + 2 < I.length; t += 3) if (I[t] < nv && I[t + 1] < nv && I[t + 2] < nv) keep.push(I[t], I[t + 1], I[t + 2]);
        mesh.indices = keep.length ? Uint32Array.from(keep) : null; }
    }
    // drop points that are not numbers
    const P = mesh.positions; let finite = true;
    for (let i = 0; i < P.length; i++) if (!isFinite(P[i])) { finite = false; break; }
    if (!finite) { if (mesh.indices) { let f0 = -1; for (let i = 0; i + 2 < P.length; i += 3) if (isFinite(P[i]) && isFinite(P[i + 1]) && isFinite(P[i + 2])) { f0 = i; break; }
        if (f0 < 0) throw new Error('No points in this ' + ext.toUpperCase() + ' file.');
        for (let i = 0; i + 2 < P.length; i += 3) if (!(isFinite(P[i]) && isFinite(P[i + 1]) && isFinite(P[i + 2]))) { P[i] = P[f0]; P[i + 1] = P[f0 + 1]; P[i + 2] = P[f0 + 2]; } }
      else { const k = []; for (let i = 0; i + 2 < P.length; i += 3) if (isFinite(P[i]) && isFinite(P[i + 1]) && isFinite(P[i + 2])) k.push(P[i], P[i + 1], P[i + 2]); mesh.positions = Float32Array.from(k); } }
    if (!mesh.positions.length) throw new Error('No points in this ' + ext.toUpperCase() + ' file.');
    return mesh;
  }

  // Sample points over the surfaces (area-uniform), so large flat floors count as much as detailed furniture.
  function samplePoints(mesh, step = 0.06, cap = 600000) {
    const P = mesh.positions, I = mesh.indices;
    if (!I) return P;
    const out = []; const s2 = step * step;
    for (let t = 0; t < I.length && out.length < cap * 3 - 3; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, area = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
      const n = Math.min(Math.max(1, Math.round(area / s2)), cap - out.length / 3);
      for (let k = 0; k < n; k++) {
        let r1 = Math.random(), r2 = Math.random(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        out.push(P[a] + r1 * ux + r2 * vx, P[a + 1] + r1 * uy + r2 * vy, P[a + 2] + r1 * uz + r2 * vz);
      }
    }
    for (let k = 0; k < P.length; k++) out.push(P[k]);
    return Float32Array.from(out);
  }
  function hist(vals, lo, bin) { const h = new Map(); for (const v of vals) { const k = Math.floor((v - lo) / bin); h.set(k, (h.get(k) || 0) + 1); } return h; }
  // how strongly the points pile up in two flat layers near the ends of an axis (a floor and a ceiling)
  function planeScore(pts, axis) {
    const all = pts.length / 3, st = Math.max(1, Math.floor(all / 200000)), n = Math.floor((all - 1) / st) + 1, vals = new Float32Array(n);   // ≤ 200,000 evenly spread points
    for (let i = 0; i < n; i++) vals[i] = pts[i * st * 3 + axis];
    const s = vals.slice().sort(), lo = s[Math.floor(n * 0.005)], hi = s[Math.floor(n * 0.995)];
    const h = hist(vals, lo, 0.05), nb = Math.ceil((hi - lo) / 0.05) + 1;
    let bl = 0, bh = 0;
    for (let k = 0; k <= Math.ceil(nb * 0.25); k++) bl = Math.max(bl, h.get(k) || 0);
    for (let k = Math.floor(nb * 0.75); k <= nb; k++) bh = Math.max(bh, h.get(k) || 0);
    return (bl + bh) / n;
  }
  // The room from a scan: up axis, floor and ceiling, wall-aligned width and depth, floor area.
  function roomFromScan(mesh, opts = {}) {
    // units: scan apps export metres; some tools write centimetres or millimetres
    const P0 = mesh.positions;
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P0.length; i += 3) for (let a = 0; a < 3; a++) { const v = P0[i + a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; }
    const span = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
    if (!(span > 0)) throw new Error('This scan is empty.');
    const unit = span > 2000 ? 0.001 : span > 200 ? 0.01 : 1;
    if (span * unit > 80) throw new Error('This scan is bigger than a room. Crop it to one room in the scan app.');
    const pts = samplePoints(unit === 1 ? mesh : { positions: P0.map(v => v * unit), indices: mesh.indices });
    const scores = [0, 1, 2].map(a => planeScore(pts, a));
    let up = opts.up != null ? opts.up : mesh.defaultUp;
    if (opts.up == null) { const best = scores.indexOf(Math.max(...scores)); if (scores[best] > scores[up] * 1.3) up = best; }
    const [ua, ub] = [0, 1, 2].filter(a => a !== up);
    const n = pts.length / 3;
    const U = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
    for (let i = 0; i < n; i++) { U[i] = pts[i * 3 + up]; A[i] = pts[i * 3 + ua]; B[i] = pts[i * 3 + ub]; }
    // floor and ceiling: the densest 5 cm layer in the lower and upper quarter of the height
    const sU = U.slice().sort(), lo = sU[Math.floor(n * 0.005)], hi = sU[Math.floor(n * 0.995)];
    const hU = hist(U, lo, 0.05), nb = Math.ceil((hi - lo) / 0.05) + 1;
    let fk = 0, fc = -1, ck = nb, cc = -1;
    for (let k = 0; k <= Math.ceil(nb * 0.25); k++) { const c = hU.get(k) || 0; if (c > fc) { fc = c; fk = k; } }
    for (let k = Math.floor(nb * 0.75); k <= nb; k++) { const c = hU.get(k) || 0; if (c > cc) { cc = c; ck = k; } }
    // refine to the median of the points in and next to the densest layer
    const layer = k => { const a = lo + (k - 1) * 0.05, b = lo + (k + 2) * 0.05, l = []; for (let i = 0; i < n; i++) if (U[i] >= a && U[i] < b) l.push(U[i]);
      l.sort((x, y) => x - y); return l.length ? l[Math.floor(l.length / 2)] : lo + (k + 0.5) * 0.05; };
    const floor = layer(fk);
    const ceilFound = cc > fc * 0.15;
    const ceiling = ceilFound ? layer(ck) : hi;
    const height = Math.abs(ceiling - floor);
    // wall points: the band 1.0–1.9 m above the floor (above most furniture, below most shelves)
    const dir = ceiling >= floor ? 1 : -1;
    const wa = [], wb = [];
    for (let i = 0; i < n; i++) { const z = (U[i] - floor) * dir; if (z > Math.min(1.0, height * 0.4) && z < Math.min(1.9, height * 0.75)) { wa.push(A[i]); wb.push(B[i]); } }
    if (wa.length < 50) throw new Error('Not enough walls in this scan to measure the room.');
    // turn the plan until the walls line up with the axes (sharpest histogram)
    // (dev team: the angle search uses at most ~30,000 evenly spread wall points; a big scan froze the phone for many seconds)
    let bestAng = 0, bestSharp = -1;
    const stride = Math.max(1, Math.floor(wa.length / 30000));
    for (let deg = 0; deg < 90; deg += 0.5) {
      const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
      const hx = new Map(), hy = new Map();
      for (let i = 0; i < wa.length; i += stride) { const x = wa[i] * c + wb[i] * s, y = -wa[i] * s + wb[i] * c;
        const kx = Math.floor(x / 0.05), ky = Math.floor(y / 0.05); hx.set(kx, (hx.get(kx) || 0) + 1); hy.set(ky, (hy.get(ky) || 0) + 1); }
      let sh = 0; hx.forEach(v => { sh += v * v; }); hy.forEach(v => { sh += v * v; });
      if (sh > bestSharp) { bestSharp = sh; bestAng = deg; }
    }
    const r = bestAng * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    const rot = (a, b) => [a * c + b * s, -a * s + b * c];
    // extents: the outermost strong wall lines on each axis
    // spike_3d: a wall line only counts if there is floor next to it. Without this, the street seen through
    // the window glass (points beyond the window wall) made the room metres too long.
    const fX = [], fY = []; for (let i = 0; i < n; i++) { if (Math.abs(U[i] - floor) > 0.08) continue; const [x, y] = rot(A[i], B[i]); fX.push(x); fY.push(y); }
    const pct = (a, q) => { const b = Float32Array.from(a).sort(); return b[Math.min(b.length - 1, Math.max(0, Math.floor(b.length * q)))]; };
    const fLim = a => a.length > 200 ? [pct(a, 0.005) - 0.25, pct(a, 0.995) + 0.25] : [-Infinity, Infinity];
    const ext = (vals, lim = [-Infinity, Infinity]) => {
      const h = hist(vals, 0, 0.05); let mxc = 0; h.forEach(v => { if (v > mxc) mxc = v; });
      let keys = [...h.keys()].filter(k => h.get(k) >= mxc * 0.25).sort((a, b) => a - b);
      const inLim = keys.filter(k => (k + 0.5) * 0.05 >= lim[0] && (k + 0.5) * 0.05 <= lim[1]); if (inLim.length) keys = inLim;
      const med = k => { const a = (k - 1) * 0.05, b = (k + 2) * 0.05, l = vals.filter(v => v >= a && v < b).sort((x, y) => x - y); return l.length ? l[Math.floor(l.length / 2)] : k * 0.05 + 0.025; };
      return [med(keys[0]), med(keys[keys.length - 1])];
    };
    const X = [], Y = []; for (let i = 0; i < wa.length; i++) { const [x, y] = rot(wa[i], wb[i]); X.push(x); Y.push(y); }
    const [x0, x1] = ext(X, fLim(fX)), [y0, y1] = ext(Y, fLim(fY));
    const dx = x1 - x0, dy = y1 - y0;
    // floor area: floor points inside the walls on a 10 cm grid, small holes closed
    const G = 0.1, gw = Math.max(1, Math.ceil(dx / G)), gh = Math.max(1, Math.ceil(dy / G)), grid = new Uint8Array(gw * gh);
    let floorPts = 0;
    for (let i = 0; i < n; i++) { if (Math.abs(U[i] - floor) > 0.08) continue; const [x, y] = rot(A[i], B[i]);
      const gx = Math.floor((x - x0) / G), gy = Math.floor((y - y0) / G); if (gx >= 0 && gy >= 0 && gx < gw && gy < gh) { grid[gy * gw + gx] = 1; floorPts++; } }
    const close = g => { const o = new Uint8Array(g.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let f = 0;
      for (let j = -1; j <= 1 && !f; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < gw && yy < gh && g[yy * gw + xx]) { f = 1; break; } } o[y * gw + x] = f; } return o; };
    const erode = g => { const o = new Uint8Array(g.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let f = 1;
      for (let j = -1; j <= 1 && f; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; if (!g[yy * gw + xx]) { f = 0; break; } } o[y * gw + x] = f; } return o; };
    let gg = erode(close(close(grid)));
    let cells = 0; for (const v of gg) cells += v;
    let area = cells * G * G;
    const rect = dx * dy;
    const areaFromFloor = floorPts > 200 && area > rect * 0.4;
    if (!areaFromFloor) area = rect;
    area = Math.min(area, rect);
    const r2 = v => Math.round(v * 100) / 100;
    return {
      up: 'XYZ'[up], upIndex: up, scores, unit, height: r2(height), ceilingFound: ceilFound,
      long: r2(Math.max(dx, dy)), short: r2(Math.min(dx, dy)), area: Math.round(area * 10) / 10, rect: Math.round(rect * 10) / 10,
      areaFromFloor, angle: bestAng, points: n,
      plan: { w: dx, h: dy, gw, gh, grid: gg },
      // spike_3d: the measuring frame, so room3d.js can look for openings in the walls
      frame: { up, ua, ub, unit, angle: bestAng, floor, dir, x0, x1, y0, y1, height },
    };
  }

  root.JEAMECapture = { Media, grabVideo, fromImageFile, framesFromVideoFile, blobToBase64, analyse, statsOf, summarise,
    parseOBJ, parsePLY, parseGLB, parseScan, samplePoints, roomFromScan, MAX_SIDE, LOW_MEM, pixelsOf };
})(typeof window !== 'undefined' ? window : globalThis);
