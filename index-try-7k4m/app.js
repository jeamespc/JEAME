/* JEAME Index — phone web app (beta: phone-only, dev team Dev report 2).
   Screens, autosave, and the guided walk-through. Scoring lives in engine.js (method v0.2, identical to the
   pilot form); phone sensors and open data live in sensors.js. Everything is saved on this phone only. */
(function () {
  'use strict';
  const E = window.JEAMEEngine, SN = window.JEAMESensors, CP = window.JEAMECapture, SK = window.JEAMESkyline;
  const APP_VERSION = '0.4.0-beta';
  // ---------- Feature switches (dev team, Dev report 2). The phone-only beta ships with both OFF. ----------
  // ai: "Get AI suggestions" (chosen pictures → our Supabase function → Anthropic's Claude). Before it can go on: a DPIA,
  //     Anthropic's DPA, an EU-region server, the privacy-notice box, and the server's host back in index.html's CSP.
  // weatherLookup: the automatic weather check (Open-Meteo). Its free API is for non-commercial use only (legal R34);
  //     the beta asks the person instead. Turning it on also needs api.open-meteo.com back in the CSP and the
  //     "Weather data by Open-Meteo.com (CC BY 4.0)" credit (shown automatically below when on).
  const FLAGS = Object.freeze({ ai: false, weatherLookup: false });
  const NOTICE = `Indicative · beta · method ${E.METHOD_VERSION} · not a survey, valuation or certificate`;
  const NOTICE_IT = `Indicativo · beta · metodo ${E.METHOD_VERSION} · non è una perizia, una stima o un certificato`;
  // one line shown BEFORE the map or "Nearby" contacts anyone (legal R06; exact text: Legal What_We_Keep "One-line notices", 16 Dec)
  const MAP_NOTE = 'The map loads from online services (unpkg.com, OpenStreetMap). They see your internet address and the area on screen. Your location is used only if you tap “My location”.';
  const NEARBY_NOTE = 'Uses your location once. Sends only an area about 4 km across, around a rounded position, to OpenStreetMap servers.';
  // first line of the CSV file (Legal AI_Label_Wordings, row "CSV export")
  const csvNotice = date => `JEAME Index · indicative beta scores · method ${E.METHOD_VERSION} · not a survey, valuation or certificate · saved from this phone on ${date}`;
  const SKY_PARTIAL = 18;
  const MAP_ZOOM = 17;   // fewer measured directions than this: the sweep is "partial"
  // "24 of 36 directions measured" (· partial under SKY_PARTIAL): shown on the outside step and the result
  const skyCount = sk => { const n = sk.measured ?? sk.angles.filter(a => a != null).length; return `${n} of 36 directions measured${n < SKY_PARTIAL ? ' · partial' : ''}`; };
  // what may leave the phone in a file: a café's name, area, notes, place names and scan file name are left out (legal R29/R30)
  function forShare(s) {
    if (!s || s.type !== 'cafe') return s;
    const c = JSON.parse(JSON.stringify(s)); c.name = ''; c.area = ''; c.notes = '';
    const m = c.meta || {};
    if (m.nearby) for (const k of Object.keys(m.nearby)) { const x = m.nearby[k]; if (x && typeof x === 'object') m.nearby[k] = { min: x.min, d: x.d }; }
    if (m.scan) m.scan.file = ''; delete m.claudeNotes;
    return c;
  }
  const STORE = 'jeameIndexApp_v1', SETTINGS = 'jeameIndexApp_settings_v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = E.toNum;
  const nf = (v, d = 1) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(v);
  const nfx = (v, d = 1) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
  const okDate = t => { const d = new Date(t); return isNaN(d.getTime()) ? null : d; };
  const dateFmt = t => { const d = okDate(t); return d ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d) : ''; };
  const isoOf = t => { const d = okDate(t); return d ? d.toISOString() : ''; };
  const PK = E.PILLARS;
  const DIRS = { N: 'North', NE: 'North-east', E: 'East', SE: 'South-east', S: 'South', SW: 'South-west', W: 'West', NW: 'North-west' };
  const OBST_TXT = { open: 'Open sky', low: 'Low rooftops', half: 'Half blocked', most: 'Mostly blocked' };
  const TYPE_TXT = { home: 'Home', room: 'Room', cafe: 'Café' };

  // ---------- Icons: one line style everywhere (24 grid, 1.8 stroke, round ends). Decorative: every control
  // that shows only an icon carries an aria-label. ----------
  const ic = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  const IC = {
    sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    sound: ic('<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.8 5.2a9.5 9.5 0 0 1 0 13.6"/>'),
    door: ic('<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18"/><path d="M14.5 12h.01"/>'),
    move: ic('<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>'),
    tree: ic('<path d="M12 22v-7"/><path d="M12 15c-4.4 0-7-2.6-7-6a7 7 0 0 1 14 0c0 3.4-2.6 6-7 6z"/><path d="M9 11l3 2 3-3"/>'),
    users: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 21v-1a6 6 0 0 1 6-6h1a6 6 0 0 1 6 6v1"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 21v-1a6 6 0 0 0-3.5-5.4"/>'),
    ruler: ic('<path d="M21.3 15.3l-6 6a1 1 0 0 1-1.4 0L2.7 10.1a1 1 0 0 1 0-1.4l6-6a1 1 0 0 1 1.4 0l11.2 11.2a1 1 0 0 1 0 1.4z"/><path d="M7.5 10.5l2 2M10.5 7.5l2 2M13.5 13.5l2 2M16.5 10.5l2 2"/>'),
    window: ic('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M4 12h16"/>'),
    winopen: ic('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18"/><path d="M12 3l5 3v12l-5 3"/>'),
    eye: ic('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    rain: ic('<path d="M17.5 15a4.5 4.5 0 1 0-1-8.9A6 6 0 0 0 5 8a3.5 3.5 0 0 0 .5 7"/><path d="M8 19v2M12 17v2M16 19v2"/>'),
    wind: ic('<path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2"/>'),
    check: ic('<path d="M20 6L9 17l-5-5"/>'),
    x: ic('<path d="M18 6L6 18M6 6l12 12"/>'),
    lock: ic('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    next: ic('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    chev: ic('<path d="M9 18l6-6-6-6"/>'),
    up: ic('<path d="M12 15V3M7 8l5-5 5 5M4 21h16"/>'),
    help: ic('<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>'),
    chart: ic('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/>'),
    hand: ic('<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>'),
    chair: ic('<path d="M7 16V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v11M5 16h14M6 16v5M18 16v5M7 11h10"/>'),
    cart: ic('<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6"/>'),
    cross: ic('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 8v8M8 12h8"/>'),
    bus: ic('<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 18v3M16 18v3M8 14.5h.01M16 14.5h.01"/>'),
    clock: ic('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
    file: ic('<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>'),
    back: ic('<path d="M15 18l-6-6 6-6"/>'),
    close: ic('<path d="M18 6L6 18M6 6l12 12"/>'),
    gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    mic: ic('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/>'),
    moon: ic('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    compass: ic('<circle cx="12" cy="12" r="10"/><path d="M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z"/>'),
    sky: ic('<path d="M3 20h18M5 20v-6h4v6M11 20V9h5v11M18 20v-4h2"/><circle cx="18" cy="5" r="2"/>'),
    map: ic('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'),
    pin: ic('<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>'),
    cloud: ic('<path d="M17.5 19a4.5 4.5 0 1 0-1-8.9A6 6 0 0 0 5 12a3.5 3.5 0 0 0 .5 7z"/>'),
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    trash: ic('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
    copy: ic('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
    down: ic('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'),
    edit: ic('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    warn: ic('<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>'),
    info: ic('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
    redo: ic('<path d="M23 4v6h-6"/><path d="M20.5 15A9 9 0 1 1 18.4 5.6L23 10"/>'),
    home: ic('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    room: ic('<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 14h7v7M14 3v6"/><path d="M15 15h3v3"/>'),
    cafe: ic('<path d="M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2c-1 1.3 1 2.2 0 4M12 2c-1 1.3 1 2.2 0 4"/>'),
    video: ic('<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/>'),
    camera: ic('<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/>'),
    cube: ic('<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>'),
    spark: ic('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'),
    image: ic('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>'),
  };
  // one icon per pillar
  const PIC = { light: IC.sun, quiet: IC.sound, privacy: IC.door, flex: IC.move, conn: IC.tree };
  const COST = { 'Free': 'Free', 'Under €50': '< €50', 'Under €500': '< €500', 'A project': 'Project' };
  const LOGO = `<svg viewBox="0 0 51.52 43.71" aria-hidden="true"><path fill="#283583" fill-rule="evenodd" d="M21.83,34.58c-7.01,0-12.7-5.69-12.7-12.7s5.69-12.7,12.7-12.7,12.7,5.69,12.7,12.7-5.69,12.7-12.7,12.7M0,43.71h43.67V0H0v43.71Z"/><rect fill="#283583" x="45.78" width="5.74" height="43.71"/></svg>`;

  // ---------- Storage ----------
  function loadSpaces() { try { const a = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(a) ? a.map(cleanSpace).filter(Boolean).map(s => { if (!s.id) s.id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); return s; }) : []; } catch (e) { return []; } }

  // ---------- Reading saved and imported spaces safely (dev team fix) ----------
  // A file from someone else can hold anything. Keep only what the app knows, in the shape it expects, so a
  // bad file can neither blank the home screen nor put HTML or script into the page.
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const hasKey = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const prim = v => (typeof v === 'string' ? v.slice(0, 200) : typeof v === 'number' && isFinite(v) ? v : undefined);
  const txt = (v, n) => (typeof v === 'string' ? v.slice(0, n) : typeof v === 'number' && isFinite(v) ? String(v) : '');
  const finNum = (v, lo, hi) => { const n = num(v); return n != null && n >= lo && n <= hi ? n : undefined; };
  const CODE_RE = /^[A-Z][A-Za-z0-9]{0,9}$/;
  function cleanData(v, depth = 0) {   // plain JSON only, no prototype keys, bounded size
    if (depth > 6) return undefined;
    if (typeof v === 'string') return v.slice(0, 4000);
    if (typeof v === 'number') return isFinite(v) ? v : undefined;
    if (typeof v === 'boolean' || v === null) return v;
    if (Array.isArray(v)) return v.slice(0, 200).map(x => cleanData(x, depth + 1)).filter(x => x !== undefined);
    if (isObj(v)) { const o = {}; for (const k of Object.keys(v).slice(0, 300)) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue; const c = cleanData(v[k], depth + 1); if (c !== undefined) o[k] = c; } return o; }
    return undefined;
  }
  function cleanSpace(raw) {
    if (!isObj(raw) || !['home', 'room', 'cafe'].includes(raw.type)) return null;
    const s = cleanData(raw), now = Date.now();
    const out = {
      id: typeof s.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s.id) ? s.id : null,
      code: typeof s.code === 'string' && /^[A-Z]{1,3}\d{1,5}$/.test(s.code) ? s.code : null,
      type: s.type, name: txt(s.name, 60), area: txt(s.area, 60), notes: txt(s.notes, 4000), method: txt(s.method, 12) || E.METHOD_VERSION,
    };
    const created = finNum(s.created, 1, 8.64e15), updated = finNum(s.updated, 1, 8.64e15);
    out.created = created ?? updated ?? now; out.updated = updated ?? out.created;
    // Household: numbers only. Older files counted girls (g) and boys (b) aged 12–17; they become one count, t (legal R09).
    out.hh = {}; if (isObj(s.hh)) { const h = {}; for (const k of ['c', 'a', 'g', 'b', 't', 'k']) { const n = finNum(s.hh[k], 0, 50); if (n != null) h[k] = Math.round(n); } out.hh = E.migrateHousehold(h); if (E.teenRoomsChanged(h)) out.teenRule = true; }
    // converted from girls/boys and the rooms needed changed: the result says so until the household is edited (pending Cem's decision)
    if (s.teenRule === true) out.teenRule = true;
    if (s.type === 'cafe') { const oc = finNum(s.ownerConsent, 1, 8.64e15); if (oc != null) out.ownerConsent = oc; }
    out.people = Math.round(finNum(s.people, 1, 50) ?? 1);
    const rp = prim(s.roomPeople); if (rp !== undefined) out.roomPeople = String(rp);
    const r = isObj(s.room) ? s.room : {};
    out.room = { type: ['living', 'bedroom', 'kitchen', 'oneroom'].includes(r.type) ? r.type : (s.type === 'room' ? 'bedroom' : 'living'), refl: num(r.refl) === 0.3 ? r.refl : 0.5 };
    for (const k of ['depth', 'width', 'area', 'ceil']) { const v = prim(r[k]); if (v !== undefined) out.room[k] = v; }
    out.windows = (Array.isArray(s.windows) ? s.windows : []).filter(isObj).slice(0, 30)
      .map(w => { const o = {}; for (const k of ['w', 'h', 's']) { const v = prim(w[k]); if (v !== undefined) o[k] = v; } return o; });
    if (!out.windows.length) out.windows = [{}];
    if (hasKey(DIRS, s.dir)) out.dir = s.dir;
    const dd = finNum(s.dirDeg, 0, 360); if (dd != null && out.dir) out.dirDeg = Math.round(dd) % 360;
    if (s.dirMeasured === true && out.dir) out.dirMeasured = true;
    if (hasKey(OBST_TXT, s.obst)) out.obst = s.obst;
    const sk = finNum(s.skyEl, 0, 90); if (sk != null) out.skyEl = Math.round(sk);
    // the camera skyline: 36 angles (10° steps from north), nothing else
    if (isObj(s.skyline) && Array.isArray(s.skyline.angles) && s.skyline.angles.length === 36) {
      const a = s.skyline.angles.map(v => { const n = finNum(v, 0, 90); return n == null ? null : Math.round(n); });
      if (a.some(v => v != null)) out.skyline = { angles: a, at: finNum(s.skyline.at, 1, 8.64e15) ?? out.updated, vfov: finNum(s.skyline.vfov, 20, 120) ?? null, compass: s.skyline.compass === true, measured: a.filter(v => v != null).length };
    }
    if (Array.isArray(s.winEst)) out.winEst = s.winEst.slice(0, 30).map(v => v === true);
    out.layout = s.layout === 'one' ? 'one' : 'multi';
    for (const k of ['habArea', 'totArea', 'seats', 'seatArea']) { const v = prim(s[k]); if (v !== undefined) out[k] = v; }
    out.answers = {};
    if (isObj(s.answers)) for (const [k, v] of Object.entries(s.answers)) { const p = prim(v); if (CODE_RE.test(k) && p !== undefined && p !== '') out.answers[k] = String(p); }
    // meta: the parts that are drawn on screen must be numbers or known words
    const m = isObj(s.meta) ? s.meta : {};
    if (m.capture !== undefined) {
      const c = isObj(m.capture) ? m.capture : {};
      for (const k of ['midday', 'night']) if (c[k] !== undefined) {
        if (!isObj(c[k])) { delete c[k]; continue; }
        c[k].frames = Math.round(finNum(c[k].frames, 0, 100000) ?? 0); c[k].at = finNum(c[k].at, 1, 8.64e15) ?? out.updated;
      }
      if (c.photos !== undefined) c.photos = Math.round(finNum(c.photos, 0, 1000) ?? 0);
      m.capture = c;
    }
    const map = (o, f) => { const r = {}; if (isObj(o)) for (const [k, v] of Object.entries(o)) if (CODE_RE.test(k) && isObj(v)) { const x = f(v); if (x) r[k] = x; } return r; };
    if (m.suggest !== undefined) m.suggest = map(m.suggest, v => (prim(v.v) === undefined ? null : { v: String(prim(v.v)), src: hasKey(SRC_OK, v.src) ? v.src : 'photo', conf: ['high', 'medium', 'low'].includes(v.conf) ? v.conf : 'low', why: txt(v.why, 300) }));
    if (m.filled !== undefined) { const f = isObj(m.filled) ? m.filled : {}; const r = {}; for (const [k, v] of Object.entries(f)) if (/^[A-Za-z][A-Za-z0-9]{0,9}$/.test(k) && isObj(v)) r[k] = { v: String(prim(v.v) ?? ''), src: hasKey(SRC_OK, v.src) ? v.src : 'photo' }; m.filled = r; }
    if (m.skipped !== undefined) { const r = {}; if (isObj(m.skipped)) for (const [k, v] of Object.entries(m.skipped)) if (CODE_RE.test(k) && prim(v) !== undefined) r[k] = String(prim(v)); m.skipped = r; }
    if (m.claudeNotes !== undefined) m.claudeNotes = (Array.isArray(m.claudeNotes) ? m.claudeNotes : []).filter(x => typeof x === 'string').slice(0, 5).map(x => x.slice(0, 300));
    if (m.claudeAt !== undefined) { const t = finNum(m.claudeAt, 1, 8.64e15); if (t == null) delete m.claudeAt; else m.claudeAt = t; }
    if (m.scan !== undefined) { if (!isObj(m.scan)) delete m.scan; else { for (const k of ['area', 'height', 'long', 'short', 'rect']) m.scan[k] = finNum(m.scan[k], 0, 100000) ?? 0; m.scan.file = txt(m.scan.file, 120); } }
    // SPIKE 3D: floor outline + openings from a scan; anything odd is dropped, never trusted
    if (m.scan3d !== undefined) {
      const s = m.scan3d;
      if (!isObj(s)) delete m.scan3d;
      else {
        const f = s.floor, okF = isObj(f) && typeof f.rle === 'string' && /^[0-9,]{1,3999}$/.test(f.rle) && finNum(f.gw, 1, 400) && finNum(f.gh, 1, 400) && finNum(f.g, 0.01, 1);
        m.scan3d = { wall: ['y0', 'y1', 'x0', 'x1'].includes(s.wall) ? s.wall : null, floor: okF ? { gw: Math.round(f.gw), gh: Math.round(f.gh), g: f.g, rle: f.rle } : null,
          openings: (Array.isArray(s.openings) ? s.openings : []).slice(0, 12).filter(isObj).map(o => ({ wall: String(o.wall).slice(0, 2), wallLen: finNum(o.wallLen, 0, 100) ?? 0,
            a: finNum(o.a, 0, 100) ?? 0, w: finNum(o.w, 0, 20) ?? 0, s: finNum(o.s, 0, 10) ?? 0, h: finNum(o.h, 0, 10) ?? 0, kind: o.kind === 'door' ? 'door' : 'window', seenThrough: o.seenThrough === true })) };
      }
    }
    out.meta = m;
    return out;
  }
  const SRC_OK = { map: 1, video: 1, photo: 1, claude: 1, scan: 1 };
  function loadSettings() { try { return Object.assign({ micOffset: SN.DEFAULT_OFFSET, micCalibrated: false }, JSON.parse(localStorage.getItem(SETTINGS) || '{}')); } catch (e) { return { micOffset: SN.DEFAULT_OFFSET, micCalibrated: false }; } }
  let spaces = loadSpaces(), settings = loadSettings(), cur = null, storageOk = true;
  spaces.forEach(s => { if (!s.code) s.code = newCode(s.type); });
  function persist() {
    // nothing saved yet (or just wiped): write nothing
    try { if (!spaces.length && localStorage.getItem(STORE) == null) return; localStorage.setItem(STORE, JSON.stringify(spaces)); storageOk = true; }
    catch (e) { if (storageOk) toast('Can’t save on this phone (storage full or private mode).'); storageOk = false; }
  }
  function saveSettings() { try { localStorage.setItem(SETTINGS, JSON.stringify(settings)); } catch (e) {} }
  let saveTimer = null;
  function touch() { if (!cur) return; cur.updated = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(persist, 250); }
  window.addEventListener('pagehide', () => { clearTimeout(saveTimer); persist(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(saveTimer); persist(); } });

  function newCode(type) {
    const p = type === 'cafe' ? 'C' : type === 'room' ? 'R' : 'H';
    let n = 1; const used = new Set(spaces.map(s => s.code));
    while (used.has(p + String(n).padStart(2, '0'))) n++;
    return p + String(n).padStart(2, '0');
  }
  function makeSpace(type, name, area) {
    const s = {
      id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), code: newCode(type), type, name: name || '', area: area || '',
      created: Date.now(), updated: Date.now(), method: E.METHOD_VERSION,
      hh: {}, people: 1, room: { type: type === 'room' ? 'bedroom' : type === 'cafe' ? 'living' : 'living', refl: 0.5 },
      windows: [{}], layout: 'multi', answers: type === 'cafe' ? { CS0: 'balanced' } : {}, meta: {}, notes: '',
    };
    return s;
  }
  const getSpace = id => spaces.find(s => s.id === id);

  // ---------- Paths ----------
  function getPath(o, p) { return p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); }
  function setPath(o, p, v) {
    const ks = p.split('.'); let a = o;
    for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null || typeof a[ks[i]] !== 'object') a[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[ks[i]]; }
    const last = ks[ks.length - 1];
    if (v === undefined || v === null || v === '') delete a[last]; else a[last] = v;
  }

  // ---------- Steps ----------
  const STEPS = {
    home: [
      { id: 'capture', title: 'Scan and photos', k: 'ink' },
      { id: 'who', title: 'Who lives here', k: 'ink' },
      { id: 'room', title: 'Main room', k: 'light' },
      { id: 'light', title: 'Light', k: 'light' },
      { id: 'quiet', title: 'Quiet', k: 'quiet' },
      { id: 'privacy', title: 'Privacy', k: 'privacy' },
      { id: 'space', title: 'Space', k: 'flex' },
      { id: 'conn', title: 'Connection', k: 'conn' },
    ],
    cafe: [
      { id: 'capture', title: 'Scan and photos', k: 'ink' },
      { id: 'room', title: 'Seating room', k: 'light' },
      { id: 'light', title: 'Light', k: 'light' },
      { id: 'quiet', title: 'Sound', k: 'quiet' },
      { id: 'privacy', title: 'Refuge', k: 'privacy' },
      { id: 'space', title: 'Flexibility', k: 'flex' },
      { id: 'conn', title: 'Connection', k: 'conn' },
    ],
  };
  // 0.4.0: the windows are part of the room step, the view outside is part of the light step. Old addresses still work.
  const MOVED = { windows: 'room', outside: 'light' };
  const prof = s => (s.type === 'cafe' ? 'cafe' : 'home');
  // a single room in a shared flat is scored from that room, so its step reads "Your room"
  const ROOM_STEPS = STEPS.home.map(st => st.id === 'room' ? { ...st, title: 'Your room' } : st);
  const stepsOf = s => (s.type === 'room' ? ROOM_STEPS : STEPS[prof(s)]);
  const kVar = k => (k === 'ink' ? 'var(--ink)' : `var(--c-${k})`);
  const pillarStep = { light: 'room', quiet: 'quiet', privacy: 'privacy', flex: 'space', conn: 'conn' };
  const pname = (s, k) => E.PILLAR_NAMES[prof(s)][k];

  // ---------- Router ----------
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  window.addEventListener('hashchange', route);
  let lastRouteKey = '';
  function route() {
    closeSheet(true);
    const h = location.hash.replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean);
    let key = 'home';
    if (parts[0] === 'review') { settings.reviewUnlocked = true; saveSettings(); location.replace('#/about'); return; }
    if (parts[0] === 'page') { cur = null; renderPage(parts[1]); key = 'page/' + parts[1]; }
    else if (!settings.betaOk) { cur = null; renderGate(); key = 'gate'; }
    else if (parts[0] === 'new') { cur = null; renderNew(); key = 'new'; }
    else if (parts[0] === 'about') { cur = null; renderAbout(); key = 'about'; }
    else if (parts[0] === 's' && getSpace(parts[1])) {
      cur = getSpace(parts[1]);
      const st = MOVED[parts[2]] || parts[2] || stepsOf(cur)[0].id;
      if (st === 'result') renderResult(); else renderStep(stepsOf(cur).find(x => x.id === st) ? st : stepsOf(cur)[0].id);
      key = 's/' + parts[1] + '/' + st;
    } else { cur = null; renderHome(); }
    if (key !== lastRouteKey) { window.scrollTo(0, 0); const m = $('#main'); m.focus({ preventScroll: true }); }
    if (cur && MOVED[parts[2]]) { const el = $('#at-' + parts[2]); if (el) el.scrollIntoView({ block: 'center' }); }
    lastRouteKey = key;
  }

  // ---------- Score bloom ----------
  function bloom(res, size, opts = {}) {
    const stroke = opts.stroke || Math.max(4, Math.round(size * 0.09)), gap = opts.gap ?? (size < 70 ? 3 : 6);
    const c = size / 2, r = (size - stroke) / 2, C = 2 * Math.PI * r, seg = C / 5;
    let g = '';
    PK.forEach((k, i) => {
      const L = seg - gap, off = -(i * seg + gap / 2), v = res ? res[k] : null;
      g += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${stroke}" stroke-dasharray="${L.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"${v == null ? ' stroke-opacity=".55"' : ''}/>`;
      if (v != null && v > 0) {
        const l = L * v / 20;
        g += `<circle class="petal" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--c-${k})" stroke-width="${stroke}" stroke-dasharray="${opts.anim ? 0 : l.toFixed(2)} ${C.toFixed(2)}" data-len="${l.toFixed(2)}" data-c="${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/>`;
      }
    });
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><g transform="rotate(-90 ${c} ${c})">${g}</g></svg>`;
  }
  // Question Bank rule 6: while a pillar has fewer than 3 inputs, the Index score is shown as a range
  // (what is scored so far, up to that plus 20 for each missing pillar).
  function totalText(sc) {
    const any = PK.some(k => sc.res[k] != null), missing = PK.filter(k => sc.res[k] == null).length;
    return sc.complete ? String(sc.total) : any ? `${sc.total}–${sc.total + 20 * missing}` : '–';
  }
  function bloomBlock(sc, size, opts = {}) {
    const t = totalText(sc);
    const fs = Math.round(size * (t.length > 4 ? 0.2 : t.length > 2 ? 0.24 : 0.3));   // a range ("52–72") gets a smaller size
    return `<div class="bloom" style="width:${size}px;height:${size}px">${bloom(sc.res, size, opts)}<div class="mid"><b style="font-size:${fs}px">${esc(t)}</b>${opts.label ? `<span class="muted" style="font-size:${Math.max(11, Math.round(size * 0.065))}px;margin-top:4px">${opts.label}</span>` : ''}</div></div>`;
  }

  // ---------- Topbar / bottombar ----------
  function setTop(html) { $('#topbar').innerHTML = html; }
  function setBottom(html) {
    const bb = $('#bottombar'); bb.classList.toggle('hidden', !html); $('#bottominner').innerHTML = html || '';
    $('#main').classList.toggle('nobar', !html);
  }
  const brandHtml = `<a class="brand" href="#/" aria-label="JEAME Index, all spaces">${LOGO}<b>JEAME</b><span>Index</span></a>`;

  // ---------- HOME ----------
  // The five pillars as one closed ring, with Jeame standing inside it: what the score measures, before there is a score.
  function pillarRing() {
    const S = 288, w = 44, r = (S - w) / 2, C = 2 * Math.PI * r, L = C / 5 - 6;
    const arcs = PK.map((k, i) => `<circle class="arc" cx="144" cy="144" r="${r}" fill="none" stroke="var(--c-${k})" stroke-width="${w}" stroke-dasharray="${L.toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-(i * C / 5 + 3)).toFixed(1)}" style="--i:${i};--l:${L.toFixed(1)};--c:${C.toFixed(1)}"/>`).join('');
    const icons = PK.map((k, i) => { const a = (-54 + 72 * i) * Math.PI / 180; return `<span style="--i:${i};left:${(50 + r / S * 100 * Math.cos(a)).toFixed(2)}%;top:${(50 + r / S * 100 * Math.sin(a)).toFixed(2)}%">${PIC[k]}</span>`; }).join('');
    return `<div class="ring" aria-hidden="true"><svg viewBox="0 0 ${S} ${S}"><g transform="rotate(-90 144 144)">${arcs}</g></svg>${icons}${guideOn() ? '<canvas id="gCv"></canvas>' : ''}</div>`;
  }
  function renderHome() {
    const list = [...spaces].sort((a, b) => b.updated - a.updated);
    setTop(`${brandHtml}<div class="grow"></div><button class="iconbtn" type="button" data-act="about" aria-label="Settings">${IC.gear}</button>`);
    const add = `<button class="btn primary block" type="button" data-act="new">${IC.plus}Score a space</button>`;
    const foot = `<p class="foot">${IC.lock}<span>Stays on this phone · beta</span>${legalLinks(['privacy', 'terms'])}</p>`;
    // Always the question, the ring with Jeame and one button. Saved spaces follow below it.
    $('#main').innerHTML = `<div class="flow home first${list.length ? ' has' : ''}"><div><h1 class="h1">How well does your space look after you?</h1>
          <p class="lead">Light, quiet, privacy, flexibility and connection, in one score.</p></div>
          ${pillarRing()}
          <div>${add}<button class="btn text block" type="button" data-act="example">See an example</button>${list.length ? '' : foot}</div></div>${list.length ? `<section class="flow home yours" aria-labelledby="yoursH"><h2 class="h1" id="yoursH">Your spaces</h2>${list.map(spaceCard).join('')}${foot}</section>` : ''}`;
    setBottom('');
    { const c = $('#gCv'); if (c) { const g = GD.stand(c, { act: 'idle', at: 0.47 }); setTimeout(() => g.act('wave'), 1300); setTimeout(() => g.act('idle'), 5200); } }
  }
  function spaceCard(s) {
    let sc;
    try { sc = score(s); } catch (e) {   // one bad record must never blank the whole list
      return `<button class="spacecard" type="button" data-open="${esc(s.id)}"><span class="meta"><b>${esc(s.name || s.code || 'Space')}</b><span>Can’t be read. Open it to delete it.</span></span><span class="chev">${IC.chev}</span></button>`;
    }
    const sub = [TYPE_TXT[s.type], s.area, sc.complete ? sc.band : 'In progress'].filter(Boolean).join(' · ');
    return `<button class="spacecard" type="button" data-open="${esc(s.id)}">${bloomBlock(sc, 52)}<span class="meta"><b>${esc(s.name || s.code)}</b><span>${esc(sub)}</span></span><span class="chev">${IC.chev}</span></button>`;
  }

  // ---------- NEW ----------
  let draftType = 'home';
  function renderNew() {
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">New space</div>`);
    const tc = (t, icon, title, sub) => `<button class="typecard" type="button" data-type="${t}" aria-pressed="${draftType === t}">${icon}<b>${title}</b><span>${sub}</span></button>`;
    $('#main').innerHTML = `<div class="flow">
      <h1 class="h1 mid">What are you scoring?</h1>
      <div class="types" role="group" aria-label="Type of space">
        ${tc('home', IC.home, 'Home', 'Flat or house')}
        ${tc('room', IC.room, 'Room', 'In a shared flat')}
        ${tc('cafe', IC.cafe, 'Café', 'Café or bar')}
      </div>
      <div class="grid2"><div class="field"><label for="nName">Name</label><div class="inwrap"><input id="nName" name="spacename" type="text" autocomplete="off" placeholder="My flat" maxlength="60" enterkeyhint="next"></div></div>
      <div class="field"><label for="nArea">Neighbourhood</label><div class="inwrap"><input id="nArea" name="neighbourhood" type="text" autocomplete="off" placeholder="Navigli" maxlength="60" enterkeyhint="done"></div></div></div>
      <p class="tip">${IC.lock}<span>Both optional. No street address.</span></p><div class="hint bad ih" id="nAreaWarn" hidden>${IC.warn}Looks like an address. Neighbourhood only.</div>
      <div class="panel" id="cafeConsent"${draftType === 'cafe' ? '' : ' hidden'}>
        ${tips([[IC.lock, 'Your score stays on your phone. Nothing about your café is published.'], [IC.users, 'No customers or staff in pictures']])}
        <label class="l ok consent"><input type="checkbox" id="nConsent"><span>I own or run this café, or its owner has signed the JEAME café owner agreement.</span></label>
      </div></div>`;
    setBottom(`<button class="btn back" type="button" data-act="home">Cancel</button><button class="btn primary" type="button" data-act="create">Start</button>`);
  }

  // ---------- Field builders ----------
  function numField(path, label, o = {}) {
    const id = 'f-' + path.replace(/\./g, '-'), v = getPath(cur, path);
    return `<div class="field"><label for="${id}">${label}</label><div class="inwrap"><input id="${id}" name="${id}" data-bind="${path}" type="text" inputmode="${o.mode || 'decimal'}" autocomplete="off" spellcheck="false" enterkeyhint="next" placeholder="${esc(o.ph || '')}" value="${esc(v ?? '')}">${o.unit ? `<span class="unit">${o.unit}</span>` : ''}</div>${o.hint ? `<div class="hint">${o.hint}</div>` : ''}<div class="hint bad" data-warn="${path}" hidden></div></div>`;
  }
  // One grid everywhere: 4 columns on a phone. Choices share the row in equal parts (2, 3, 4 or 5 of them).
  const gridOf = n => 'g' + Math.max(1, Math.min(5, n));
  function chipsFor(path, opts, o = {}) {
    const v = getPath(cur, path);
    return `<div class="chips ${gridOf(o.g || opts.length)}${o.cls ? ' ' + o.cls : ''}" role="group"${o.labelledby ? ` aria-labelledby="${o.labelledby}"` : ''}>${opts.map(([label, val, small, icon]) =>
      `<button type="button" class="chip" data-set="${path}" data-val="${esc(val)}"${o.keep ? ' data-keep="1"' : ''} aria-pressed="${v != null && String(v) === String(val)}">${icon || ''}<span>${esc(label)}</span>${small ? `<small>${esc(small)}</small>` : ''}</button>`).join('')}</div>`;
  }
  // a folded part: help, or a second way to answer. Stays open when the step is drawn again.
  const fold = (id, title, html, open) => `<details class="fold" id="fold-${id}"${open ? ' open' : ''}><summary>${title}</summary><div>${html}</div></details>`;
  const badAt = p => { const j = judge(p, getPath(cur, p)); return !!(j && !j.counted); };
  // the questions as shown on the phone; the engine keeps the method's full wording for exports and the report
  const SHORT = {
    L3: 'How bright is it?', L4: 'Sky you can see from your seat', L5: 'Glare by day?', L6: 'Can you make it fully dark?', L7: 'Evening light comfortable?',
    Q3: 'Street or neighbour noise by day?', Q4: 'Noise keeps you up at night?', Q5: 'Calls without raising your voice?',
    P4: 'Can others hear your calls?', P1: 'Somewhere to be fully alone?', P2: 'A door between you and the others?', P3: 'Can people outside see in?', P5: 'Others sleeping in your room?',
    F2: 'Activities in the main room', F3: 'Can you move the furniture yourself?', F4: 'Enough storage?', F5: 'Could it adapt if life changed?',
    C1: 'Walk to the nearest park', C2: 'Food shop, pharmacy, transport ≤ 10 min', C3: 'Greenery you can see', C4: 'Outdoor space', C5: 'Neighbours you know by name',
    CL3: 'How bright is it?', CL4: 'Seats that see outside', CL5: 'Glare at window tables?', CL6: 'Enough light to read?', CL7: 'Evening light comfortable?',
    CS2: 'Sudden loud peaks?', CS3: 'Talk across the table?', CS4: 'Does it echo?', CS5: 'A quieter corner?', CS6: 'Music at the right level?',
    CR2v: 'Seats with something behind?', CR3v: 'Can the next table hear you?', CR4v: 'Room to move?', CR5v: 'Seats away from door and queue?',
    CF1: 'Kinds of seat', CF2: 'Join or move tables?', CF3: 'Comfortable to stay long?', CF4: 'Wheelchair and pram access?', CF5: 'Works all day?',
    CC1: 'Transport ≤ 5 min, walkable street', CC2: 'Park or trees ≤ 5 min', CC3: 'Plants or natural materials?', CC4: 'Seats outside?', CC5: 'Open to the street?', CC6: 'Feels like a local place?',
  };
  // shorter answer labels (same order and points as the engine)
  const OPTS = {
    F2: ['1–2, each its own place', '3, in zones', '3 or more, mixed'], P2: ['Yes', 'Curtain or partial', 'No'],
    CS3: ['Easily', 'Some effort', 'Raised voices'], CR3v: ['No', 'A little', 'Easily'], CF2: ['Easily', 'Staff help', 'No'], CF1: ['5', '4', '3', '2', '1'],
  };
  const HELP = {
    L3: [IC.clock, 'Midday, lights off'], L6: [IC.moon, 'At night, lights off'], Q5: [IC.clock, 'Try a 1-minute call'],
    P4: [IC.users, 'Someone listens next door'], P5: [IC.users, 'Partner doesn’t count'], F2: [IC.info, 'Work, eat, sleep, sport, hobbies'], C3: [IC.eye, 'From your usual seat'],
    CL3: [IC.sun, 'Typical table, daylight'], CL7: [IC.moon, 'After dark'], CS2: [IC.info, 'Grinder, steam, crockery, music'], CS3: [IC.users, 'Normal voice'],
    CF1: [IC.chair, 'Counter, 2-seat, group, lounge, outdoor'], CF3: [IC.info, 'Chair, socket, Wi-Fi'], CF4: [IC.info, 'Enter, sit, toilet'], CF5: [IC.clock, 'Morning, lunch, evening'],
  };
  const qLabel = (code, text) => SHORT[code] || text;
  // where an answer came from, shown as a small tag next to the question
  const SRC = { map: [IC.map, 'Map'], video: [IC.video, 'Video'], photo: [IC.camera, 'Photo'], claude: [IC.spark, 'AI suggestion · check it'], scan: [IC.cube, 'Scan'] };
  const srcTag = src => SRC[src] ? `<span class="tag ${src}">${SRC[src][0]}${SRC[src][1]}</span>` : '';
  function question(code, o = {}) {
    const P = prof(cur), all = [].concat(...PK.map(k => E.Q[P][k]));
    const def = all.find(q => q[0] === code); if (!def) return '';
    const [, text, opts] = def, v = cur.answers[code], h = HELP[code];
    const fl = cur.meta.filled && cur.meta.filled[code];
    const mapTag = fl && String(fl.v) === String(v) ? srcTag(fl.src)
      : cur.meta.mapFilled && cur.meta.mapFilled[code] != null && String(cur.meta.mapFilled[code]) === String(v) ? srcTag('map') : '';
    return `<div class="q${o.check ? ' check' : ''}"><div class="qt"><span id="qt-${code}">${esc(qLabel(code, text))}</span>${mapTag}</div>${h ? `<div class="qhelp">${h[1]}</div>` : ''}<div class="chips ${gridOf(opts.length)}" role="group" aria-labelledby="qt-${code}">${opts.map(([label, pts], j) =>
      `<button type="button" class="chip" data-set="answers.${code}" data-val="${pts}" aria-pressed="${v !== undefined && String(v) === String(pts)}"><span>${esc((OPTS[code] || [])[j] || label)}</span></button>`).join('')}</div></div>`;
  }
  function stepper(path, label, sub, o = {}) {
    const v = getPath(cur, path), min = o.min ?? 0, max = o.max ?? 30;
    return `<div class="stepper"><div class="lbl">${label}${sub ? `<small>${sub}</small>` : ''}</div><div class="ctl">
      <button type="button" data-stepper="${path}" data-d="-1" data-min="${min}" data-max="${max}" aria-label="One fewer: ${esc(label)}">−</button>
      <output data-out="${path}" aria-live="polite">${v == null || v === '' ? '–' : esc(v)}</output>
      <button type="button" data-stepper="${path}" data-d="1" data-min="${min}" data-max="${max}" aria-label="One more: ${esc(label)}">+</button></div></div>`;
  }
  function toolBtn(act, icon, title, sub, res, k, extra = '') {
    return `<button class="tool" type="button" data-act="${act}" style="--k:${kVar(k)}"${extra}><span class="ic">${icon}</span><span class="tx"><b>${title}</b><span>${sub}</span></span>${res ? `<span class="res">${res}</span>` : ''}</button>`;
  }
  const yn = (path, labelId) => chipsFor(path, [['Yes', 'yes'], ['No', 'no']], { labelledby: labelId });

  // ---------- STEP ----------
  let curStep = null;
  // ---------- Jeame, the guide (guide.js): one act and one short line per step; a tap gives the next tip ----------
  const GD = window.JEAMEGuide, guideOn = () => !!GD && settings.guide !== false;
  let guide = null, tipAt = 0, curDrawn = '';
  const tipsOf = () => { const l = GD && cur && GD.linesFor(prof(cur), curStep); return l ? l[1] : []; };
  function guideStrip(stepId) {
    const l = GD && GD.linesFor(prof(cur), stepId); if (!l) return '';
    return `<button class="guide${guideOn() ? '' : ' plain'}" type="button" data-act="tip" aria-describedby="more-tips">${guideOn() ? '<canvas id="gCv" aria-hidden="true"></canvas>' : ''}<span class="say"><span id="say" aria-live="polite">${esc(l[1][tipAt] || l[1][0])}</span></span></button><span class="sr" id="more-tips">Tap for the next tip</span>`;
  }
  function say(text) { const el = $('#say'); if (el && text && el.textContent !== text) el.textContent = text; }
  function nextTip() { const l = tipsOf(); if (!l.length) return; tipAt = (tipAt + 1) % l.length; say(l[tipAt]); if (guide) guide.wake(); }
  function renderStep(stepId) {
    const steps = stepsOf(cur), i = steps.findIndex(x => x.id === stepId), st = steps[i];
    curStep = stepId;
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">${esc(cur.name || cur.code)}</div><button class="scorepill" type="button" data-act="result" aria-label="See the score so far" data-live="pill"></button>`);
    const prog = steps.map((x, j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('');
    const body = (BUILD[prof(cur) + ':' + stepId] || BUILD[stepId])(), two = stepId === 'room';
    let from = null; if (r3) { if (curDrawn === cur.id + stepId) from = r3.where(); r3.destroy(); r3 = null; }
    if (curDrawn !== cur.id + stepId) { r3focus = null; tipAt = 0; }   // iPhones send no focusout when a focused field disappears
    curDrawn = cur.id + stepId; guide = null;
    // phone: one column. Wide screens: 8 columns, the room model on the left four, the fields on the right four.
    $('#main').innerHTML = `<div class="flow${two ? ' two' : ''}" style="--k:${kVar(st.k)}"><div class="pane"><div class="progress" aria-hidden="true">${prog}</div>
      <div class="stephead"><h1 class="h1">${st.title}</h1><span class="stepn" aria-label="Step ${i + 1} of ${steps.length}">${stepId === 'capture' ? 'Optional' : `${i + 1}/${steps.length}`}</span></div>${two ? r3Panel() : guideStrip(stepId)}</div><div class="pane">${body}</div></div>`;
    const next = steps[i + 1];
    setBottom(`<button class="btn back" type="button" data-act="prev" aria-label="${i ? 'Previous step: ' + steps[i - 1].title : 'Back to your spaces'}">${IC.back}</button>` +
      (next ? `<button class="btn primary" type="button" data-act="next" aria-label="Next: ${next.title}"><span class="nx"><small>${stepId === 'capture' && !hasCapture() ? 'Skip to' : 'Next'}</small>${next.title}</span>${IC.next}</button>` : `<button class="btn blue" type="button" data-act="result">${IC.chart}See the score</button>`));
    $$('input[data-bind]').forEach(inp => { if (inp.value.trim()) checkRange(inp.dataset.bind, inp.value.trim()); });   // coming back shows what still needs fixing
    { const host = $('#r3host'); if (host && root3()) r3 = root3().mount(host, { guide: guideOn() && stepId === 'room', from }); const gc = $('#gCv'); if (gc) guide = GD.stand(gc, { act: GD.linesFor(prof(cur), stepId)[0] }); }
    live();
    if (stepId === 'capture') fillCapture();
  }

  // ---------- 3D room guide (from the spike of 16 Dec 2026; Cem: try it on the iPhone) ----------
  let r3 = null, r3focus = null;
  const root3 = () => window.JEAMERoom3D;
  // pinned on the room step (it follows every number); plain, after the direction, on the light step
  function r3Panel(plain) {
    return `<div class="r3${plain ? ' plain' : ''}"><div class="r3host" id="r3host"></div>${plain ? '' : `<button class="r3say" type="button" data-act="tip"><span id="say" aria-live="polite">${esc(tipsOf()[tipAt] || "")}</span></button>`}<div class="r3checks" data-live="r3checks"></div></div>`;
  }
  const hasCapture = () => { const c = (cur.meta && cur.meta.capture) || {}; return !!(c.midday || c.night || c.photos || cur.meta.scan); };
  function r3Update() {
    if (!r3 || !cur || !root3()) return '';
    const m = root3().modelFromSpace(cur); r3.update(m, r3focus);
    return m.checks.map(c => `<div class="r3warn">${IC.warn}<span>${esc(c.t)}</span></div>`).join('');
  }
  function r3KeyOf(path) {
    if (!path) return null;
    if (path === 'room.depth') return 'depth'; if (path === 'room.width') return 'width'; if (path === 'room.ceil') return 'ceil'; if (path === 'room.area') return 'area';
    const m = /^windows\.(\d+)\./.exec(path); if (m) return 'window:' + m[1];
    return null;
  }
  document.addEventListener('focusin', e => { const t = e.target; if (!cur || !t || !t.dataset) return;
    if (t.dataset.bind && GD) say(GD.fieldLine(t.dataset.bind));   // Jeame explains the field you are in
    if (!r3) return;
    const k = t.dataset.bind ? r3KeyOf(t.dataset.bind) : t.dataset.set === 'dir' ? 'dir' : null; r3focus = k; r3.focus(k); });
  document.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.bind) setTimeout(() => { const f = document.activeElement; if (cur && !(f && f.dataset && f.dataset.bind)) say(tipsOf()[tipAt]); }, 60);
    if (!r3) return; r3focus = null; setTimeout(() => { if (r3 && !r3focus) r3.focus(null); }, 50); });
  function rerenderStep() {
    const y = window.scrollY, open = $$('#main details[open]').map(d => d.id).filter(Boolean);
    renderStep(curStep);
    open.forEach(id => { const d = document.getElementById(id); if (d) d.open = true; });
    window.scrollTo(0, y);
  }

  // a short line with an icon, used instead of paragraphs
  const tip = (icon, text) => `<p class="tip">${icon}<span>${text}</span></p>`;
  const tips = list => `<ul class="tips">${list.map(([icon, text]) => `<li>${icon}<span>${text}</span></li>`).join('')}</ul>`;
  // weather and windows while measuring sound ("Dry, closed" means dry weather with the windows closed)
  // The beta asks (legal R34): the automatic weather check is behind FLAGS.weatherLookup.
  const wxField = id => `<div class="field"><span class="lbl" id="lb-${id}">Weather and windows during the reading</span>${chipsFor('answers.' + id, [['Dry, closed', 'dry-closed', '', IC.window], ['Dry, open', 'dry-open', '', IC.winopen], ['Rain', 'rain', '', IC.rain], ['Wind', 'wind', '', IC.wind]], { labelledby: 'lb-' + id, cls: 'stk' })}
    ${FLAGS.weatherLookup ? `<button class="linkbtn ih" type="button" data-act="weather" data-w="${id}">${IC.cloud}<span>Check the weather</span></button>` : ''}</div>`;
  // the check questions only count when a measurement is missing, so they stay folded
  const checkFold = codes => fold('check', `Can’t measure? Answer ${codes.length} questions instead`, codes.map(c => question(c, { check: true })).join(''), codes.some(c => cur.answers[c] != null && !score(cur).replaced.has(c)));

  const BUILD = {
    // ---- Who lives here (homes and single rooms) ----
    who() {
      const isRoom = cur.type === 'room', H = E.household(cur), alone = H.known && H.people === 1;
      return `<button class="btn quiet block" type="button" data-act="alone" aria-pressed="${alone}">${IC.check}${isRoom ? 'Score it as if I lived alone' : 'I live alone'}</button>
        <div class="panel">
          ${stepper('hh.c', 'Couples', '2 people each')}
          ${stepper('hh.a', 'Other adults', '18 or over')}
          ${stepper('hh.t', 'Young people', '12–17')}
          ${stepper('hh.k', 'Children', 'Under 12')}
        </div>
        ${isRoom ? `<div class="field"><span class="lbl" id="lb-rp">Sleeping in your room</span>${chipsFor('roomPeople', [['Just me', '1'], ['Two', '2']], { labelledby: 'lb-rp' })}</div>` : ''}
        ${tip(IC.lock, 'Numbers only: no names, birthdays or genders')}`;
    },
    // ---- The room and its windows, with the 3D model ----
    room() {
      const P = prof(cur), isRoom = cur.type === 'room', ws = cur.windows && cur.windows.length ? cur.windows : (cur.windows = [{}]);
      const rt = P === 'home' && !isRoom ? `<div class="field"><span class="lbl" id="lb-rt">The room you use most</span>${chipsFor('room.type', [['Living', 'living'], ['Bedroom', 'bedroom'], ['Kitchen', 'kitchen'], ['Studio', 'oneroom']], { labelledby: 'lb-rt', keep: true })}</div>` : '';
      const win = (i, k, label, ph) => `<div class="field"><label for="f-windows-${i}-${k}"><span class="sr">Window ${i + 1} </span>${label}</label><div class="inwrap"><input id="f-windows-${i}-${k}" name="win${i}${k}" data-bind="windows.${i}.${k}" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="${ph}" value="${esc(ws[i][k] ?? '')}"><span class="unit">m</span></div></div>`;
      return `${rt}
        <div class="grid2">${numField('room.depth', 'Depth', { unit: 'm', ph: '0.00' })}${numField('room.width', 'Width', { unit: 'm', ph: '0.00' })}
        ${numField('room.ceil', 'Ceiling', { unit: 'm', ph: '2.70' })}${numField('room.area', 'Floor area', { unit: 'm²', ph: 'auto' })}</div>
        <div class="field"><span class="lbl" id="lb-refl">Walls and ceiling</span>${chipsFor('room.refl', [['Light', '0.5'], ['Dark', '0.3']], { labelledby: 'lb-refl', keep: true })}</div>
        <h2 class="h2" id="at-windows">Windows</h2>
        ${ws.map((w, i) => `<div class="wincard">${ws.length > 1 || (cur.winEst || [])[i] ? `<div class="hd"><span class="ih">Window${ws.length > 1 ? ' ' + (i + 1) : ''}${(cur.winEst || [])[i] ? '<span class="tag">Estimated</span>' : ''}</span>${ws.length > 1 ? `<button class="iconbtn sm" type="button" data-act="delwin" data-i="${i}" aria-label="Remove window ${i + 1}">${IC.trash}</button>` : ''}</div>` : ''}
          <div class="grid2 end">${win(i, 'w', 'Width', '0.00')}${win(i, 'h', 'Height', '0.00')}${win(i, 's', 'Off the floor', '0.90')}<div class="field"><button class="btn quiet" type="button" data-act="a4" data-i="${i}">${IC.camera}By photo</button></div></div>
          <div class="hint bad" data-warn="windows.${i}" hidden></div></div>`).join('')}
        ${ws.length < 6 ? `<button class="btn quiet block" type="button" data-act="addwin">${IC.plus}Add a window</button>` : ''}
        <div class="calc" data-live="wincalc"></div>`;
    },
    // ---- Light: which way the window faces, what blocks the sky, then the questions ----
    light() {
      const P = prof(cur), r = cur.room || {}, known = num(r.depth) && num(r.width), band = cur.skyEl != null ? E.bandFromElevation(cur.skyEl) : cur.obst;
      return `<div class="field" id="at-outside"><span class="lbl" id="lb-dir">Which way does the main window face?</span>
          <div class="chips g4" role="group" aria-labelledby="lb-dir">${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map(d => `<button type="button" class="chip" data-set="dir" data-val="${d}" data-keep="1" aria-pressed="${cur.dir === d}" aria-label="${DIRS[d]}"><span>${d}</span></button>`).join('')}</div>
          <button class="btn quiet block" type="button" data-act="compass">${IC.compass}${cur.dirMeasured && cur.dirDeg != null ? `Measured: ${esc(cur.dirDeg)}°` : 'Use the compass'}</button></div>
        ${known ? r3Panel(true) : ''}
        <div class="field"><span class="lbl" id="lb-sky">What blocks the sky outside it?</span><span class="hint">Arm out, count closed fists from eye level up to the rooftops or trees.</span>
          <div class="chips g2 stk" role="group" aria-labelledby="lb-sky">${[['open', 'Under 1 fist'], ['low', '1–2 fists'], ['half', 'About 3 fists'], ['most', '4 fists or more']].map(([v, sm]) =>
            `<button type="button" class="chip" data-set="obst" data-val="${v}" data-keep="1" aria-pressed="${band === v}"><span>${OBST_TXT[v]}</span><small>${sm}</small></button>`).join('')}</div>
          <div class="grid2"><button class="btn quiet" type="button" data-act="sweep">${IC.camera}By camera</button><button class="btn quiet" type="button" data-act="sky">${IC.hand}By tilting</button></div>
          ${cur.skyEl != null ? `<span class="hint ih">${IC.check}Measured: rooftops ${esc(cur.skyEl)}° up${cur.skyline ? ` · ${skyCount(cur.skyline)}` : ''}</span>` : ''}</div>
        <h2 class="h2">${P === 'cafe' ? 'At a typical table' : 'Where you sit most'}</h2>
        ${E.Q[P].light.map(q => question(q[0])).join('')}`;
    },
    // ---- Quiet (homes) ----
    'home:quiet'() {
      const a = cur.answers, full = a.NMODE === 'full';
      return `<div class="panel"><h3>By day</h3><p class="sub">07:00–23:00, in the main room</p>
          ${toolBtn('sound-day', IC.mic, 'Measure 30 seconds', 'Phone on a table, everyone silent', a.Q1 ? nf(num(a.Q1)) + ' dB' : '', 'quiet')}
          ${fold('q1', 'Type a reading instead', numField('answers.Q1', '30-second average', { unit: 'dB(A)', ph: '0', hint: 'Under 30? Type 30.' }), badAt('answers.Q1'))}
          <div data-if="answers.Q1">${wxField('WXD')}</div>
        </div>
        <div class="panel"><h3>At night</h3><p class="sub">After 23:00, where you sleep</p>
          ${toolBtn('sound-night', IC.moon, 'Measure the night', 'On charge, all night or 10 minutes', a.QN1 ? nf(num(a.QN1)) + ' dB' : '', 'quiet')}
          ${fold('qn1', 'Type a reading instead', `${numField('answers.QN1', 'Average', { unit: 'dB(A)', ph: '0' })}
            <div class="field"><span class="lbl" id="lb-nm">How long</span>${chipsFor('answers.NMODE', [['All night', 'full'], ['10 minutes', 'short']], { labelledby: 'lb-nm' })}</div>
            ${full ? numField('answers.QN2', 'Times above 45 dB(A)', { unit: 'times', ph: '0', mode: 'numeric', hint: 'Peaks under 3 s apart count once.' }) : ''}`, badAt('answers.QN1') || badAt('answers.QN2'))}
          <div data-if="answers.QN1">${wxField('WXN')}</div>
        </div>
        ${['Q3', 'Q4', 'Q5'].map(c => question(c)).join('')}`;
    },
    // ---- Sound (cafés) ----
    'cafe:quiet'() {
      const a = cur.answers;
      return `<div class="panel">
          ${toolBtn('sound-cafe', IC.mic, 'Measure 30 seconds', 'Typical table, busiest time', a.CS1 ? nf(num(a.CS1)) + ' dB' : '', 'quiet')}
          ${fold('cs1', 'Type a reading instead', numField('answers.CS1', '30-second average', { unit: 'dB(A)', ph: '0' }), badAt('answers.CS1'))}
          <div data-if="answers.CS1">${wxField('WXD')}</div>
        </div>
        <div class="field"><span class="lbl" id="lb-atmo">The atmosphere it’s going for</span>${chipsFor('answers.CS0', [['Calm', 'calm', 'up to 59 dB'], ['Balanced', 'balanced', '59–65 dB'], ['Lively', 'lively', '65–71 dB']], { labelledby: 'lb-atmo', keep: true, cls: 'stk' })}</div>
        ${['CS2', 'CS3', 'CS4', 'CS5', 'CS6'].map(c => question(c)).join('')}`;
    },
    // ---- Privacy (homes) ----
    'home:privacy'() {
      const a = cur.answers, H = E.household(cur), alone = H.known && H.people === 1;
      return `${!H.known ? `<div class="flag check">${IC.users}<span>Who lives here is empty, so 1 person is counted. <button class="linkbtn" type="button" data-goto="who">Fill it in</button></span></div>` : ''}
        ${alone ? `<div class="flag note">${IC.check}<span>You live alone: rooms and doors get full marks.</span></div>` : `<div class="panel"><h3>Rooms and doors</h3>
          ${stepper('answers.ROOMS', 'Rooms', '', { min: 1 })}
          ${stepper('answers.BEDD', 'Bedrooms with a door')}
          ${stepper('answers.BEDC', 'Bedrooms with a curtain', 'or a sliding panel')}
          <div class="field"><span class="lbl" id="lb-walk">Do you cross a bedroom to reach another room, the bathroom or the front door?</span>${yn('answers.WALK', 'lb-walk')}</div>
          ${fold('rooms', 'What counts as a room?', tips([[IC.check, 'Bedrooms, living and dining rooms, the kitchen'], [IC.ruler, 'At least 4 m² and over 2 m high'], [IC.x, 'Not: bathroom, toilet, hall, storage, work-only room, a kitchen used only for cooking']]))}
        </div>`}
        <div class="panel"><h3>Building opposite</h3><p class="sub">Straight out of the main window, up to 45° each side</p>
          <div class="grid2 end">${numField('answers.ODIST', 'Distance', { unit: 'm', ph: '30 = none' })}<div class="field"><button class="btn quiet" type="button" data-act="map">${IC.map}On the map</button></div></div>
          ${stepper('answers.OFLOOR', 'Your floor', 'Ground floor = 0', { min: 0, max: 60 })}
          ${a.OFLOOR === '0' ? `<div class="field"><span class="lbl" id="lb-ost">Does a window face a street or public path?</span>${yn('answers.OSTREET', 'lb-ost')}</div>` : ''}
          <div class="field" data-if="overlooked"><span class="lbl" id="lb-ofr">Frosted glass, film or a closed sheer curtain on that side?</span>${yn('answers.OFROST', 'lb-ofr')}</div>
        </div>
        ${question('P4')}
        ${checkFold(['P1', 'P2', 'P3', 'P5'])}`;
    },
    // ---- Refuge (cafés) ----
    'cafe:privacy'() {
      return `<div class="grid2 end">${numField('seats', 'Seats', { mode: 'numeric', ph: '0' })}${numField('seatArea', 'Seating floor', { unit: 'm²', ph: '0' })}
        ${numField('answers.CR2N', 'Seats with the back covered', { mode: 'numeric', ph: '0' })}${numField('answers.CR5N', 'Seats 2 m or more from the door and queue', { mode: 'numeric', ph: '0' })}
        ${numField('answers.CR3G', 'Gap between tables', { unit: 'm', ph: '0.00' })}${numField('answers.CR4W', 'Narrowest aisle', { unit: 'm', ph: '0.00' })}</div>
        ${checkFold(['CR2v', 'CR3v', 'CR4v', 'CR5v'])}`;
    },
    // ---- Space (homes) ----
    'home:space'() {
      const isRoom = cur.type === 'room', studio = cur.layout === 'one', one = studio && E.household(cur).people <= 2;
      return `${isRoom ? '' : `<div class="field"><span class="lbl" id="lb-lay">Layout</span>${chipsFor('layout', [['Several rooms', 'multi'], ['Studio flat', 'one']], { labelledby: 'lb-lay', keep: true })}</div>
        ${one ? numField('totArea', 'Total floor area', { unit: 'm²', ph: (cur.room && cur.room.area) ? String(cur.room.area) : '0', hint: 'Bathroom included. Empty = the main room’s area.' })
              : numField('habArea', studio ? 'Living space' : 'Bedrooms + living room + kitchen', { unit: 'm²', ph: '0', hint: 'Not the bathroom, hall or storage' })}`}
        <div class="calc" data-live="spacecalc"></div>
        ${['F2', 'F3', 'F4', 'F5'].map(c => question(c)).join('')}`;
    },
    'cafe:space'() { return `${E.Q.cafe.flex.map(q => question(q[0])).join('')}`; },
    // ---- Connection ----
    conn() {
      const P = prof(cur), nb = cur.meta.nearby;
      return `${toolBtn('nearby', IC.pin, nb ? 'Look again' : 'Find what’s nearby', nb ? 'From OpenStreetMap' : NEARBY_NOTE, '', 'conn')}
        <div data-live="nearby"></div>
        ${E.Q[P].conn.map(q => question(q[0])).join('')}`;
    },
  };

  // ---------- Live panels ----------
  // one line of a calculation: a tick when it passes, a cross when it fails
  const ln = (html, ok) => `<div class="l${ok === true ? ' ok' : ok === false ? ' bad' : ''}">${ok === true ? IC.check : ok === false ? IC.x : ''}<span>${html}</span></div>`;
  const LIVE = {
    r3checks() { return r3Update(); },   // SPIKE: 3D room guide
    pill(sc) { return `${bloom(sc.res, 32, { stroke: 5, gap: 2 })}<b>${esc(totalText(sc))}</b><span>score</span>`; },
    wincalc(sc) {
      const lc = sc.lc, home = prof(cur) === 'home';
      if (lc.ratio == null) return ln(lc.open ? 'Add the depth and width to compare with the floor' : 'Enter at least one window');
      return ln(`Glass <b>${nf(lc.open, 2)} m²</b> = <b>${nf(lc.ratio)}%</b> of the floor`) +
        (home ? ln('Italian minimum 1/8 (12.5%), from your sizes', lc.ratio >= 12.5) : '');
    },
    spacecalc(sc) { return spaceCalcHtml(sc); },
    nearby(sc) { return nearbyHtml(); },
  };
  // follow-up questions appear only when they can change the score (data-if)
  const IFS = { overlooked: () => { const a = cur.answers, d = num(a.ODIST); return a.OFROST != null || (d != null && d < 21) || (a.OFLOOR === '0' && a.OSTREET === 'yes'); } };
  function live() {
    if (!cur) return;
    const sc = score(cur);
    $$('[data-if]').forEach(el => { const k = el.dataset.if; el.hidden = !(IFS[k] ? IFS[k]() : getPath(cur, k)); });
    $$('[data-live]').forEach(el => { const f = LIVE[el.dataset.live]; if (f) { const h = f(sc); el.innerHTML = h; el.classList.toggle('hidden', h === ''); } });
    return sc;
  }

  function lightCalcHtml(sc) {
    const lc = sc.lc, home = sc.P === 'home', L = [];
    if (lc.adf != null) {
      L.push(ln(`Daylight factor <b>${nfx(lc.adf, 2)}%</b> <span class="muted">(θ ${nf(lc.theta, 0)}°, surfaces ${nf(lc.A, 1)} m²)</span>`));
      if (home) L.push(ln('Italian minimum 2%, an estimate', lc.adf >= 2));
      else L.push(ln('European minimum 1.8% (EN 17037)', lc.adf >= 1.8));
      L.push(ln(`${lc.depthFail ? 'Back of the room underlit' : 'Back of the room lit'} <span class="muted">(depth test ${nf(lc.depthLHS, 2)} / ${nf(lc.depthLimit, 2)})</span>`, !lc.depthFail));
    } else if (lc.ratio != null) L.push(ln('Add the room’s depth and the sky for daylight'));
    if (lc.direct != null) L.push(ln(`Direct sun <b>${nf(lc.direct, 0)} kWh/m²</b> a year <span class="muted">(Milan, after what blocks it)</span>`));
    if (lc.ob && lc.ob.measured) L.push(ln(`<span class="muted">Sky by camera: rooftops ${nf(lc.ob.el, 0)}° up${cur && cur.skyline ? ` · ${skyCount(cur.skyline)}` : ''}</span>`));
    return L.join('') || ln('Fill in the room, windows and view for daylight');
  }
  function privCalcHtml(sc) {
    if (!sc.pv) return '';
    const pv = sc.pv, H = pv.H, a = cur.answers, L = [];
    if (!H.known) L.push(ln('Nobody entered: 1 person, so rooms and doors get 4 + 4'));
    else if (H.people === 1) L.push(ln('Lives alone: rooms and doors 4 + 4', true));
    else {
      L.push(ln(`Needs <b>${H.minRooms} rooms</b> <span class="muted">(EU)</span>${pv.ps1 != null ? `, has <b>${Math.floor(num(a.ROOMS))}</b> → <b>${pv.ps1}/4</b>${pv.roomDiff < 0 ? ', overcrowded' : ''}` : '. Count the rooms.'}`, pv.ps1 != null ? pv.roomDiff >= 0 : undefined));
      if (pv.ps2 != null) L.push(ln(`Doors between people → <b>${pv.ps2}/4</b>`));
    }
    if (pv.ps3 != null) L.push(ln(`Building opposite ${nf(pv.dist, 0)} m → <b>${pv.ps3}/4</b> <span class="muted">(21 m+ = 4, 10–21 m = 2${a.OFROST === 'yes' ? ', frosted or sheer: one band up' : ''})</span>`));
    return L.join('');
  }
  function crCalcHtml(sc) {
    const s = sane(cur), r = sc.rf, L = [], sa = num(s.seatArea), st = num(s.seats);
    if (sa && st) L.push(ln(`<b>${nf(sa / st, 2)} m²</b> per seat`));
    if (r) {
      const share = '<span class="muted">(half+ = 4, a quarter to half = 2)</span>';
      if (r.s2 != null) L.push(ln(`Back covered at ${nf(r.s2 * 100, 0)}% of seats → <b>${r.cr2}/4</b> ${share}`));
      if (r.cr3 != null) L.push(ln(`Table gap ${nf(num(cur.answers.CR3G), 2)} m → <b>${r.cr3}/4</b> <span class="muted">(1.5 m+ = 4, 1.2–1.5 m = 2)</span>`));
      if (r.cr4 != null) L.push(ln(`Aisle ${nf(num(cur.answers.CR4W), 2)} m → <b>${r.cr4}/4</b> <span class="muted">(1.2 m+ = 4, 1.0–1.2 m = 2)</span>`));
      if (r.s5 != null) L.push(ln(`Away from door and queue at ${nf(r.s5 * 100, 0)}% → <b>${r.cr5}/4</b> ${share}`));
    }
    if (!st && (cur.answers.CR2N || cur.answers.CR5N)) L.push(ln('Enter the seats to work out the shares'));
    return L.join('');
  }
  function spaceCalcHtml(sc) {
    if (!sc.f1) return '';
    const f = sc.f1, Lm = f.L;
    // engine rules read "3 people, habitable rooms (Art. 2)": show the article next to the decree instead
    const m = /^(.*) \((Art\. \d+)\)$/.exec(Lm.rule) || [null, Lm.rule, ''];
    const what = esc(m[1]), src = `DM 5 July 1975${m[2] ? ', ' + m[2] : ''}`;
    const head = ln(`Italian minimum <b>${Lm.min} m²</b> <span class="muted">(${what}, ${src})</span>`);
    if (!Lm.area) return head + ln(`Enter the ${Lm.basis === 'habitable' ? 'habitable' : Lm.basis === 'bedroom' ? 'room’s' : 'total'} area${Lm.basis === 'bedroom' ? ' in the “Your room” step' : ''}`);
    return head + ln(`This space <b>${nf(Lm.area, 1)} m²</b> = <b>${nfx(f.ratio, 2)}×</b> the minimum`, f.ratio >= 1);
  }
  function nearbyHtml() {
    const nb = cur.meta.nearby; if (!nb) return '';
    const row = (icon, label, x, max) => `<li>${icon}<span class="nm">${label}${x && x.name ? `<small>${esc(x.name)}</small>` : ''}</span><span class="tm">${x ? `${nf(Math.max(1, Math.round(x.min)), 0)} min` : `over ${max} min`}</span></li>`;
    return `<div class="panel"><ul class="nearby">${row(IC.tree, 'Park', nb.park, 20)}${row(IC.cart, 'Food shop', nb.food, 10)}${row(IC.cross, 'Pharmacy', nb.pharmacy, 10)}${row(IC.bus, 'Transport', nb.transport, 10)}</ul>
      ${tip(IC.info, 'Walking estimates. Change an answer below if it looks wrong.')}</div>`;
  }

  // ---------- RESULT ----------
  function renderResult() {
    const sc = score(cur), P = sc.P, bad = badInputs(cur);
    curStep = 'result';
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">${esc(cur.name || cur.code)}</div><button class="iconbtn" type="button" data-act="edit" aria-label="Edit the answers">${IC.edit}</button>`);
    const missing = PK.filter(k => sc.res[k] == null);
    const pbar = k => {
      const v = sc.res[k], d = sc.detail[k];
      return `<button class="pbar" type="button" data-goto="${pillarStep[k]}" style="--k:var(--c-${k});--t:var(--t-${k})"><span class="top"><span class="pn">${PIC[k]}${pname(cur, k)}</span><b>${v == null ? `<small>${k === 'privacy' && P === 'home' && !E.household(cur).known ? 'Who lives here?' : Math.min(3, d.n) + ' of 3 answers'}</small>` : v + '<small>/20</small>'}</b></span>
        <span class="track"><i style="width:${(v || 0) * 5}%"></i></span></button>`;
    };
    const flags = sc.flags.map(f => `<div class="flag ${f.kind}">${f.kind === 'law' ? IC.warn : f.kind === 'note' ? IC.info : f.kind === 'check' ? IC.help : IC.redo}<span>${esc(shortFlag(f.text))}</span></div>`).join('');
    // Fixes: only the ones a JEAME designer approved (engine.js FIXES approved: true). Designer review mode on this phone
    // also lists the drafts, clearly marked, so Cem can read and approve them (legal R20, AI_Label_Wordings).
    const review = reviewOn(), vis = E.visibleFixes(sc.fixes, { preview: review });
    const fixHtml = f => { const appr = f.approved === true, local = !appr && review && settings.approvals && settings.approvals[f.id];
      return `<div class="fix" style="--k:var(--c-${f.pillar})"><span class="fic">${PIC[f.pillar]}</span><span><b>${esc(f.title)}</b><span class="m"><span class="tag">${esc(COST[f.cost] || f.cost)}</span><span class="tag">+${f.pts} ${esc(pname(cur, f.pillar))}</span>${appr ? '' : `<span class="tag warn">${local ? 'Approved on this phone only' : 'Draft · not approved'}</span>`}</span>
        <span class="small muted" style="display:block">${appr ? esc(aiLabel(f.approvedOn)) : 'Draft, not yet approved: only you can see this in review mode. Written with AI help, not yet reviewed by a designer; costs and points are estimates.'}</span>
        ${!appr && review ? `<button class="linkbtn" type="button" data-act="approve" data-id="${esc(f.id)}">${local ? 'Undo approval' : 'Approve this fix'}</button>` : ''}</span></div>`; };
    // the three cheapest first; the rest folded away
    const more = vis.shown.slice(3);
    const fixes = vis.shown.length ? vis.shown.slice(0, 3).map(fixHtml).join('') + (more.length ? `<details class="morefix"><summary>${IC.plus}${more.length} more fix${more.length === 1 ? '' : 'es'}</summary>${more.map(fixHtml).join('')}</details>` : '')
      + `<p class="small muted">${esc(FIX_SMALL)}</p>`
      : vis.waiting ? `<p class="small" style="margin:10px 0">${esc(FIX_NONE)}</p>` : '';
    // an unfinished pillar: go to the step that is missing (Light needs the room sizes first)
    const nextGap = missing[0] && (missing[0] === 'light' && num((cur.room || {}).depth) ? 'light' : pillarStep[missing[0]]);
    $('#main').innerHTML = `<div class="flow two"><div class="pane">
      <section class="result-top" aria-label="Score">
        <div class="scorebox">${guideOn() ? '<canvas id="gCv" aria-hidden="true"></canvas>' : ''}${bloomBlock(sc, 210, { label: sc.complete ? 'out of 100' : totalText(sc).length > 1 ? 'range so far' : '' })}</div>
        <div class="band">${sc.complete ? `${esc(sc.band)}` : 'Not finished yet'}</div>
        ${sc.sentence ? `<p class="sentence">“${esc(sc.sentence)}”</p>` : ''}
        <div class="meta">${[TYPE_TXT[cur.type], cur.area, dateFmt(cur.updated)].filter(Boolean).map(esc).join(' · ')}</div>
        <div class="indic"><span class="small muted">${esc(NOTICE)}</span></div>
      </section></div><div class="pane">
      ${bad.length ? `<div class="flag law">${IC.warn}<span>${bad.length === 1 ? '1 number' : bad.length + ' numbers'} ignored: ${bad.map(b => `${esc(b.label)} “${esc(b.raw)}”`).join(', ')}. <button class="linkbtn" type="button" data-goto="${bad[0].step}">Fix ${bad.length === 1 ? 'it' : 'them'}</button></span></div>` : ''}
      ${P === 'home' && !E.household(cur).known ? `<div class="flag check">${IC.users}<span>Who lives here is empty, so 1 person is counted. <button class="linkbtn" type="button" data-goto="who">Fill it in</button></span></div>` : ''}
      ${P === 'home' && cur.teenRule ? `<div class="flag check">${IC.info}<span>Rule changed: rooms for teenagers are now counted without gender, so this score may differ from before. <button class="linkbtn" type="button" data-goto="who">Check who lives here</button></span></div>` : ''}
      <div class="panel list">${PK.map(pbar).join('')}</div>
      ${flags ? `<h2 class="h2">Worth knowing</h2>${flags}` : ''}
      ${fixes ? `<h2 class="h2">Fixes, cheapest first${review ? ' <span class="tag warn">Designer review</span>' : ''}</h2><div class="panel list">${fixes}</div>` : ''}
      ${P === 'cafe' ? tip(IC.lock, 'Your score stays on your phone. Nothing about your café is published. Share it only as “Indicative JEAME Index beta score”, in full, without the café’s name.') : ''}
      <details class="fold" id="fold-how"><summary>How it was worked out</summary><div>
        <div class="calc">${lightCalcHtml(sc)}</div>
        ${P === 'home' ? `<div class="calc">${spaceCalcHtml(sc) || ln('No area yet')}</div><div class="calc">${privCalcHtml(sc)}</div>` : `<div class="calc">${crCalcHtml(sc) || ln('No refuge measurements yet')}</div>`}
        ${breakdownHtml(sc)}
      </div></details>
      <div class="field"><label for="f-notes">Notes</label><div class="inwrap"><textarea id="f-notes" name="notes" data-bind="notes" autocomplete="off" placeholder="Anything wrong or surprising?">${esc(cur.notes || '')}</textarea></div></div>
      <div class="grid2">
        <button class="btn quiet" type="button" data-act="export-one">${IC.down}Save file</button>
        <button class="btn quiet danger" type="button" data-act="delete">${IC.trash}Delete</button>
        ${review ? `<button class="btn quiet" type="button" data-act="debug">${IC.copy}Test report</button>` : ''}
      </div></div></div>`;
    setBottom(missing.length ? `<button class="btn primary" type="button" data-goto="${nextGap}"><span class="nx"><small>Continue</small>${pname(cur, missing[0])}</span>${IC.next}</button>` : '');
    { const c = $('#gCv'); if (c) { const g = GD.stand(c, { act: 'idle', at: 0.5 }); setTimeout(() => g.act(sc.complete ? 'jump' : 'think'), 700); if (sc.complete) setTimeout(() => g.act('wave'), 2300); } }
    // The one orchestrated moment: the five petals grow in. The final ring is already drawn, so if the
    // animation is skipped (reduced motion, old browser) nothing is lost.
    if (document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches) $$('.result-top .petal').forEach((p, i) => {
      if (p.animate) p.animate([{ strokeDasharray: `0 ${p.dataset.c}` }, { strokeDasharray: `${p.dataset.len} ${p.dataset.c}` }],
        { duration: 900, delay: i * 90, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
  }
  // Measured = a phone reading (sound). Calculated = worked out from the sizes and counts you typed (legal R21 wording).
  function isMeasured(code) { return ['Q1', 'QN1', 'QN2', 'CS1'].includes(code); }
  function isCalculated(code) { return ['L1', 'L2', 'CL1', 'CL2', 'F1', 'PS1', 'PS2', 'PS3', 'CR1', 'CR2', 'CR3', 'CR4', 'CR5'].includes(code); }
  // Exact wordings from the Legal team's AI_Label_Wordings (section 3)
  const FIX_SMALL = 'Points are an estimate until our pilot measures them. Check with your landlord or building manager before changes.';
  const FIX_NONE = 'No checked fix for this yet. A JEAME designer is working on it.';
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const aiLabel = on => { const m = /^(\d{4})-(\d{2})/.exec(on || ''); const when = m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '[month year]';
    return `Drafted with AI help · reviewed and approved by Cem Izgi, JEAME designer · ${when} · costs and points are estimates`; };
  const CALC_LABEL = {
    L1: 'Daylight factor', L2: 'Direct sun', CL1: 'Daylight factor', CL2: 'Direct sun', F1: 'Floor area vs. the Italian minimum (estimate)',
    PS1: 'Rooms for the household', PS2: 'Doors between people', PS3: 'Distance to the facing building', CR1: 'Floor area per seat',
    CR2: 'Seats with the back covered', CR3: 'Gap between tables', CR4: 'Narrowest aisle', CR5: 'Seats away from door and queue',
    Q1: 'Day sound', QN1: 'Night sound', QN2: 'Night peaks above 45 dB', CS1: 'Sound at a busy time'
  };
  // the engine's notes, shortened for the phone (the export and the report keep the full text)
  const FLAG_SHORT = {
    // the "may be below the Italian minimum" flags are shown in full (legal R21): no short version
    'Fails the BRE room-depth test: the back of the room is underlit.': 'The back of the room is underlit.',
    'Night peaks are only scored after a full-night reading, so they are left out.': 'Night peaks only count after a whole night.',
    'Night reading not done yet: Quiet is based on the day reading and answers only (lower confidence).': 'No night reading yet.',
    'Rooms entered, but not who lives here: add the household to score the room count and the doors.': 'Add who lives here to score rooms and doors.',
  };
  function shortFlag(t) {
    const m = /^Measurement and answer disagree: (\w+) measured (\S+) points, but your answer to (\w+) gives (\S+)\./.exec(t);
    if (m) return `${CALC_LABEL[m[1]] || m[1]}: measured ${m[2]}, your answer ${m[4]}. Add a note why.`;
    const w = /^(Day sound|Sound|Night sound) reading taken in (rain|strong wind)/.exec(t);
    if (w) return `${w[1]} taken in ${w[2] === 'rain' ? 'rain' : 'wind'}. Redo it on a dry, calm ${w[1] === 'Night sound' ? 'night' : 'day'}.`;
    return FLAG_SHORT[t] || t;
  }
  function breakdownHtml(sc) {
    const all = [].concat(...PK.map(k => E.Q[sc.P][k]));
    const label = c => CALC_LABEL[c] || SHORT[c] || (all.find(q => q[0] === c) || [, c])[1];
    let h = '<table class="breakdown"><tbody>';
    for (const k of PK) {
      h += `<tr class="head" style="--k:var(--c-${k});--t:var(--t-${k})"><td><span class="pn">${PIC[k]}${pname(cur, k)}</span></td><td class="p">${sc.res[k] == null ? '–' : sc.res[k] + ' / 20'}</td></tr>`;
      for (const [c, p, m] of sc.pillars[k]) {
        const mapped = cur.meta.mapFilled && cur.meta.mapFilled[c] != null && String(cur.meta.mapFilled[c]) === String(cur.answers[c]);
        h += `<tr><td>${esc(label(c))}${isMeasured(c) ? '<span class="tag measured">Measured</span>' : isCalculated(c) ? '<span class="tag">Calculated</span>' : mapped ? '<span class="tag map">Map</span>' : ''}</td><td class="p">${p} / ${m}</td></tr>`;
      }
      if (!sc.pillars[k].length) h += '<tr><td class="muted">Nothing yet</td><td></td></tr>';
    }
    h += '</tbody></table>';
    h += '<p class="small muted">Measured (phone reading) · Calculated (from your sizes) · Map · Your answer (no tag)</p>';
    const rep = [...sc.replaced];
    if (rep.length) h += `<p class="small muted">Not scored, a measurement replaces them: ${rep.map(c => esc(label(c))).join(', ')}.</p>`;
    return h;
  }

  // ---------- ABOUT / SETTINGS ----------
  function renderAbout() {
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">Settings</div>`);
    const st = E.selfTest();
    const key = PK.map(k => `<span style="--k:var(--c-${k})">${PIC[k]}<b>${E.PILLAR_NAMES.home[k]}</b></span>`).join('');
    const nApproved = Object.values(E.FIXES).filter(f => f.approved === true).length, nAll = Object.keys(E.FIXES).length;
    const local = Object.keys(settings.approvals || {});
    const row = (attr, icon, title, sub, res = '') => `<button class="tool" type="button" ${attr}><span class="ic">${icon}</span><span class="tx"><b>${title}</b><span>${sub}</span></span>${res}<span class="chev">${IC.chev}</span></button>`;
    $('#main').innerHTML = `<div class="flow">
      <h1 class="h1">Settings</h1>
      <h2 class="h2">Your data</h2>
      ${tip(IC.lock, 'Only on this phone. Save a file now and then.')}
      <div class="grid2"><button class="btn quiet" type="button" data-act="export-json">${IC.down}Save JSON</button><button class="btn quiet" type="button" data-act="export-csv">${IC.down}Save CSV</button>
        <label class="btn quiet" for="importFile">${IC.up}Import</label><button class="btn quiet danger" type="button" data-act="wipe">${IC.trash}Delete all</button></div>
      <input id="importFile" type="file" accept="application/json,.json" class="sr">
      ${tip(IC.clock, 'Pictures are deleted the first time you open the app once 30 days have passed since they were saved in it.')}
      <h2 class="h2">Make readings more exact</h2>
      <div class="rows">${row('data-act="calibrate"', IC.mic, 'Microphone', settings.micCalibrated ? `Calibrated, offset ${nf(settings.micOffset, 0)} dB` : 'Not calibrated. Match a sound meter once.')}
        ${row('data-act="camcal"', IC.camera, 'Camera', settings.camFov ? `Calibrated, ${nf(settings.camFov, 0)}°` : `Typical value, ${nf(SK.DEFAULT_LONG_FOV, 0)}°. Match a level edge once.`)}</div>
      ${FLAGS.ai ? `<h2 class="h2">AI suggestions</h2>
      <div class="panel">
        ${tips([[IC.spark, 'Optional. Suggests answers from your pictures.'], [IC.lock, 'Pictures are sent only when you tap Send']])}
        <div class="field"><label for="setCode">Access code</label><div class="inwrap"><input id="setCode" type="password" autocomplete="off" value="${esc(settings.visionCode || '')}" placeholder="not set"></div></div></div>` : ''}
      <h2 class="h2">Guide</h2>
      <div class="chips g1" role="group" aria-label="Jeame, the guide"><button type="button" class="chip" data-act="guide" aria-pressed="${guideOn()}">Jeame shows the way: ${guideOn() ? 'on' : 'off'}</button></div>
      <h2 class="h2">About</h2>
      <div class="rows">${row('data-act="example"', IC.eye, 'See the example', st.ok ? `Engine check passed: ${st.score.total}, ${esc(st.score.band)}` : 'Engine check failed: ' + esc(st.errors.join('; ')))}
        ${PAGE_LIST.map(([id, en]) => row(`data-page="${id}"`, IC.file, esc(en), id === 'rights' ? 'Export, delete, ask us' : 'English · Italiano')).join('')}</div>
      ${fold('score', 'How the score works', `<div class="pillar-key" aria-label="The five pillars">${key}</div>
        <div class="bands" aria-label="Bands: under 50 Poor, 50 Fair, 70 Good, 85 Exceptional"><span>Poor<b>0</b></span><span>Fair<b>50</b></span><span>Good<b>70</b></span><span>Exceptional<b>85</b></span></div>
        ${tips([[IC.chart, 'Each pillar out of 20. It counts from 3 inputs.'], [IC.cafe, 'Cafés: Sound and Refuge instead of Quiet and Privacy'], [IC.info, NOTICE]])}
        <p class="small muted">BRE daylight · PVGIS sun · DM 5 July 1975 · Eurostat · WHO noise</p>`)}
      ${settings.reviewUnlocked ? `<h2 class="h2">Designer review <span class="tag warn">Internal</span></h2>
      <div class="panel">
        ${tips([[IC.check, `${nApproved} of ${nAll} fixes approved in the app`], [IC.eye, 'Review mode lists the drafts on the result screen, marked as drafts'], [IC.info, 'Approvals here stay on this phone. Copy them to the dev team for engine.js.']])}
        <div class="chips g1" role="group" aria-label="Designer review mode"><button type="button" class="chip" data-act="review" aria-pressed="${reviewOn()}">${reviewOn() ? 'Review mode on' : 'Review mode off'}</button></div>
        ${local.length ? `<button class="btn quiet block" type="button" data-act="copy-approvals">${IC.copy}Copy ${local.length} approval${local.length === 1 ? '' : 's'} for engine.js</button>` : ''}</div>` : ''}
      <p class="small muted">App ${APP_VERSION} · method ${E.METHOD_VERSION} · ${CREDITS}${FLAGS.weatherLookup ? ' · Weather data by Open-Meteo.com (CC BY 4.0)' : ''}</p></div>`;
    setBottom('');
  }
  const CREDITS = 'map data © OpenStreetMap contributors, available under the Open Database License (ODbL) · Solar data: PVGIS © European Union · Map library: Leaflet (BSD-2-Clause)';
  const reviewOn = () => !!(settings.reviewUnlocked && settings.review);

  // ---------- In-app legal pages (drafts from the Legal team, legal.js) ----------
  const PAGE_LIST = [['keep', 'What we keep', 'Cosa conserviamo'], ['privacy', 'Privacy notice', 'Informativa privacy'], ['terms', 'Beta terms', 'Condizioni della beta'],
    ['storage', 'Cookies and storage', 'Cookie e memoria'], ['who', 'Who we are', 'Chi siamo'], ['rights', 'Your rights and how to delete', 'I tuoi diritti e come cancellare']];
  // dev team wording from Privacy notice section 6 (legal check needed); the drafts have no in-app page for this
  const RIGHTS = {
    en: `<p><b>Your scans are only on this phone, so you control them yourself:</b></p><ul>
      <li><b>See and copy:</b> Settings → Save everything → JSON or CSV.</li>
      <li><b>Correct:</b> open a space and change any answer.</li>
      <li><b>Delete one space and its pictures:</b> open it → Delete.</li>
      <li><b>Delete one picture:</b> the space's first step → the bin on the picture.</li>
      <li><b>Delete everything:</b> Settings → Delete everything. It removes every space, picture and setting, and the app's offline copy, from this phone.</li>
      <li>Pictures are also deleted the first time you open the app once 30 days have passed since they were saved in it.</li></ul>
      <p>JEAME never receives your scans, so we cannot see, recover or delete them for you.</p>
      <p><b>Data we do hold</b> (only emails you send us): you can ask for access, correction, deletion, restriction, objection or portability (GDPR arts 15–22). Write to <span class="fill">[privacy email]</span>. We answer within one month.</p>
      <p>You can complain to the Garante per la protezione dei dati personali (www.garanteprivacy.it) or the authority where you live or work.</p>`,
    it: `<p><b>Le tue scansioni sono solo su questo telefono: le gestisci tu.</b></p><ul>
      <li><b>Vedere e copiare:</b> Impostazioni → Salva tutto → JSON o CSV.</li>
      <li><b>Correggere:</b> apri uno spazio e cambia una risposta.</li>
      <li><b>Cancellare uno spazio e le sue immagini:</b> aprilo → Elimina.</li>
      <li><b>Cancellare un'immagine:</b> primo passo dello spazio → il cestino sull'immagine.</li>
      <li><b>Cancellare tutto:</b> Impostazioni → Cancella tutto. Elimina da questo telefono ogni spazio, immagine e impostazione, e la copia offline dell'app.</li>
      <li>Le immagini vengono cancellate anche la prima volta che apri l'app dopo che sono passati 30 giorni da quando sono state salvate.</li></ul>
      <p>JEAME non riceve mai le tue scansioni: non possiamo vederle, recuperarle o cancellarle al posto tuo.</p>
      <p><b>Dati che conserviamo</b> (solo le email che ci invii): puoi chiedere accesso, rettifica, cancellazione, limitazione, opposizione o portabilità (artt. 15–22 GDPR). Scrivi a <span class="fill">[email privacy]</span>. Rispondiamo entro un mese.</p>
      <p>Puoi presentare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it) o all'autorità del luogo in cui vivi o lavori.</p>`,
  };
  const pageHtml = (id, lang) => id === 'rights' ? RIGHTS[lang] : ((window.JEAMELegal || {})[id] || {})[lang] || '';
  const legalLinks = (ids, lang = 'en') => `<span class="legal-links">${PAGE_LIST.filter(p => !ids || ids.includes(p[0])).map(([id, en, it]) => `<button class="linkbtn" type="button" data-page="${id}">${esc(lang === 'it' ? it : en)}</button>`).join('')}</span>`;
  function renderPage(id) {
    const p = PAGE_LIST.find(x => x[0] === id) || PAGE_LIST[0], lang = settings.lang === 'it' ? 'it' : 'en';
    setTop(`<button class="iconbtn" type="button" data-act="${settings.betaOk ? 'about' : 'home'}" aria-label="Back">${IC.back}</button><div class="grow where">${esc(lang === 'it' ? p[2] : p[1])}</div>`);
    $('#main').innerHTML = `<div class="flow">
      <div class="chips g2" role="group" aria-label="Language"><button type="button" class="chip" data-lang="en" aria-pressed="${lang === 'en'}">English</button><button type="button" class="chip" data-lang="it" aria-pressed="${lang === 'it'}">Italiano</button></div>
      <h1 class="h1">${esc(lang === 'it' ? p[2] : p[1])}</h1>
      <div class="flag check">${IC.info}<span>${lang === 'it' ? 'Bozza in revisione: le parti tra [parentesi] sono ancora da completare.' : 'Draft under review: parts in [brackets] are still to be filled in.'}</span></div>
      <article class="legal" lang="${lang}">${pageHtml(p[0], lang)}</article>
      ${legalLinks(null, lang)}</div>`;
    setBottom('');
  }
  // Before first use: what we keep, 18+ and the beta terms (Beta_Terms red note: "By starting, you confirm…")
  function renderGate() {
    const lang = settings.lang === 'it' ? 'it' : 'en', it = lang === 'it';
    setTop(`${brandHtml}<div class="grow"></div><button class="linkbtn" type="button" data-lang="${it ? 'en' : 'it'}">${it ? 'English' : 'Italiano'}</button>`);
    // short first, the full list one tap away on the same screen (a layered notice); the terms and the privacy notice are linked
    $('#main').innerHTML = `<div class="flow gate" lang="${lang}">
      <h1 class="h1">${it ? 'La tua scansione resta su questo telefono' : 'Your scan stays on this phone'}</h1>
      ${tips(it ? [[IC.lock, 'JEAME non riceve mai le tue risposte, i suoni o le immagini.'], [IC.map, 'La mappa e “Find what’s nearby” vanno online solo se le tocchi.'], [IC.trash, 'Puoi cancellare tutto in qualsiasi momento.']]
        : [[IC.lock, 'JEAME never receives your answers, sounds or pictures.'], [IC.map, 'The map and “Find what’s nearby” go online only if you tap them.'], [IC.trash, 'You can delete everything at any time.']])}
      ${fold('keep', it ? 'Tutto quello che conserviamo e inviamo' : 'Everything we keep and send', `<article class="legal">${pageHtml('keep', lang)}</article>`)}
      <p class="confirm">${it ? 'Iniziando, confermi di avere almeno 18 anni e di accettare le condizioni della beta.' : 'By starting, you confirm you are 18 or over and accept the beta terms.'}</p>
      ${legalLinks(['terms', 'privacy'], lang)}</div>`;
    setBottom(`<button class="btn primary" type="button" data-act="accept">${it ? 'Inizia' : 'Start'}</button>`);
  }

  // ---------- Sheet ----------
  let sheetCleanup = null, sheetReturn = null;
  // While a sheet is open the page behind it is inert (no focus, no screen reader), Tab stays inside the sheet,
  // and closing it puts the focus back on the button that opened it (dev team fix).
  const behind = () => [$('#app'), $('#bottombar'), $('.skip')].filter(Boolean);
  function openSheet(title, html, cleanup) {
    const opener = document.activeElement;
    closeSheet(true);
    sheetReturn = opener && opener !== document.body ? opener : null;
    behind().forEach(el => { el.inert = true; el.setAttribute('aria-hidden', 'true'); });
    const sh = $('#sheet'), sc = $('#scrim');
    sh.innerHTML = `<div class="grab" aria-hidden="true"></div><div class="shead"><h2 id="sheetTitle">${title}</h2><button class="iconbtn" type="button" data-act="close-sheet" aria-label="Close">${IC.close}</button></div><div id="sheetBody">${html}</div>`;
    sh.classList.remove('hidden'); sc.classList.remove('hidden');
    requestAnimationFrame(() => { sh.classList.add('show'); sc.classList.add('show'); });
    sheetCleanup = cleanup || null;
    document.documentElement.style.overflow = 'hidden';
    setTimeout(() => { const f = $('#sheet .shead .iconbtn'); f && f.focus({ preventScroll: true }); }, 60);
    return $('#sheetBody');
  }
  function closeSheet(instant) {
    if (sheetCleanup) { try { sheetCleanup(); } catch (e) {} sheetCleanup = null; }
    const sh = $('#sheet'), sc = $('#scrim');
    if (sh.classList.contains('hidden')) return;
    sh.classList.remove('show'); sc.classList.remove('show');
    document.documentElement.style.overflow = '';
    behind().forEach(el => { el.inert = false; el.removeAttribute('aria-hidden'); });
    const back = sheetReturn; sheetReturn = null;
    if (back && back.isConnected && !instant) back.focus({ preventScroll: true });
    const done = () => { sh.classList.add('hidden'); sc.classList.add('hidden'); sh.innerHTML = ''; };
    if (instant) done(); else setTimeout(done, 280);
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || $('#sheet').classList.contains('hidden')) return;
    const f = $$('#sheet button:not([disabled]), #sheet input:not([disabled]):not(.sr), #sheet label[for], #sheet select, #sheet textarea, #sheet [href], #sheet [tabindex]:not([tabindex="-1"])').filter(x => x.offsetParent || x === document.activeElement);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !$('#sheet').contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !$('#sheet').contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  });
  $('#scrim').addEventListener('click', () => closeSheet());
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').classList.contains('hidden')) closeSheet(); });

  function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }
  function confirmSheet(title, text, okLabel, onOk) {
    const b = openSheet(title, `<p>${text}</p><div class="grid2" style="margin-top:14px"><button class="btn quiet" type="button" data-act="close-sheet">Cancel</button><button class="btn danger" type="button" id="cfOk">${okLabel}</button></div>`);
    $('#cfOk', b).addEventListener('click', () => { closeSheet(true); onOk(); });
  }

  // ---------- Tool: sound meter ----------
  const MIN_DAY_SECS = 25, FULL_NIGHT_MIN = 6 * 3600;
  function openSound(mode) {   // 'day' | 'night' | 'cafe' | 'calibrate'
    if (!SN.SoundMeter.supported()) { toast('No microphone in this browser. Type a reading instead.', 4200); return; }
    const titles = { day: 'Day sound', night: 'Night sound', cafe: 'Busy-time sound', calibrate: 'Calibrate' };
    const how = {
      day: [[IC.mic, 'Face up on a table in the main room'], [IC.users, 'Everyone silent'], [IC.clock, '30 seconds']],
      night: [[IC.moon, 'Near the bed, on charge'], [IC.eye, 'Keep this page open. Face down is fine.'], [IC.clock, 'All night or 10 minutes']],
      cafe: [[IC.chair, 'On a typical table, busiest time'], [IC.users, 'Carry on as normal'], [IC.clock, '30 seconds']],
      calibrate: [[IC.mic, 'Next to a sound meter you trust'], [IC.sound, 'Steady noise: a fan or a running tap'], [IC.check, 'Adjust until both match']],
    };
    let nightLen = cur && cur.answers.NMODE === 'short' ? 'short' : 'full';
    const meter = new SN.SoundMeter({ offset: settings.micOffset });
    let release = () => {}, running = false, doneAt = null, interrupted = false, savedLen = null;
    // Question Bank: day and café readings are 30 s; a night reading is 10 minutes or a whole night (dev team fix:
    // shorter readings were saved as if complete). FULL_NIGHT_MIN is a JEAME choice, see the dev report.
    const body = openSheet(titles[mode], `
      ${tips(how[mode])}
      ${mode === 'night' ? `<div class="chips" role="group" aria-label="Length" id="nLen" style="margin:8px 0 4px"><button type="button" class="chip" data-len="full" aria-pressed="${nightLen === 'full'}">${IC.moon}All night</button><button type="button" class="chip" data-len="short" aria-pressed="${nightLen === 'short'}">${IC.clock}10 minutes</button></div>` : ''}
      <div class="meter" aria-live="off"><span class="n" id="mNow">–</span> <span class="u">dB(A) now</span></div>
      <div class="mtrack"><i id="mPin" style="left:0%"></i></div><div class="mscale"><span>20</span><span>40</span><span>60</span><span>80</span><span>100</span></div>
      <div class="stats"><div><b id="mAvg">–</b><span>Average</span></div><div><b id="mMax">–</b><span>Loudest</span></div><div><b id="mThird">–</b><span id="mThirdL">${mode === 'night' ? 'Above 45 dB' : 'Time'}</span></div></div>
      ${mode === 'calibrate' ? `<div class="row between" style="margin:4px 0 12px"><button class="btn quiet sm" type="button" data-cal="-5">−5</button><button class="btn quiet sm" type="button" data-cal="-1">−1</button><span class="tnum">Offset <b id="calOff">${nf(meter.offset, 0)}</b></span><button class="btn quiet sm" type="button" data-cal="1">+1</button><button class="btn quiet sm" type="button" data-cal="5">+5</button></div>` : ''}
      <p class="small muted" id="mMsg" role="status">${settings.micCalibrated || mode === 'calibrate' ? 'Readings are indicative.' : 'Not calibrated: may be a few dB off.'}</p>
      <div class="grid2" style="margin-top:8px"><button class="btn primary" type="button" id="mGo">${IC.mic}Start</button><button class="btn blue" type="button" id="mUse" disabled>${IC.check}${mode === 'calibrate' ? 'Save offset' : 'Use reading'}</button></div>`,
      () => { meter.stop(); release(); document.removeEventListener('visibilitychange', onVis); });
    const els = { now: $('#mNow', body), pin: $('#mPin', body), avg: $('#mAvg', body), max: $('#mMax', body), third: $('#mThird', body), msg: $('#mMsg', body), go: $('#mGo', body), use: $('#mUse', body) };
    const limit = mode === 'night' ? (nightLen === 'short' ? 600 : null) : mode === 'calibrate' ? null : 30;
    let lim = limit;
    const fmtT = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
    function onVis() { if (running && document.visibilityState === 'hidden') interrupted = true; }
    document.addEventListener('visibilitychange', onVis);
    meter.onLevel = m => {
      els.now.textContent = nf(m.level, 0);
      els.pin.style.left = Math.max(0, Math.min(100, (m.level - 20) / 80 * 100)) + '%';
      els.avg.textContent = m.laeq != null ? nf(m.laeq) : '–';
      els.max.textContent = m.max != null ? nf(m.max, 0) : '–';
      els.third.textContent = mode === 'night' ? String(m.peaks) : fmtT(m.elapsed);
      if (mode === 'night') els.msg.textContent = `Measuring ${fmtT(m.elapsed)}${lim ? ' of 10:00' : ''}.${interrupted ? ' The screen went off: part may be missing.' : ''}`;
      else if (lim) els.msg.textContent = `${Math.max(0, Math.ceil(lim - m.elapsed))} s left`;
      if (lim && m.elapsed >= lim) finish();
    };
    function finish() {
      if (!running) return; running = false; doneAt = Date.now();
      const avg = meter.laeq; meter.stop(); release();
      els.go.innerHTML = IC.redo + 'Again'; els.go.classList.remove('primary'); els.go.classList.add('quiet');
      if (mode === 'calibrate') { els.use.disabled = false; els.msg.textContent = 'Stopped. Save once both meters matched.'; return; }
      if (avg == null) { els.msg.textContent = 'No sound came through. Check the microphone permission.'; return; }
      const secs = meter.elapsed;
      if (mode !== 'night' && secs < MIN_DAY_SECS) { els.msg.textContent = `Too short (${Math.floor(secs)} s): a reading needs 30 seconds. Tap Again.`; return; }
      if (mode === 'night' && secs < 600) { els.msg.textContent = `Too short (${fmtT(secs)}): a night reading needs at least 10 minutes. Tap Again.`; return; }
      savedLen = mode === 'night' ? (nightLen === 'full' && secs >= FULL_NIGHT_MIN ? 'full' : 'short') : null;
      els.use.disabled = false;
      let v = Math.round(avg * 10) / 10; if (mode !== 'cafe' && v < 30) v = 30;
      els.use.innerHTML = IC.check + esc(`Use ${nf(v)} dB` + (savedLen === 'full' ? `, ${meter.peaks} peaks` : ''));
      els.use.dataset.v = v;
      els.msg.textContent = (mode !== 'cafe' && avg < 30 ? 'Under 30 dB, too quiet for phones: saved as 30. ' : '')
        + (mode === 'night' && nightLen === 'full' && savedLen === 'short' ? `Stopped before ${FULL_NIGHT_MIN / 3600} hours: saved as a short reading, peaks not counted.` : 'Done.');
    }
    async function start() {
      try {
        els.go.disabled = true; els.msg.textContent = 'Asking for the microphone…';
        meter.offset = settings.micOffset;
        await meter.start();
        running = true; interrupted = false; els.go.disabled = false; els.use.disabled = mode !== 'calibrate';
        els.go.innerHTML = IC.close + 'Stop'; els.go.classList.add('primary'); els.go.classList.remove('quiet');
        els.msg.textContent = 'Listening…';
        if (mode === 'night') { lim = nightLen === 'short' ? 600 : null; release = await SN.keepAwake(); }
      } catch (e) {
        els.go.disabled = false;
        els.msg.textContent = e && e.name === 'NotAllowedError' ? 'Microphone blocked. Allow it in the browser settings' + (mode === 'calibrate' ? '.' : ', or type a reading.') : 'The microphone didn’t start: ' + (e && e.message ? e.message : e);
      }
    }
    els.go.addEventListener('click', () => { if (running) finish(); else start(); });
    $$('[data-len]', body).forEach(b => b.addEventListener('click', () => {
      if (running) return; nightLen = b.dataset.len; $$('[data-len]', body).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    }));
    $$('[data-cal]', body).forEach(b => b.addEventListener('click', () => {
      meter.offset = Math.max(60, Math.min(160, meter.offset + Number(b.dataset.cal))); $('#calOff', body).textContent = nf(meter.offset, 0);
    }));
    els.use.addEventListener('click', () => {
      if (mode === 'calibrate') { settings.micOffset = meter.offset; settings.micCalibrated = true; saveSettings(); closeSheet(); toast('Microphone calibrated.'); renderAbout(); return; }
      const v = String(els.use.dataset.v), a = cur.answers;
      const rec = { laeq: meter.laeq, max: meter.max, min: meter.min, secs: Math.round(meter.elapsed), peaks: meter.peaks, offset: meter.offset, calibrated: !!settings.micCalibrated, at: doneAt, interrupted };
      cur.meta.sound = cur.meta.sound || {};
      if (mode === 'day') { a.Q1 = v; cur.meta.sound.day = rec; }
      else if (mode === 'cafe') { a.CS1 = v; cur.meta.sound.cafe = rec; }
      else { a.QN1 = v; a.NMODE = savedLen || 'short'; if (savedLen === 'full') a.QN2 = String(meter.peaks); else delete a.QN2; cur.meta.sound.night = rec; }
      touch(); closeSheet(); rerenderStep(); toast('Reading saved.');
    });
  }

  // ---------- Capture: guided videos, photos, LiDAR scan, suggestions ----------
  // Pictures stay in this browser (IndexedDB). They leave the phone only through "Analyse with Claude", after a yes.
  // The AI function address is left out of the beta build (legal N2). Put it back here only when FLAGS.ai is switched on
  // after its checks (DPIA, processor terms, EU region), together with its host in the CSP.
  const VISION_URL = '';
  const qDef = (code, s = cur) => [].concat(...PK.map(k => E.Q[prof(s)][k])).find(q => q[0] === code);
  function optLabel(code, pts) {
    const d = qDef(code); if (!d || !Array.isArray(d[2])) return String(pts);
    const j = d[2].findIndex(o => String(o[1]) === String(pts));
    return j < 0 ? String(pts) : ((OPTS[code] || [])[j] || d[2][j][0]);
  }
  const ago = t => { const d = new Date(t); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };

  BUILD.capture = function () {
    const m = cur.meta.capture || {}, P = prof(cur), sc = cur.meta.scan;
    const vid = (kind, icon, title, sub, k) => {
      const c = m[kind];
      return toolBtn('cap-' + kind, icon, title, c ? esc(`${c.frames} frames · ${ago(c.at)}`) : sub, c ? IC.check : '', k);
    };
    return `${tip(IC.x, P === 'cafe' ? 'No customers or staff, faces, screens, tills, documents, medicines or religious items' : 'No people, faces, screens, documents, medicines or religious items')}
      <label class="tool" for="scanFile" style="--k:var(--ink)"><span class="ic">${IC.cube}</span><span class="tx"><b>LiDAR scan</b><span>${sc ? esc(`${nf(sc.area)} m² · ${nf(sc.height)} m high`) : 'Fills in the room and its windows'}</span></span>${sc ? `<span class="res">${IC.check}</span>` : ''}</label>
      <input id="scanFile" type="file" accept=".obj,.ply,.glb" class="sr">
      ${vid('midday', IC.sun, 'Midday video', P === 'cafe' ? 'Around noon, busy time · 1 min' : 'Around noon · 1 min, guided', 'light')}
      ${vid('night', IC.moon, 'Night video', P === 'cafe' ? 'After dark, evening lights' : 'After dark · lights, then dark', 'quiet')}
      <div class="grid2"><label class="btn quiet" for="photoTake">${IC.camera}Take photo</label><label class="btn quiet" for="photoFile">${IC.image}Add photos</label></div>
      <input id="photoTake" type="file" accept="image/*" capture="environment" class="sr"><input id="photoFile" type="file" accept="image/*" multiple class="sr">
      <div class="thumbs" id="thumbs" aria-live="polite"></div>
      <div id="sugg" aria-live="polite"></div>
      ${fold('scan', 'How to scan, or use a video you have', `${tips([[IC.camera, 'iPhone or iPad Pro with LiDAR, and a free scan app'], [IC.cube, 'One room: walls, floor and ceiling'], [IC.down, 'Export OBJ, PLY or GLB, then tap “LiDAR scan”. USDZ can’t be read here.']])}
        <label class="btn quiet block" for="vidFile">${IC.video}Use a video from the phone</label><input id="vidFile" type="file" accept="video/*" class="sr">`)}
      ${tip(IC.lock, 'Pictures stay on this phone · nothing is sent to JEAME. They are deleted once 30 days have passed since they were saved here.')}
      ${FLAGS.ai ? `<div class="panel claude">
        ${toolBtn('claude', IC.spark, cur.meta.claudeAt ? 'Get AI suggestions again' : 'Get AI suggestions (optional)', cur.meta.claudeAt ? `Last: ${ago(cur.meta.claudeAt)}` : 'Sends the pictures you choose', '', 'ink')}
        ${(cur.meta.claudeNotes || []).length ? tips(cur.meta.claudeNotes.map(n => [IC.info, esc(n)])) : ''}
      </div>` : ''}`;
  };

  // thumbnails and suggestions are filled in after the step is drawn (pictures load from IndexedDB)
  const objUrls = [];
  async function fillCapture() {
    const box = $('#thumbs'); if (!box) return;
    objUrls.splice(0).forEach(u => URL.revokeObjectURL(u));
    let list = [];
    try { list = await CP.Media.list(cur.id); } catch (e) { box.innerHTML = `<p class="small muted">${esc(e.message)}</p>`; }
    if (!$('#thumbs') || curStep !== 'capture') return;
    const photos = list.filter(x => x.kind === 'photo');
    const frames = list.filter(x => x.kind !== 'photo');
    box.innerHTML = photos.map((p, i) => { const u = URL.createObjectURL(p.blob); objUrls.push(u);
      return `<figure><img src="${u}" alt="" loading="lazy"><button class="iconbtn sm" type="button" data-act="delphoto" data-id="${esc(p.id)}" aria-label="Remove photo ${i + 1}">${IC.trash}</button></figure>`; }).join('')
      + (frames.some(f => f.blob) ? `<p class="small muted ih">${IC.video}${frames.filter(f => f.blob).length} video frames kept</p>` : '')
      + (frames.some(f => !f.blob) ? `<p class="small muted ih">${IC.chart}${frames.filter(f => !f.blob).length} video frames: numbers only, pictures deleted</p>` : '');
    renderSugg();
  }
  function renderSugg() {
    const el = $('#sugg'); if (!el) return;
    const sg = cur.meta.suggest || {};
    const codes = Object.keys(sg).filter(c => qDef(c) && String(cur.answers[c]) !== String(sg[c].v));
    if (!codes.length) { const cp = cur.meta.capture || {}; el.innerHTML = cp.photos || cp.midday || cp.night ? tip(IC.info, 'Nothing new to check.') : ''; return; }
    const order = PK.flatMap(k => E.Q[prof(cur)][k].map(q => q[0]));
    codes.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    el.innerHTML = '<h2 class="h2">Check what it found</h2>' + (codes.length > 1 ? `<button class="btn quiet block" type="button" data-act="sugg-all" style="margin-bottom:8px">${IC.check}Use all ${codes.length}</button>` : '')
      + `<ul class="sugg">${codes.map(c => { const s = sg[c], d = qDef(c);
        const pk = PK.find(k => E.Q[prof(cur)][k].some(q => q[0] === c));
        return `<li style="--k:var(--c-${pk})"><span class="fic">${PIC[pk]}</span><span class="tx"><b>${esc(qLabel(c, d[1]))}</b>
          <span class="ans">${esc(optLabel(c, s.v))}${cur.answers[c] != null ? ` <span class="muted">(now ${esc(optLabel(c, cur.answers[c]))})</span>` : ''}</span>
          <span class="m">${srcTag(s.src)}<span class="tag conf ${RANK[s.conf] ? s.conf : 'low'}">${s.conf === 'high' ? 'Sure' : s.conf === 'medium' ? 'Likely' : 'Check'}</span></span>
          ${s.why ? `<span class="why">${esc(s.why)}</span>` : ''}</span>
          <span class="acts"><button class="iconbtn sm" type="button" data-act="sugg-yes" data-c="${c}" aria-label="Use: ${esc(qLabel(c, d[1]))}">${IC.check}</button><button class="iconbtn sm" type="button" data-act="sugg-no" data-c="${c}" aria-label="Skip: ${esc(qLabel(c, d[1]))}">${IC.x}</button></span></li>`; }).join('')}</ul>`;
  }
  function useSugg(c) {
    const s = (cur.meta.suggest || {})[c]; if (!s) return;
    cur.answers[c] = String(s.v);
    cur.meta.filled = cur.meta.filled || {}; cur.meta.filled[c] = { v: String(s.v), src: s.src };
    delete cur.meta.suggest[c];
  }
  // put new suggestions in, keeping a firmer one that is already there
  const RANK = { high: 3, medium: 2, low: 1 };
  // returns how many suggestions are new to the person (dev team fix: skipped ones stay skipped, and of two
  // answers for the same question in one batch the firmer one wins)
  function addSugg(list) {
    cur.meta.suggest = cur.meta.suggest || {};
    const skipped = cur.meta.skipped || {}, best = {};
    for (const s of list) {
      if (!s || typeof s.code !== 'string') continue;
      const d = qDef(s.code);
      if (!d || !Array.isArray(d[2]) || !d[2].some(o => String(o[1]) === String(s.v))) continue;   // only real options of a choice question
      if (!RANK[s.conf]) s.conf = 'low';
      if (!best[s.code] || RANK[s.conf] > RANK[best[s.code].conf]) best[s.code] = s;
    }
    let n = 0;
    for (const s of Object.values(best)) {
      if (skipped[s.code] === String(s.v)) continue;                     // the person already said no to this one
      const old = cur.meta.suggest[s.code];
      if (old && old.src === 'claude' && s.src !== 'claude' && RANK[old.conf] >= RANK[s.conf]) continue;
      cur.meta.suggest[s.code] = { v: String(s.v), src: s.src, conf: s.conf, why: typeof s.why === 'string' ? s.why.slice(0, 300) : '' };
      if (String(cur.answers[s.code]) !== String(s.v)) n++;
    }
    return n;
  }

  // Rough readings from the pictures, as suggestions to confirm (camera exposure and colour are automatic).
  async function phoneSuggestions() {
    let list = [];
    try { list = await CP.Media.list(cur.id); } catch (e) { return; }
    const P = prof(cur), pct = v => Math.round(v * 100) + '%', out = [];
    const day = list.filter(x => x.kind === 'midday' || x.kind === 'photo'), win = list.filter(x => x.tag === 'win');
    const roomF = list.filter(x => x.kind === 'midday' && x.tag !== 'win'), lights = list.filter(x => x.kind === 'night' && x.tag !== 'dark'), dark = list.filter(x => x.tag === 'dark');
    if (day.length) {
      const g = CP.summarise(day).green, gsrc = day.some(x => x.kind === 'midday') ? 'video' : 'photo';
      if (P === 'home') out.push({ code: 'C3', v: g >= 0.12 ? 4 : g >= 0.02 ? 2 : 0, src: gsrc, conf: 'medium', why: `Greenery fills up to ${pct(g)} of a picture` });
      else if (g >= 0.02) out.push({ code: 'CC3', v: g >= 0.12 ? 3 : 1, src: gsrc, conf: 'medium', why: `Plants fill up to ${pct(g)} of a picture` });
    }
    if (win.length && P === 'home') { const s = CP.summarise(win).sky; out.push({ code: 'L4', v: s >= 0.2 ? 3 : s >= 0.05 ? 1 : 0, src: 'video', conf: 'low', why: `Sky is about ${pct(s)} of the window view` }); }
    if (roomF.length) { const d = CP.summarise(roomF).dark; out.push({ code: P === 'cafe' ? 'CL3' : 'L3', v: d < 0.1 ? 2 : d < 0.3 ? 1 : 0, src: 'video', conf: 'low', why: `${pct(d)} of the room looks dark at midday` }); }
    if (lights.length) { const w = CP.summarise(lights).warm;
      out.push({ code: P === 'cafe' ? 'CL7' : 'L7', v: P === 'cafe' ? (w >= 0.1 ? 3 : w >= 0.03 ? 1 : 0) : (w >= 0.1 ? 2 : w >= 0.03 ? 1 : 0), src: 'video', conf: 'low', why: w >= 0.1 ? 'Evening light looks warm' : w >= 0.03 ? 'Evening light looks neutral' : 'Evening light looks cold' }); }
    if (dark.length && P === 'home') { const s = CP.summarise(dark);
      const v6 = s.bright < 0.005 && s.lum < 0.12 ? 3 : s.bright < 0.03 ? 1 : 0;
      out.push({ code: 'L6', v: v6, src: 'video', conf: 'low', why: v6 === 3 ? 'No light leaks with the lights off' : s.bright < 0.005 ? 'No bright leaks, but the dark view is not fully dark' : `Light leaks in ${pct(s.bright)} of the dark view` }); }
    addSugg(out);
  }

  // ---------- Guided video ----------
  function stagesFor(kind) {
    const P = prof(cur);
    if (kind === 'midday') return [
      { id: 'dir', icon: IC.compass, title: 'Direction', text: 'At the main window. Phone flat, top edge pointing out.', secs: 5, cam: false },
      { id: 'sky', icon: IC.sky, title: 'Sky', text: 'Phone upright. Tilt until the line touches the rooftops opposite.', manual: true, cam: true, line: true },
      { id: 'win', icon: IC.window, title: 'Window', text: 'Film the window and the view.', secs: 6, cam: true, every: 1.2 },
      { id: 'room', icon: IC.eye, title: P === 'cafe' ? 'Seating' : 'Room', text: P === 'cafe' ? 'Walk slowly through the seating. Carry on as normal.' : 'Walk slowly round the room. Stay silent.', secs: 22, cam: true, every: 2, untilSound: 30 },
    ];
    return P === 'cafe' ? [
      { id: 'lights', icon: IC.sun, title: 'Evening light', text: 'Film the room with the evening lights.', secs: 12, cam: true, every: 1.5 },
      { id: 'table', icon: IC.chair, title: 'At a table', text: 'Film a table top, as if reading the menu.', secs: 5, cam: true, every: 1.5 },
    ] : [
      { id: 'lights', icon: IC.sun, title: 'Evening light', text: 'Lights as you use them in the evening. Film the room.', secs: 12, cam: true, every: 1.5 },
      { id: 'dark', icon: IC.moon, title: 'Dark', text: 'Lights off, curtains closed. Film the darkest view.', secs: 6, cam: true, every: 1.5 },
      { id: 'listen', icon: IC.sound, title: 'Night sound', text: 'Put the phone down near the bed. Listening for 10 minutes.', secs: 600, cam: false, sound: true },
    ];
  }
  function openCapture(kind) {
    const space = cur, P = prof(space), stages = stagesFor(kind);
    const soundAll = kind === 'midday';        // midday: the sound runs the whole time; night: only the last stage
    let i = -1, timer = null, stopCam = () => {}, unsub = () => {}, release = () => {}, meter = null, stageStart = 0;
    let heads = [], els_ = [], lastBeta = null, skyEl = null, frames = 0, shotT = 0, running = false, done = false, busy = false, runStart = Date.now();
    let closed = false, starting = false;   // a camera that finishes starting after the sheet closed is stopped at once (dev team fix)
    const res = { kind, frames: 0 };
    const body = openSheet(kind === 'midday' ? 'Midday video' : 'Night video', `
      <ol class="stages" id="cStages">${stages.map(s => `<li data-s="${s.id}">${s.icon}<span>${s.title}</span></li>`).join('')}</ol>
      <div class="cam" id="cCam"><video id="cVid" playsinline muted></video><div class="hl hidden" id="cLine"></div><div class="ang" id="cAng"></div><div class="nocam" id="cNo">${IC.video}</div></div>
      <p class="stagetext" id="cText" role="status">${esc(stages.map(s => s.title).join(' → '))}</p>
      <div class="stats"><div><b id="cT">–</b><span>Stage</span></div><div><b id="cDb">–</b><span>dB(A)</span></div><div><b id="cF">0</b><span>Frames</span></div></div>
      <p class="small muted ih">${IC.lock}Only on your phone · nothing is sent to JEAME</p>
      <p class="small muted" id="cMsg">${kind === 'midday' ? 'About a minute. Stay with the screen. Start asks for the camera, microphone and motion sensors: they are read on this phone, no sound is recorded.' : 'Lights on first. Start asks for the camera and microphone: read on this phone, no sound is recorded.'}</p>
      <div class="grid2"><button class="btn quiet" type="button" id="cSkip" disabled>Skip</button><button class="btn primary" type="button" id="cGo">${IC.video}Start</button></div>
      <div class="hidden" id="cDone"></div>`,
      () => { closed = true; stopAll(); });
    const $c = s => $(s, body);
    const els = { vid: $c('#cVid'), no: $c('#cNo'), line: $c('#cLine'), ang: $c('#cAng'), text: $c('#cText'), t: $c('#cT'), db: $c('#cDb'), f: $c('#cF'), msg: $c('#cMsg'), go: $c('#cGo'), skip: $c('#cSkip'), done: $c('#cDone'), cam: $c('#cCam') };
    function stopAll() { clearInterval(timer); timer = null; stopCam(); stopCam = () => {}; unsub(); unsub = () => {}; release(); release = () => {}; if (meter) meter.stop(); running = false; }
    async function camOn() {
      if (stopCam.on || starting) return;
      starting = true;
      try { const s = await SN.startCamera(els.vid); if (closed || done) { s(); return; } stopCam = () => { s(); }; stopCam.on = true; els.no.classList.add('hidden'); }
      catch (e) { els.no.classList.remove('hidden'); els.msg.textContent = (e && e.code === 'denied' ? e.message + ' ' : 'No camera: ') + 'the other readings still work.'; }
      finally { starting = false; }
    }
    function camOff() { stopCam(); stopCam = () => {}; els.no.classList.remove('hidden'); }
    async function shoot(tag) {
      if (busy || !els.vid.videoWidth) return; busy = true;
      try { const f = await CP.grabVideo(els.vid); if (f) { await CP.Media.add({ space: space.id, kind, tag, blob: f.blob, w: f.w, h: f.h, stats: f.stats }); frames++; els.f.textContent = frames; } }
      catch (e) { els.msg.textContent = 'A frame couldn’t be kept: ' + e.message; }
      busy = false;
    }
    async function next() {
      i++;
      $$('#cStages li', body).forEach((li, j) => { li.classList.toggle('now', j === i); li.classList.toggle('done', j < i); });
      if (i >= stages.length) return finish();
      const st = stages[i]; stageStart = performance.now(); shotT = 0;
      els.text.innerHTML = `<b>${esc(st.title)}</b> ${esc(st.text)}`;
      els.line.classList.toggle('hidden', !st.line); els.ang.textContent = '';
      if (st.cam) await camOn(); else camOff();
      els.go.innerHTML = st.manual ? IC.check + 'Here' : IC.close + 'Stop';
      els.go.dataset.mode = st.manual ? 'here' : 'stop';
      if (st.sound && !meter) await startSound();
      if (st.id === 'listen') { release = await SN.keepAwake(); els.msg.textContent = 'Keep this page open. Face down is fine. Needs 10 minutes.'; }
    }
    async function startSound() {
      if (!SN.SoundMeter.supported()) { els.msg.textContent = 'No microphone here: no sound reading.'; return; }
      meter = new SN.SoundMeter({ offset: settings.micOffset });
      try { await meter.start(); meter.onLevel = m => { els.db.textContent = nf(m.level, 0); }; }
      catch (e) { meter = null; els.msg.textContent = 'Microphone blocked: no sound reading.'; }
    }
    function tick() {
      if (!running || i < 0 || i >= stages.length) return;
      const st = stages[i], t = (performance.now() - stageStart) / 1000;
      if (st.id === 'dir') {
        if (heads.length) { const h = SN.circularMean(heads.slice(-15)); els.ang.textContent = `${DIRS[SN.sectorOf(h)]} ${Math.round(h)}°`; }
        else if (t > 3) els.ang.textContent = 'No compass';
      }
      if (st.id === 'sky' && els_.length) { const a = els_.slice(-10).reduce((x, y) => x + y, 0) / Math.min(10, els_.length); els.ang.textContent = `${Math.round(a)}°`; }
      if (st.every && t - shotT >= st.every) { shotT = t; shoot(st.id); }
      const need = st.untilSound && meter ? Math.max(st.secs, st.untilSound - meter.elapsed + t) : st.secs;
      els.t.textContent = st.manual ? '–' : `${Math.max(0, Math.ceil(need - t))} s`;
      if (st.id === 'listen' && meter) els.t.textContent = `${Math.floor(meter.elapsed / 60)}:${String(Math.floor(meter.elapsed % 60)).padStart(2, '0')}`;
      if (!st.manual && t >= need) next();
    }
    async function start() {
      running = true; els.go.disabled = true; els.skip.disabled = false; runStart = Date.now();
      try { await SN.requestOrientation(); if (closed) return; unsub = SN.watchOrientation(e => {
        if (e.beta != null) lastBeta = e.beta;
        if (i >= 0 && stages[i].id === 'dir' && e.heading != null) heads.push(e.heading);
        if (i >= 0 && stages[i].id === 'sky' && e.beta != null) { const p = SK.pitchOf(e.beta, e.gamma ?? 0); els_.push(Math.max(0, Math.min(90, p ?? (e.beta - 90)))); if (els_.length > 30) els_.shift(); }
      }); } catch (e) { /* no motion sensors: direction and sky are skipped */ }
      if (soundAll) await startSound();
      timer = setInterval(tick, 200);
      await next(); els.go.disabled = false;
    }
    function finish() {
      if (done) return; done = true;
      const laeq = meter ? meter.laeq : null, secs = meter ? Math.round(meter.elapsed) : 0, peaks = meter ? meter.peaks : 0, max = meter ? meter.max : null;
      stopAll();
      res.frames = frames; res.at = Date.now(); res.secs = secs;
      if (heads.length >= 5) { res.heading = Math.round(SN.circularMean(heads.slice(-15))) % 360; res.dir = SN.sectorOf(res.heading); }
      if (skyEl != null) res.skyEl = skyEl;
      const uses = [];
      if (res.dir) uses.push(['dir', `${IC.compass}Direction <b>${DIRS[res.dir]}, ${res.heading}°</b>`]);
      if (res.skyEl != null) uses.push(['sky', `${IC.sky}Sky <b>${res.skyEl}°, ${OBST_TXT[E.bandFromElevation(res.skyEl)].toLowerCase()}</b>`]);
      // what is already there and would be replaced (dev team fix: "Use these" used to overwrite better readings without asking)
      const nowOf = key => {
        const a = space.answers;
        if (key === 'dir') return space.dir && (space.dir !== res.dir || (space.dirDeg != null && space.dirDeg !== res.heading)) ? `${DIRS[space.dir]}${space.dirDeg != null ? ', ' + space.dirDeg + '°' : ''}` : null;
        if (key === 'sky') return (space.skyEl != null && space.skyEl !== res.skyEl) ? `${space.skyEl}°` : (space.skyEl == null && space.obst && space.obst !== E.bandFromElevation(res.skyEl)) ? OBST_TXT[space.obst].toLowerCase() : null;
        if (key === 'QN1' && a.NMODE === 'full' && a.QN1 != null) return `${nf(num(a.QN1))} dB over a whole night, with peaks`;
        return a[key] != null && String(a[key]) !== String(res[key]) ? `${nf(num(a[key]))} dB` : null;
      };
      if (laeq != null) {
        let v = Math.round(laeq * 10) / 10;
        if (kind === 'midday' && P !== 'cafe') { if (v < 30) v = 30; if (secs >= 25) { res.Q1 = v; uses.push(['Q1', `${IC.mic}Day sound <b>${nf(v)} dB</b>`]); } }
        else if (kind === 'midday' && P === 'cafe') { if (secs >= 25) { res.CS1 = v; uses.push(['CS1', `${IC.mic}Busy-time sound <b>${nf(v)} dB</b>`]); } }
        else if (kind === 'night' && P !== 'cafe') { if (v < 30) v = 30; if (secs >= 600) { res.QN1 = v; uses.push(['QN1', `${IC.moon}Night sound <b>${nf(v)} dB</b>, 10 min`]); } else res.note = `Night sound ran ${Math.round(secs / 60)} min: needs 10.`; }
        res.sound = { laeq, max, secs, peaks, offset: settings.micOffset, calibrated: !!settings.micCalibrated };
      }
      space.meta.capture = space.meta.capture || {}; space.meta.capture[kind] = res; saveLater(space);
      els.cam.classList.add('hidden'); $c('#cStages').classList.add('hidden'); els.skip.classList.add('hidden'); els.go.classList.add('hidden');
      els.text.innerHTML = `<b>Done.</b> ${frames} frame${frames === 1 ? '' : 's'} read on this phone.`; els.msg.textContent = res.note || '';
      els.done.classList.remove('hidden');
      els.done.innerHTML = (uses.length ? `<div class="calc usepick">${uses.map(([key, h]) => { const was = nowOf(key);
          return `<label class="l ok"><input type="checkbox" data-use="${key}"${was ? '' : ' checked'}><span>${h}${was ? `<small class="muted">Replaces ${esc(was)}</small>` : ''}</span></label>`; }).join('')}</div>` : '')
        // the frames were taken for their numbers: the pictures go once the numbers are read, unless the person keeps them
        + (frames ? `<div class="calc usepick"><label class="l"><input type="checkbox" id="cKeep"><span>${IC.image}Keep the ${frames} picture${frames === 1 ? '' : 's'} on this phone<small class="muted">Otherwise only their numbers are kept. Kept pictures are deleted once 30 days have passed since they were saved here.</small></span></label></div>` : '')
        + `<button class="btn blue block" type="button" id="cUse">${IC.check}${uses.length ? 'Use the ticked ones' : 'Close'}</button>`;
      // the frames of an earlier run of this video are replaced by this one
      if (frames) CP.Media.list(space.id).then(all => Promise.all(all.filter(x => x.kind === kind && x.at < runStart).map(x => CP.Media.del(x.id)))).catch(() => {});
      $c('#cUse').addEventListener('click', async () => {
        const pick = new Set($$('[data-use]', body).filter(x => x.checked).map(x => x.dataset.use));
        if (res.dir && pick.has('dir')) { space.dir = res.dir; space.dirDeg = res.heading; space.dirMeasured = true; }
        if (res.skyEl != null && pick.has('sky')) { space.skyEl = res.skyEl; space.obst = E.bandFromElevation(res.skyEl); }
        space.meta.filled = space.meta.filled || {}; space.meta.sound = space.meta.sound || {};
        for (const c of ['Q1', 'CS1', 'QN1']) if (res[c] != null && pick.has(c)) {
          space.answers[c] = String(res[c]); space.meta.filled[c] = { v: String(res[c]), src: 'video' };
          if (c === 'QN1') { space.answers.NMODE = 'short'; delete space.answers.QN2; }
          space.meta.sound[c === 'Q1' ? 'day' : c === 'CS1' ? 'cafe' : 'night'] = Object.assign({ at: res.at, fromVideo: true }, res.sound);
        }
        const before = cur;
        cur = space; await phoneSuggestions(); cur = before;
        const keep = $c('#cKeep') && $c('#cKeep').checked;
        if (frames && !keep) await CP.Media.dropPictures(space.id, kind).catch(() => {});
        saveLater(space); closeSheet();
        if (stillOn(space, 'capture')) rerenderStep();
        toast(uses.length ? 'Saved. Check the suggestions.' : 'Saved.');
      });
    }
    els.go.addEventListener('click', () => {
      if (!running && !done) { start(); return; }
      const st = stages[i];
      if (els.go.dataset.mode === 'here' && st && st.id === 'sky') {
        if (!els_.length) { els.msg.textContent = 'No tilt reading. Skip this one.'; return; }
        skyEl = Math.round(els_.slice(-10).reduce((x, y) => x + y, 0) / Math.min(10, els_.length)); next(); return;
      }
      // Stop: end now with what was caught
      i = stages.length - 1; next();
    });
    els.skip.addEventListener('click', () => { if (running) next(); });
    // the screen going off stops the camera: say so
    // the screen going off: the camera stops at once (never filming in the background) and starts again on return
    const onVis = () => {
      if (!running || !stages[i] || !stages[i].cam) return;
      if (document.visibilityState === 'hidden') { camOff(); els.msg.textContent = 'The screen went off: the camera stopped. Some frames may be missing.'; }
      else camOn();
    };
    document.addEventListener('visibilitychange', onVis);
    const prevCleanup = sheetCleanup; sheetCleanup = () => { document.removeEventListener('visibilitychange', onVis); prevCleanup && prevCleanup(); };
  }

  // ---------- A video file or photos from the phone ----------
  async function addVideoFile(file) {
    const space = cur;
    let pick = await new Promise(resolve => {
      const b = openSheet('Which video?', `${tips([[IC.video, 'Frames only'], [IC.mic, 'No sound reading: phones adjust the recording volume']])}
        <div class="calc usepick"><label class="l"><input type="checkbox" id="vKeep"><span>${IC.image}Keep the pictures on this phone<small class="muted">Otherwise only their numbers are kept. Kept pictures are deleted once 30 days have passed since they were saved here.</small></span></label></div>
        <div class="grid2"><button class="btn quiet" type="button" data-k="midday">${IC.sun}Midday</button><button class="btn quiet" type="button" data-k="night">${IC.moon}Night</button></div>`, () => resolve(null));
      $$('[data-k]', b).forEach(x => x.addEventListener('click', () => { const k = x.dataset.k, keep = !!($('#vKeep', b) || {}).checked; sheetCleanup = null; closeSheet(); resolve({ k, keep }); }));
    });
    if (!pick) return;
    const keep = pick.keep; pick = pick.k;
    toast('Reading the video…', 6000);
    try {
      const { frames, secs } = await CP.framesFromVideoFile(file, 8);
      if (!frames.length) throw new Error('No pictures could be read from that video.');
      await CP.Media.delWhere(space.id, pick);   // replaces the earlier frames of this video (dev team fix)
      for (const [j, f] of frames.entries()) await CP.Media.add({ space: space.id, kind: pick, tag: pick === 'midday' && j < 2 ? 'win' : 'file', blob: f.blob, w: f.w, h: f.h, stats: f.stats });
      space.meta.capture = space.meta.capture || {};
      space.meta.capture[pick] = { kind: pick, frames: frames.length, at: Date.now(), fromFile: true, secs: Math.round(secs) };
      const before = cur; cur = space; await phoneSuggestions(); cur = before;
      // the frames were read for their numbers: the pictures go unless the person ticked "Keep" (same as live capture)
      if (!keep) await CP.Media.dropPictures(space.id, pick).catch(() => {});
      saveLater(space); if (stillOn(space, 'capture')) rerenderStep();
      toast(keep ? `${frames.length} frames read; pictures kept on this phone.` : `${frames.length} frames read; numbers kept, pictures deleted.`);
    } catch (e) { toast(e.message || 'That video can’t be read.', 4200); }
  }
  async function addPhotos(files) {
    const space = cur, have = (await CP.Media.list(space.id).catch(() => [])).filter(x => x.kind === 'photo').length;
    const room = Math.max(0, 12 - have), list = [...files].slice(0, room);
    if (!list.length) { toast('12 photos is the most.'); return; }
    toast(`Adding ${list.length} photo${list.length === 1 ? '' : 's'}…`, 6000);
    let ok = 0;
    for (const f of list) { try { const p = await CP.fromImageFile(f); await CP.Media.add({ space: space.id, kind: 'photo', blob: p.blob, w: p.w, h: p.h, stats: p.stats }); ok++; } catch (e) {} }
    space.meta.capture = space.meta.capture || {}; space.meta.capture.photos = have + ok;
    const before = cur; cur = space; await phoneSuggestions(); cur = before;
    saveLater(space); if (stillOn(space, 'capture')) rerenderStep();
    toast(ok === list.length ? `${ok} added.` : `${ok} of ${list.length} added.`);
  }

  // ---------- Analyse with Claude (opt-in) ----------
  async function pickImages(space) {
    const all = await CP.Media.list(space.id);
    const spread = (a, n) => a.length <= n ? a : Array.from({ length: n }, (_, k) => a[Math.floor((k + 0.5) * a.length / n)]);
    const photos = spread(all.filter(x => x.kind === 'photo'), 7);
    const win = spread(all.filter(x => x.kind === 'midday' && x.tag === 'win'), 1), day = spread(all.filter(x => x.kind === 'midday' && x.tag !== 'win'), photos.length ? 2 : 5);
    const night = spread(all.filter(x => x.kind === 'night' && x.tag !== 'dark'), photos.length ? 2 : 4), dark = spread(all.filter(x => x.tag === 'dark'), 1);
    return [...photos, ...win, ...day, ...night, ...dark].slice(0, 12);
  }
  async function openClaude() {
    if (!FLAGS.ai || !VISION_URL) return;   // switched off in the phone-only beta
    const space = cur, imgs = await pickImages(space).catch(() => []);
    if (!imgs.length) { toast('Film or add photos first.'); return; }
    const body = openSheet('Analyse with Claude', `
      ${tips([[IC.image, `Sends ${imgs.length} picture${imgs.length === 1 ? '' : 's'} to Claude (Anthropic)`], [IC.lock, 'Nothing else: no name, place or answers'], [IC.hand, 'You check each suggestion']])}
      <div class="field"><label for="vCode">Access code</label><div class="inwrap"><input id="vCode" type="password" autocomplete="off" value="${esc(settings.visionCode || '')}" placeholder="from Settings"></div></div>
      <p class="small muted" id="vMsg" role="status">&nbsp;</p>
      <div class="grid2"><button class="btn quiet" type="button" data-act="close-sheet">Cancel</button><button class="btn blue" type="button" id="vGo">${IC.spark}Send</button></div>`);
    const go = $('#vGo', body), msg = $('#vMsg', body);
    go.addEventListener('click', async () => {
      const code = $('#vCode', body).value.trim();
      if (!code) { msg.textContent = 'Type the access code.'; return; }
      settings.visionCode = code; saveSettings();
      go.disabled = true; msg.textContent = 'Sending… about 20 seconds.';
      try {
        const images = [];
        for (const m of imgs) images.push({ kind: m.kind, data: await CP.blobToBase64(m.blob) });
        const r = await fetch(VISION_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-index-code': code }, body: JSON.stringify({ type: space.type, roomType: space.room && space.room.type, images }) });
        const out = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(out.error || `Error ${r.status}`);
        const before = cur; cur = space;
        const got = addSugg((Array.isArray(out.answers) ? out.answers : []).map(a => ({ code: a && a.code, v: a && a.points, src: 'claude', conf: a && a.confidence, why: a && a.evidence })));
        cur = before;
        space.meta.claudeAt = Date.now(); space.meta.claudeNotes = (Array.isArray(out.notes) ? out.notes : []).filter(x => typeof x === 'string').slice(0, 5); space.meta.claudeModel = typeof out.model === 'string' ? out.model : '';
        saveLater(space); closeSheet(); if (stillOn(space, 'capture')) rerenderStep();
        toast(got ? `${got} suggestion${got === 1 ? '' : 's'} from Claude.` : 'Claude had nothing new to suggest.');
      } catch (e) {
        go.disabled = false;
        msg.textContent = e instanceof TypeError ? 'No connection, or Claude analysis isn’t set up yet.' : e.message;
      }
    });
  }

  // ---------- LiDAR scan ----------
  async function openScan(file) {
    const space = cur;
    let mesh = null, r = null, up = null, winOn = null, ops = null, autoWall = null, useWins = true;
    const R3 = window.JEAMERoom3D;
    const body = openSheet('LiDAR scan', `<p class="small muted ih" id="lMsg">${IC.cube}Reading ${esc(file.name)}…</p><div id="lRes"></div>`);
    const msg = $('#lMsg', body), box = $('#lRes', body);
    try { mesh = CP.parseScan(file.name, await file.arrayBuffer()); }
    catch (e) { msg.innerHTML = `${IC.warn}<span>${esc(e.message)}</span>`; msg.classList.add('bad'); return; }
    const run = () => {
      try { r = CP.roomFromScan(mesh, up == null ? {} : { up }); }
      catch (e) { msg.innerHTML = `${IC.warn}<span>${esc(e.message)}</span>`; box.innerHTML = upChips(); bind(); return; }
      msg.innerHTML = `${IC.check}<span>${nf(r.points, 0)} points read</span>`;
      // SPIKE 3D: look for windows and doors in the walls (geometry on the phone), and pick the window wall from them
      if (R3 && r.frame && (!ops || ops.up !== up)) {
        try { ops = { up, list: R3.detectOpenings(mesh, r, CP.samplePoints) }; } catch (e) { ops = { up, list: [] }; }
        const ww = R3.windowWall(ops.list); autoWall = ww;
        if (ww && winOn == null) { const dd = R3.wallDims(r.frame, ww); winOn = Math.abs(dd.W - Math.max(dd.W, dd.D)) < 0.005 ? 'long' : 'short'; }
      }
      const p = r.plan, k = 120 / Math.max(p.gw, p.gh);
      let cells = ''; for (let y = 0; y < p.gh; y++) for (let x = 0; x < p.gw; x++) if (p.grid[y * p.gw + x]) cells += `M${(x * k).toFixed(1)} ${(y * k).toFixed(1)}h${k.toFixed(2)}v${k.toFixed(2)}h-${k.toFixed(2)}z`;
      const depth = winOn === 'long' ? r.short : winOn === 'short' ? r.long : null, width = winOn === 'long' ? r.long : winOn === 'short' ? r.short : null;
      box.innerHTML = `<div class="scanplan"><svg viewBox="-4 -4 ${p.gw * k + 8} ${p.gh * k + 8}" aria-hidden="true"><path d="${cells}" fill="#E8E5DD"/><rect x="0" y="0" width="${p.gw * k}" height="${p.gh * k}" fill="none" stroke="#0A0A0A" stroke-width="2"/></svg>
        <div class="calc">${ln(`Height <b>${nf(r.height)} m</b>${r.ceilingFound ? '' : ' <span class="muted">(no ceiling in the scan)</span>'}`)}${ln(`Sides <b>${nf(r.long)} × ${nf(r.short)} m</b>`)}${ln(`Floor <b>${nf(r.area)} m²</b>${r.areaFromFloor && r.area < r.rect - 0.5 ? ` <span class="muted">(not a rectangle)</span>` : ''}`)}</div></div>
        <div class="field"><span class="lbl" id="lb-won">The window is on the</span><div class="chips" role="group" aria-labelledby="lb-won"><button type="button" class="chip" data-won="long" aria-pressed="${winOn === 'long'}">Long side<small>${nf(r.long)} m</small></button><button type="button" class="chip" data-won="short" aria-pressed="${winOn === 'short'}">Short side<small>${nf(r.short)} m</small></button></div></div>
        ${depth ? tip(IC.ruler, `Depth ${nf(depth)} m · width ${nf(width)} m`) : ''}
        ${scanFoundHtml()}
        ${upChips()}
        <button class="btn blue block" type="button" id="lUse" ${winOn ? '' : 'disabled'}>${IC.check}${winOn ? 'Use these' : 'Pick the window side'}</button>`;
      bind();
    };
    const upChips = () => `<details class="how"><summary>${IC.help}Numbers look wrong?</summary>${tip(IC.cube, 'Pick which way is up in the file')}<div class="chips" role="group" aria-label="Up axis">${['auto', 0, 1, 2].map(a => `<button type="button" class="chip" data-up="${a}" aria-pressed="${a === 'auto' ? up == null : up === a}">${a === 'auto' ? 'Auto' : 'XYZ'[a] + ' up'}</button>`).join('')}</div></details>`;
    // SPIKE 3D: the wall the windows are on, in the scan's own frame
    function chosenWall() {
      if (!r || !r.frame || !winOn) return null;
      const F = r.frame, dx = F.x1 - F.x0, dy = F.y1 - F.y0;
      if (autoWall) { const dd = R3.wallDims(F, autoWall); if ((winOn === 'long') === (dd.W >= dd.D)) return autoWall; }
      return (winOn === 'long') === (dx >= dy) ? 'y0' : 'x0';
    }
    function foundWins() { const w = chosenWall(); return ops && w ? ops.list.filter(o => o.wall === w && o.kind === 'window').sort((a, b) => a.a - b.a) : []; }
    function scanFoundHtml() {
      if (!R3 || !ops) return '';
      const wins = ops.list.filter(o => o.kind === 'window'), doors = ops.list.filter(o => o.kind === 'door'), onWall = foundWins();
      if (!wins.length && !doors.length) return tip(IC.info, 'No windows found in the scan walls. Glass often scans as wall: type them in the room step.');
      return `<div class="calc">${ln(`Found in the walls: <b>${wins.length} window${wins.length === 1 ? '' : 's'}</b>${doors.length ? `, ${doors.length} door${doors.length === 1 ? '' : 's'}` : ''} <span class="muted">(estimated)</span>`)}
        ${onWall.map((o, i) => ln(`<span class="muted">Window ${i + 1}: ${nf(o.w)} × ${nf(o.h)} m, ${nf(o.s)} m off the floor${o.seenThrough ? ' · seen through the glass' : ''}</span>`)).join('')}</div>
        ${onWall.length ? `<label class="check"><input type="checkbox" id="lWins" ${useWins ? 'checked' : ''}> Fill in these windows too (marked Estimated, check them)</label>` : ''}
        ${autoWall ? tip(IC.window, 'Window side picked from the openings found. Change it if it’s wrong.') : ''}`;
    }
    function bind() {
      { const c = $('#lWins', box); if (c) c.addEventListener('change', () => { useWins = c.checked; }); }
      $$('[data-up]', box).forEach(b => b.addEventListener('click', () => { up = b.dataset.up === 'auto' ? null : Number(b.dataset.up); run(); }));
      $$('[data-won]', box).forEach(b => b.addEventListener('click', () => { winOn = b.dataset.won; run(); }));
      const u = $('#lUse', box); if (u) u.addEventListener('click', () => {
        const depth = winOn === 'long' ? r.short : r.long, width = winOn === 'long' ? r.long : r.short;
        space.room.depth = String(depth); space.room.width = String(width); space.room.ceil = String(r.height);
        space.room.area = String(r.area); space.room.areaManual = Math.abs(r.area - depth * width) > 0.05;
        space.meta.scan = { file: file.name, up: r.up, height: r.height, long: r.long, short: r.short, area: r.area, rect: r.rect, at: Date.now() };
        space.meta.filled = space.meta.filled || {}; space.meta.filled.room = { v: 'scan', src: 'scan' };
        // SPIKE 3D: keep the floor outline and the openings (numbers only, no scan file) for the room model
        if (R3 && r.frame) {
          const wall = chosenWall(), dd = R3.wallDims(r.frame, wall);
          space.meta.scan3d = { wall, floor: R3.packCells(R3.floorCells(r, wall), dd.W, dd.D), openings: ops ? ops.list.filter(o => o.wall === wall) : [] };
          const fw = foundWins();
          if (useWins && fw.length) {
            space.windows = fw.slice(0, 6).map(o => ({ w: String(o.w), h: String(o.h), s: String(o.s) }));
            space.winEst = space.windows.map(() => true);
          }
        }
        saveLater(space); closeSheet(); if (stillOn(space, 'capture')) rerenderStep();
        toast(`Saved: ${nf(depth)} × ${nf(width)} m, ${nf(r.height)} m high`);
      });
    }
    setTimeout(run, 30);   // let the sheet open before the maths
  }

  // ---------- Tool: compass ----------
  function openCompass() {
    let unsub = () => {}, heads = [], gotHeading = false, lastBeta = null;
    const body = openSheet('Direction', `
      ${tips([[IC.window, 'At the main window, looking out'], [IC.compass, 'Phone flat, top edge pointing out']])}
      <div class="dial">${dialSvg()}</div>
      <div class="meter" style="padding-top:0"><span class="n" id="cDeg" style="font-size:48px">–</span><div class="u" id="cDir">Tap Start</div></div>
      <p class="small muted" id="cMsg" role="status">Away from metal. Jumpy? Move it in a figure of eight.</p>
      <div class="grid2"><button class="btn primary" type="button" id="cGo">${IC.compass}Start</button><button class="btn blue" type="button" id="cUse" disabled>${IC.check}Use it</button></div>`,
      () => unsub());
    const els = { deg: $('#cDeg', body), dir: $('#cDir', body), msg: $('#cMsg', body), go: $('#cGo', body), use: $('#cUse', body), rose: $('#rose', body) };
    els.go.addEventListener('click', async () => {
      try {
        await SN.requestOrientation();
        els.go.disabled = true; els.go.textContent = 'On';
        unsub = SN.watchOrientation(e => {
          if (e.beta != null) lastBeta = e.beta;
          if (e.heading == null) return;
          gotHeading = true; heads.push(e.heading); if (heads.length > 15) heads.shift();
          const h = SN.circularMean(heads);
          els.deg.textContent = Math.round(h) + '°'; els.dir.textContent = DIRS[SN.sectorOf(h)];
          els.rose.setAttribute('transform', `rotate(${-h} 100 100)`);
          els.use.disabled = false;
          els.msg.textContent = lastBeta != null && Math.abs(lastBeta) > 35 ? 'Hold it flatter.' : 'Hold still for 2 seconds, then use it.';
        });
        setTimeout(() => { if (!gotHeading) { els.msg.textContent = 'No compass reading here. Close this and pick it by hand.'; els.go.disabled = false; els.go.innerHTML = IC.redo + 'Try again'; } }, 3500);
      } catch (e) { els.msg.textContent = (e && e.message ? e.message : 'No compass here.') + ' Pick it by hand instead.'; }
    });
    els.use.addEventListener('click', () => {
      const h = SN.circularMean(heads);
      cur.dirDeg = Math.round(h) % 360; cur.dir = SN.sectorOf(h); cur.dirMeasured = true;
      touch(); closeSheet(); rerenderStep(); toast(`Saved: ${DIRS[cur.dir]}, ${cur.dirDeg}°`);
    });
  }
  function dialSvg() {
    let t = '';
    for (let a = 0; a < 360; a += 15) { const big = a % 90 === 0, r1 = big ? 70 : 76; const x = Math.sin(a * Math.PI / 180), y = -Math.cos(a * Math.PI / 180); t += `<line x1="${100 + x * r1}" y1="${100 + y * r1}" x2="${100 + x * 84}" y2="${100 + y * 84}" stroke="${big ? '#0A0A0A' : '#B9B4A8'}" stroke-width="${big ? 2.5 : 1.5}"/>`; }
    const lab = [['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([l, a]) => { const x = Math.sin(a * Math.PI / 180) * 56, y = -Math.cos(a * Math.PI / 180) * 56; return `<text x="${100 + x}" y="${100 + y + 6}" text-anchor="middle" font-family="Arial Black, Arial" font-size="17" fill="${l === 'N' ? '#AC2B30' : '#0A0A0A'}">${l}</text>`; }).join('');
    return `<svg viewBox="0 0 200 200" role="img" aria-label="Compass"><circle cx="100" cy="100" r="92" fill="#fff" stroke="#E3E0D8" stroke-width="2"/><g id="rose">${t}${lab}</g><path d="M100 4 L108 22 L92 22 Z" fill="#F59D23"/><circle cx="100" cy="100" r="4" fill="#0A0A0A"/></svg>`;
  }

  // ---------- Tool: skyline with the camera ----------
  function openSky() {
    let stopCam = () => {}, unsub = () => {}, els_ = [], got = false, closed = false;
    const body = openSheet('Sky outside', `
      ${tips([[IC.window, 'Middle of the window, phone upright'], [IC.sky, 'Tilt until the line touches the rooftops'], [IC.tree, 'Trees count too']])}
      <div class="cam"><video id="sVid" playsinline muted></video><div class="hl"></div><div class="ang" id="sAng">–</div><div class="nocam" id="sNo">Tap Start</div></div>
      <p class="small muted ih">${IC.lock}Only on your phone · nothing is sent to JEAME</p>
      <p class="small muted" id="sMsg" role="status">Start asks for the motion sensors and the camera. Both are read on this phone only.</p>
      <div class="grid2"><button class="btn primary" type="button" id="sGo">${IC.sky}Start</button><button class="btn blue" type="button" id="sUse" disabled>${IC.check}Use angle</button></div>`,
      () => { closed = true; stopCam(); unsub(); });
    const els = { vid: $('#sVid', body), ang: $('#sAng', body), no: $('#sNo', body), msg: $('#sMsg', body), go: $('#sGo', body), use: $('#sUse', body) };
    els.go.addEventListener('click', async () => {
      els.go.disabled = true;
      try { await SN.requestOrientation(); }
      catch (e) { els.msg.textContent = 'No motion sensor. Close this and count fists.'; els.go.disabled = false; return; }
      if (closed) return;
      unsub = SN.watchOrientation(e => {
        if (e.beta == null) return;
        got = true;
        const el = Math.max(0, Math.min(90, SK.pitchOf(e.beta, e.gamma ?? 0) ?? (e.beta - 90)));
        els_.push(el); if (els_.length > 10) els_.shift();
        const avg = els_.reduce((a, b) => a + b, 0) / els_.length;
        els.ang.textContent = `${Math.round(avg)}°, ${OBST_TXT[E.bandFromElevation(avg)]}`;
        els.use.disabled = false; els.use.innerHTML = IC.check + `Use ${Math.round(avg)}°`;
        if (e.gamma != null && Math.abs(e.gamma) > 25 && e.beta > 45) els.msg.textContent = 'Keep it upright, not sideways.';
        else if (e.beta < 70) els.msg.textContent = 'Hold it upright, camera out of the window.';
        else els.msg.textContent = 'Line up the rooftops, hold still.';
      });
      try { stopCam = await SN.startCamera(els.vid); if (closed) { stopCam(); return; } els.no.classList.add('hidden'); }
      catch (e) { els.no.textContent = (e && e.code === 'denied' ? e.message + ' ' : 'No camera. ') + 'Aim along the phone’s top edge.'; }
      setTimeout(() => { if (!got) { els.msg.textContent = 'No tilt reading. Close this and count fists.'; els.go.disabled = false; } }, 3000);
    });
    els.use.addEventListener('click', () => {
      const avg = els_.reduce((a, b) => a + b, 0) / els_.length;
      cur.skyEl = Math.round(avg); cur.obst = E.bandFromElevation(cur.skyEl); delete cur.skyline;
      touch(); closeSheet(); rerenderStep(); toast(`Saved: ${cur.skyEl}°, ${OBST_TXT[cur.obst].toLowerCase()}`);
    });
  }

  // ---------- Tool: skyline sweep with the camera (dev team, Dev report 2; maths in skyline.js) ----------
  // Pan slowly across the view from the window. Each frame: picture checks, then the sky/rooftop line per column,
  // turned into angles with the phone's tilt and the camera's field of view, and binned by compass heading.
  // Only the 36 angles are saved; the frames are never kept. Without a compass the angles of the view straight
  // ahead are used. Without motion sensors: count fists instead (the tool says so).
  function openSweep() {
    const space = cur;
    let stopCam = () => {}, unsub = () => {}, timer = null, running = false, frames = 0, good = 0;
    let o = { beta: null, gamma: null, heading: null, alpha: null, absolute: false, ios: false, accuracy: null };
    let sk = SK.newSkyline(), lastHead = null, lastT = 0, compass = false, closed = false;
    const body = openSheet('Skyline sweep', `
      ${tips([[IC.window, 'At the main window, phone upright, rooftops in view'], [IC.move, 'Pan slowly from one side to the other'], [IC.users, 'No people in the picture']])}
      ${tip(IC.warn, 'A pale wall in bright cloudy light can look like sky. Check the orange line follows the rooftops; if it doesn’t, close this and use Tilt by hand.')}
      <div class="cam" id="wCam"><video id="wVid" playsinline muted autoplay></video><canvas id="wLine" class="skyline-overlay" aria-hidden="true"></canvas><div class="ang" id="wAng">–</div><div class="nocam" id="wNo">Tap Start</div></div>
      <div class="ring" id="wRing" aria-hidden="true">${ringSvg(new Array(36).fill(null))}</div>
      <p class="small muted ih">${IC.lock}Only on your phone · nothing is sent to JEAME · no pictures kept</p>
      <p class="small" id="wMsg" role="status">Start asks for the camera and the motion sensors. Both are read on this phone only.</p>
      <div class="grid2"><button class="btn primary" type="button" id="wGo">${IC.sky}Start</button><button class="btn blue" type="button" id="wUse" disabled>${IC.check}Use it</button></div>`,
      () => { closed = true; stop(); });
    const els = { vid: $('#wVid', body), line: $('#wLine', body), ang: $('#wAng', body), no: $('#wNo', body), msg: $('#wMsg', body), go: $('#wGo', body), use: $('#wUse', body), ring: $('#wRing', body) };
    function stop() { running = false; clearInterval(timer); timer = null; stopCam(); stopCam = () => {}; unsub(); unsub = () => {}; document.removeEventListener('visibilitychange', onVis); }
    const onVis = () => { if (document.visibilityState === 'hidden' && running) { stop(); els.go.disabled = false; els.go.innerHTML = IC.redo + 'Carry on'; els.msg.textContent = 'Paused: the camera stops when the screen goes off.'; } };
    const screenAngle = () => (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? (window.orientation + 360) % 360 : 0);
    function camHeading() {
      if (o.ios && o.heading != null) return o.accuracy != null && o.accuracy > 25 ? null : o.heading;   // iOS: webkitCompassHeading (assumed to follow the camera when upright: check on the phone); a poor fix counts as no compass
      if (o.absolute && o.alpha != null) return SK.cameraHeading(o.alpha, o.beta, o.gamma);
      return null;
    }
    function analyse() {
      if (!running || !els.vid.videoWidth) return;
      const vw = els.vid.videoWidth, vh = els.vid.videoHeight;
      const { px, W, H } = CP.pixelsOf(els.vid, vw, vh, 96);
      const big = CP.pixelsOf(els.vid, vw, vh, 240);   // a larger copy for the blur check only
      const roll = o.beta != null ? SK.rollOf(o.beta, o.gamma ?? 0, screenAngle()) : null;
      const seg = SK.segment(px, W, H), q = SK.quality(px, W, H, { roll, seg, blurPx: { px: big.px, W: big.W, H: big.H } });
      frames++;
      drawLine(seg, W, H);
      const pitch = o.beta != null ? SK.pitchOf(o.beta, o.gamma ?? 0) : null, head = camHeading(), now = performance.now();
      if (head != null) compass = true;
      // moving too fast blurs the picture and smears the headings
      let fast = false; if (head != null && lastHead != null) { const d = Math.abs(((head - lastHead) % 360 + 540) % 360 - 180); fast = d / Math.max(0.05, (now - lastT) / 1000) > 40; }
      lastHead = head; lastT = now;
      if (pitch == null) { els.msg.textContent = 'No tilt reading: the angles can’t be worked out. Close this and count fists.'; return; }
      if (!q.ok || fast) { els.msg.textContent = fast ? 'Slower, please: pan gently.' : q.messages[0]; return; }
      const f = SK.fovs(vw, vh, settings.camFov || SK.DEFAULT_LONG_FOV);
      SK.addSamples(sk, SK.frameSamples(seg, W, H, { pitch, heading: head, vfov: f.v, hfov: f.h }));
      good++;
      const r = SK.finish(sk);
      els.ring.innerHTML = ringSvg(r.angles, head);
      const el = head != null ? r.angles[SK.binOf(head)] : r.rel;
      els.ang.textContent = el != null ? `${el}°` : '–';
      els.msg.textContent = head != null ? `${r.measured} of 36 directions measured. ${r.measured < SKY_PARTIAL ? 'Keep panning slowly: under 18 it counts as partial.' : 'Pan across the whole view, then Use it.'}`
        : `No compass here: measuring straight ahead. ${good} good frames.`;
      els.use.disabled = !(r.measured >= 3 || (head == null && r.rel != null && good >= 5));
    }
    function drawLine(seg, W, H) {
      const c = els.line, r = c.getBoundingClientRect(); c.width = Math.round(r.width) || 1; c.height = Math.round(r.height) || 1;
      const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
      // the video is shown with object-fit: cover: map the analysed picture onto the visible box
      const vw = els.vid.videoWidth, vh = els.vid.videoHeight, k = Math.max(c.width / vw, c.height / vh), ox = (c.width - vw * k) / 2, oy = (c.height - vh * k) / 2;
      g.strokeStyle = '#F59D23'; g.lineWidth = 3; g.beginPath();
      for (let x = 0; x < W; x++) { const X = ox + (x + 0.5) / W * vw * k, Y = oy + seg.rows[x] / H * vh * k; x ? g.lineTo(X, Y) : g.moveTo(X, Y); }
      g.stroke();
    }
    els.go.addEventListener('click', async () => {
      els.go.disabled = true;
      try { await SN.requestOrientation(); unsub = SN.watchOrientation(e => {
          o.beta = e.beta; o.gamma = e.gamma; o.ios = o.ios || e.ios; o.accuracy = e.accuracy;
          if (e.heading != null && e.ios) o.heading = e.heading;              // iOS compass
          if (e.absolute && e.alpha != null) { o.alpha = e.alpha; o.absolute = true; }   // Android: only an absolute alpha gives a heading
        }); }
      catch (e) { els.msg.textContent = (e && e.message ? e.message + ' ' : '') + 'Without motion sensors the angle can’t be measured. Close this and count fists.'; els.go.disabled = false; return; }
      if (closed) { unsub(); return; }
      try { stopCam = await SN.startCamera(els.vid); if (closed) { stopCam(); unsub(); return; } els.no.classList.add('hidden'); if (stopCam.facing === 'user') els.msg.textContent = 'Only a front camera here: turn the phone round, or count fists.'; }
      catch (e) { unsub(); unsub = () => {}; els.no.textContent = e.message; els.msg.textContent = 'No camera: tilt by hand or count fists instead.'; els.go.disabled = false; return; }
      running = true; document.addEventListener('visibilitychange', onVis);
      els.go.disabled = false; els.go.innerHTML = IC.close + 'Stop';
      els.go.onclick = () => { if (running) { stop(); els.go.innerHTML = IC.redo + 'Carry on'; els.go.onclick = null; } };
      timer = setInterval(analyse, 300);
    });
    els.use.addEventListener('click', () => {
      const r = SK.finish(sk);
      stop();
      let save;
      if (r.measured >= 3) {
        const winHead = space.dirMeasured && space.dirDeg != null ? space.dirDeg : null;
        const el = SK.skyElFrom(r.angles, winHead) ?? SK.skyElFrom(r.angles, null);
        save = () => { space.skyline = { angles: r.angles, at: Date.now(), vfov: settings.camFov || null, compass: true, measured: r.measured }; space.skyEl = el; space.obst = E.bandFromElevation(el); };
      } else if (r.rel != null) {
        save = () => { delete space.skyline; space.skyEl = r.rel; space.obst = E.bandFromElevation(r.rel); };
      } else return;
      const done = () => { save(); saveLater(space); if (stillOn(space, 'light')) rerenderStep();
        toast(`Saved: ${space.skyEl}°, ${OBST_TXT[space.obst].toLowerCase()}${space.skyline ? `, ${skyCount(space.skyline)}` : ''}. No pictures kept.`, 4200); };
      // a partial sweep (or one without a compass) never silently replaces an answer the person gave by hand
      const manual = !space.skyline && (space.skyEl != null || space.obst);
      const partial = r.measured < SKY_PARTIAL;
      if (manual && partial) {
        const was = space.skyEl != null ? `${space.skyEl}°` : OBST_TXT[space.obst].toLowerCase();
        confirmSheet('Use the partial sweep?', `Only ${r.measured >= 3 ? r.measured + ' of 36 directions were' : 'straight ahead was'} measured. Replace your answer (${esc(was)}) with the sweep?`, 'Replace', done);
        return;
      }
      closeSheet(); done();
    });
  }
  // the 36 directions as a ring: measured ones coloured by height, the current heading marked
  function ringSvg(angles, head) {
    let p = '';
    angles.forEach((a, k) => { const t0 = (k * 10 - 5 - 90) * Math.PI / 180, t1 = (k * 10 + 5 - 90) * Math.PI / 180, r0 = 26, r1 = 26 + (a == null ? 4 : 6 + a / 90 * 18);
      p += `<path d="M${50 + r0 * Math.cos(t0)} ${50 + r0 * Math.sin(t0)}L${50 + r1 * Math.cos(t0)} ${50 + r1 * Math.sin(t0)}L${50 + r1 * Math.cos(t1)} ${50 + r1 * Math.sin(t1)}L${50 + r0 * Math.cos(t1)} ${50 + r0 * Math.sin(t1)}Z" fill="${a == null ? '#E3E0D8' : 'var(--c-light)'}"/>`; });
    const h = head == null ? '' : `<path d="M50 50L${50 + 50 * Math.cos((head - 90) * Math.PI / 180)} ${50 + 50 * Math.sin((head - 90) * Math.PI / 180)}" stroke="#0A0A0A" stroke-width="1.5"/>`;
    return `<svg viewBox="0 0 100 100" width="120" height="120">${p}${h}<text x="50" y="12" text-anchor="middle" font-size="8" font-family="Arial">N</text></svg>`;
  }
  // ---------- Camera field of view: one-minute calibration ----------
  // 1. A level edge (window sill, shelf) on the middle line: tap. 2. Tilt the phone down until the edge touches the top
  // line: tap. The two tilts and the line's position give the vertical field of view (skyline.js vfovFromCalibration).
  function openCamCal() {
    let stopCam = () => {}, unsub = () => {}, o = { beta: null, gamma: null }, A = null, closed = false;
    const TOP = 0.15;
    const body = openSheet('Calibrate the camera', `
      ${tips([[IC.ruler, 'Find a level edge: a window sill or a shelf'], [IC.hand, '1. Edge on the middle line, tap'], [IC.hand, '2. Tilt down until the edge reaches the top line, tap']])}
      <div class="cam"><video id="kVid" playsinline muted autoplay></video><div class="hl"></div><div class="hl" style="top:${TOP * 100}%"></div><div class="nocam" id="kNo">Tap Start</div></div>
      <p class="small" id="kMsg" role="status">Start asks for the camera and the motion sensors.</p>
      <div class="grid2"><button class="btn primary" type="button" id="kGo">${IC.camera}Start</button><button class="btn blue" type="button" id="kTap" disabled>${IC.check}Middle line</button></div>`,
      () => { closed = true; stopCam(); unsub(); });
    const msg = $('#kMsg', body), go = $('#kGo', body), tap = $('#kTap', body);
    go.addEventListener('click', async () => {
      go.disabled = true;
      try { await SN.requestOrientation(); unsub = SN.watchOrientation(e => { o = e; }); stopCam = await SN.startCamera($('#kVid', body)); if (closed) { stopCam(); unsub(); return; } $('#kNo', body).classList.add('hidden'); tap.disabled = false; msg.textContent = 'Put the edge on the middle line, phone upright, then tap.'; }
      catch (e) { msg.textContent = e.message || 'No camera or motion sensors here.'; go.disabled = false; }
    });
    tap.addEventListener('click', () => {
      const p = SK.pitchOf(o.beta, o.gamma ?? 0); if (p == null) { msg.textContent = 'No tilt reading yet.'; return; }
      if (A == null) { A = p; tap.innerHTML = IC.check + 'Top line'; msg.textContent = 'Now tilt down until the edge touches the top line, then tap.'; return; }
      const v = SK.vfovFromCalibration(A, p, TOP), vid = $('#kVid', body);
      if (v == null) { A = null; tap.innerHTML = IC.check + 'Middle line'; msg.textContent = 'That didn’t work. Start again from the middle line.'; return; }
      // stored as the long side's field of view, whatever the way the phone was held
      const w = vid.videoWidth || 3, h = vid.videoHeight || 4, long = h >= w ? v : 2 * Math.atan(Math.tan(v / 2 * Math.PI / 180) * w / h) * 180 / Math.PI;
      settings.camFov = Math.round(long * 10) / 10; saveSettings(); closeSheet(); if (location.hash.startsWith('#/about')) renderAbout();
      toast(`Saved: ${nf(settings.camFov, 0)}° field of view.`);
    });
  }
  // ---------- Window size from a photo, with an A4 sheet on the glass (estimated) ----------
  function openA4(i) {
    const space = cur; let img = null, pts = [], url = null;
    const body = openSheet('Window from a photo', `
      ${tips([[IC.file, 'Tape a sheet of A4 paper flat on the glass, upright'], [IC.camera, 'Photo of the whole window, as straight on as you can'], [IC.hand, 'Tap the 4 corners of the sheet, then the 4 corners of the glass: top-left, top-right, bottom-right, bottom-left']])}
      <label class="btn quiet block" for="a4File">${IC.camera}Take or choose the photo</label><input id="a4File" type="file" accept="image/*" capture="environment" class="sr">
      <div class="a4box"><canvas id="a4C" style="width:100%;touch-action:none;display:block"></canvas></div>
      <p class="small" id="a4Msg" role="status">Estimated: usually within about 10%. A tape measure is better.</p>
      <div class="grid2" id="a4Btns" hidden><button class="btn quiet" type="button" id="a4Undo">${IC.redo}Undo</button><button class="btn blue" type="button" id="a4Use" disabled>${IC.check}Use it</button></div>`,
      () => { if (url) URL.revokeObjectURL(url); });
    const c = $('#a4C', body), msg = $('#a4Msg', body), use = $('#a4Use', body);
    const demo = guideOn() ? GD.a4Demo(c) : null;   // Jeame shows the order of the corners until there is a photo
    let res = null;
    const draw = () => {
      if (!img) return; const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
      pts.forEach((p, k) => { g.fillStyle = k < 4 ? '#283583' : '#AC2B30'; g.beginPath(); g.arc(p[0], p[1], Math.max(4, c.width / 120), 0, 7); g.fill(); });
      const need = pts.length < 4 ? `Sheet corner ${pts.length + 1} of 4` : pts.length < 8 ? `Glass corner ${pts.length - 3} of 4` : '';
      res = pts.length === 8 ? SK.windowFromA4(pts.slice(0, 4), pts.slice(4)) : null;
      msg.textContent = need ? need + ' (top-left, top-right, bottom-right, bottom-left)' : res ? `About ${nfx(res.w, 2)} × ${nfx(res.h, 2)} m (estimated)` : 'Those points don’t make a window. Undo and try again.';
      use.disabled = !res;
    };
    $('#a4File', body).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const p = await CP.fromImageFile(f); url = URL.createObjectURL(p.blob); img = new Image(); img.onload = () => { if (demo) demo.stop(); $('#a4Btns', body).hidden = false; c.width = p.w; c.height = p.h; pts = []; draw(); }; img.src = url; }   // re-encoded: no Exif/GPS, never stored
      catch (er) { msg.textContent = er.message || 'That picture can’t be opened.'; }
    });
    c.addEventListener('click', e => { if (!img || pts.length >= 8) return; const r = c.getBoundingClientRect(); pts.push([(e.clientX - r.left) / r.width * c.width, (e.clientY - r.top) / r.height * c.height]); draw(); });
    $('#a4Undo', body).addEventListener('click', () => { pts.pop(); draw(); });
    use.addEventListener('click', () => {
      if (!res) return;
      space.windows[i] = Object.assign({}, space.windows[i], { w: String(res.w), h: String(res.h) });
      space.winEst = space.winEst || []; space.winEst[i] = true;
      saveLater(space); closeSheet(); if (stillOn(space, 'room')) rerenderStep();
      toast(`Saved, estimated: ${nfx(res.w, 2)} × ${nfx(res.h, 2)} m. The photo isn’t kept.`);
    });
  }

  // ---------- Tool: distance on the map ----------
  async function openMap() {
    let map = null, pts = [], layer = null;
    const body = openSheet('Building opposite', `
      <p class="small ih" id="mNote">${IC.info}<span>${esc(MAP_NOTE)}</span></p>
      ${tips([[IC.hand, '1. Tap your window'], [IC.sky, '2. Tap the wall straight across']])}
      <button class="btn quiet" type="button" id="mLoad">${IC.map}Show the map</button>
      <div class="mapbox hidden" id="mBox" role="application" aria-label="Map"></div>
      <div class="row between"><span id="mRes" class="tnum" role="status">Tap your window</span><button class="linkbtn ih" type="button" id="mLoc">${IC.pin}<span>My location</span></button></div>
      <div class="grid2" style="margin-top:10px"><button class="btn quiet" type="button" id="mReset">${IC.redo}Reset</button><button class="btn blue" type="button" id="mUse" disabled>${IC.check}Use it</button></div>`,
      () => { if (map) { map.remove(); map = null; } });
    const res = $('#mRes', body), use = $('#mUse', body);
    // nothing is loaded until the person has read the line above and taps "Show the map" (legal R06)
    await new Promise(r => $('#mLoad', body).addEventListener('click', r, { once: true }));
    $('#mLoad', body).classList.add('hidden'); $('#mBox', body).classList.remove('hidden');
    let L;
    try { L = await SN.loadLeaflet(); } catch (e) { res.textContent = e.message + ' Type it instead.'; return; }
    if (!$('#mBox', body)) return;
    // zoom 17 (legal C2): 0.84 m per pixel at Milan; the map box on a 375 px phone (339 × 406 px) shows about 285 × 340 m,
    // about 335 m wide on a 430 px phone. The tiles fetched (256 px each, about 215 m) cover roughly 3 × 3 tiles around it.
    map = L.map($('#mBox', body), { zoomControl: true, attributionControl: true }).setView([45.4642, 9.19], MAP_ZOOM);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    layer = L.layerGroup().addTo(map);
    setTimeout(() => map && map.invalidateSize(), 320);
    // the location is asked only when the person taps "My location" (legal C2)
    const locate = () => { if (!map) return; SN.getLocation().then(p => { if (map) map.setView([p.lat, p.lon], MAP_ZOOM); }).catch(e => { res.textContent = e.message + ' Move the map by hand.'; }); };
    $('#mLoc', body).addEventListener('click', locate);
    const draw = () => {
      layer.clearLayers();
      pts.forEach((p, i) => L.circleMarker(p, { radius: 7, color: '#fff', weight: 2, fillColor: i ? '#AC2B30' : '#283583', fillOpacity: 1 }).addTo(layer));
      if (pts.length === 2) {
        L.polyline(pts, { color: '#AC2B30', weight: 3, dashArray: '6 6' }).addTo(layer);
        const d = map.distance(pts[0], pts[1]);
        res.innerHTML = `<b>${nf(d, 0)} m</b>${d > 30 ? ' (over 30: saved as 30)' : ''}`;
        use.disabled = false; use.dataset.v = String(Math.min(30, Math.round(d)));
      } else { res.textContent = pts.length ? 'Now the wall opposite' : 'Tap your window'; use.disabled = true; }
    };
    map.on('click', e => { if (pts.length >= 2) pts = []; pts.push(e.latlng); draw(); });
    $('#mReset', body).addEventListener('click', () => { pts = []; draw(); });
    use.addEventListener('click', () => { cur.answers.ODIST = use.dataset.v; cur.meta.odistFromMap = true; touch(); closeSheet(); rerenderStep(); toast(`Saved: ${use.dataset.v} m`); });
  }

  // ---------- Tool: weather ----------
  // Lookups take a while, and people move on meanwhile. The answer goes to the space it was asked for, and the
  // screen is only redrawn if that same step is still showing.
  function saveLater(s) { s.updated = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(persist, 250); }
  function stillOn(s, step) { return cur === s && curStep === step && location.hash.endsWith('/' + step); }
  async function checkWeather(which, btn) {
    if (!FLAGS.weatherLookup) return;   // switched off in the beta (legal R34)
    const s = cur, step = curStep, old = btn.innerHTML; btn.disabled = true; btn.innerHTML = IC.cloud + '<span>Checking…</span>';
    try {
      const loc = await SN.getLocation(); const w = await SN.weatherNow(loc);
      const prev = s.answers[which];
      s.answers[which] = w.kind === 'rain' ? 'rain' : w.kind === 'wind' ? 'wind' : (prev === 'dry-open' ? 'dry-open' : 'dry-closed');
      s.meta.weather = Object.assign({}, s.meta.weather, { [which]: { kind: w.kind, wind: w.wind, time: w.time } });
      saveLater(s);
      if (!stillOn(s, step)) return;
      rerenderStep();
      toast(w.kind === 'rain' ? 'Raining. Better on a dry day.' : w.kind === 'wind' ? `Windy, ${nf(w.wind, 0)} km/h. Better on a calm day.` : `Dry, wind ${nf(w.wind, 0)} km/h. Pick open or closed.`, 4200);
    } catch (e) {
      btn.disabled = false; btn.innerHTML = old;
      if (stillOn(s, step)) toast(e && e.name !== 'TypeError' && e.message ? e.message : 'Couldn’t check the weather.', 4200);
    }
  }

  // ---------- Tool: nearby ----------
  async function lookupNearby(btn) {
    const s = cur, step = curStep, sub = btn.querySelector('.tx span'), old = sub.textContent; btn.disabled = true;
    try {
      sub.textContent = 'Finding you…';
      const loc = await SN.getLocation();
      sub.textContent = 'Searching, up to a minute…';
      const nb = await SN.nearby(loc);
      // rounded already in sensors.js (legal R49): distances to 50 m, minutes whole
      const keep = x => x ? { name: x.name, min: Math.max(1, Math.round(x.min)), d: Math.round(x.d / 50) * 50 } : null;
      s.meta.nearby = { park: keep(nb.park), food: keep(nb.food), pharmacy: keep(nb.pharmacy), transport: keep(nb.transport), at: Date.now() };
      s.meta.mapFilled = s.meta.mapFilled || {};
      const n = s.meta.nearby, filled = [];
      if (prof(s) === 'home') {
        const pm = n.park ? n.park.min : Infinity;
        const c1 = pm < 5 ? '4' : pm <= 10 ? '3' : pm <= 20 ? '1' : '0';
        const cnt = ['food', 'pharmacy', 'transport'].filter(k => n[k] && n[k].min <= 10).length;
        const c2 = ['0', '1', '2', '4'][cnt];
        s.answers.C1 = c1; s.answers.C2 = c2; s.meta.mapFilled.C1 = c1; s.meta.mapFilled.C2 = c2; filled.push('park', 'shops and transport');
      } else {
        if (n.park && n.park.min <= 5) { s.answers.CC2 = '4'; s.meta.mapFilled.CC2 = '4'; filled.push('park'); }
      }
      saveLater(s);
      if (!stillOn(s, step)) { toast(`Nearby places saved for “${s.name || s.code}”`, 3600); if (cur === s) live(); return; }
      rerenderStep();
      toast(filled.length ? 'Filled in from the map. Check below.' : 'Done. Use the list below.', 3600);
    } catch (e) {
      btn.disabled = false; sub.textContent = old;
      if (stillOn(s, step)) toast(e && e.name !== 'TypeError' && e.message ? e.message : 'Couldn’t look up nearby places.', 4200);
    }
  }

  // ---------- The 30-day rule and "Delete everything" ----------
  // Pictures are deleted the first time the app opens 30 days after they were saved in the app (the clock is the time
  // the picture was added, capture.js Media.add, also for photos chosen from the gallery).
  async function purgePictures() {
    try { const n = await CP.Media.purgeOld(30); if (n) { toast(`${n} picture${n === 1 ? '' : 's'} saved more than 30 days ago deleted from this phone.`, 4200); if (curStep === 'capture') fillCapture(); } return n; }
    catch (e) { return 0; }
  }
  // Everything this app keeps on the phone: spaces and settings (localStorage), pictures (IndexedDB, the whole
  // database), the offline copy (Cache Storage) and the service worker. Then the app starts fresh.
  async function wipeAll() {
    closeSheet(true);
    spaces = []; cur = null; clearTimeout(saveTimer);
    try { for (const k of Object.keys(localStorage)) if (k === STORE || k === SETTINGS || k.startsWith('jeameIndex')) localStorage.removeItem(k); } catch (e) {}
    try { sessionStorage.clear(); } catch (e) {}
    await CP.Media.destroy().catch(() => {});
    try { if (window.caches) for (const k of await caches.keys()) if (k.startsWith('jeame-index-')) await caches.delete(k); } catch (e) {}
    // only this app's own service worker (scope = the app's folder, /indexscore/ on jeame.space), never another one on the site
    try { if (navigator.serviceWorker) { const own = new URL('./', location.href).href; for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === own) await r.unregister(); } } catch (e) {}
    settings = loadSettings(); storageOk = true;
    toast('Everything deleted from this phone.', 3600);
    location.hash = '#/'; route();
  }

  // ---------- Export ----------
  function download(name, text, type) {
    const blob = new Blob([text], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
  function csvAll() {
    const codes = new Set(); spaces.forEach(s => Object.keys(s.answers || {}).forEach(c => codes.add(c)));
    const cols = ['code', 'name', 'type', 'neighbourhood', 'created', 'updated', 'complete', 'total', 'band', 'light', 'quiet', 'privacy', 'flex', 'conn', 'sentence',
      'people', 'roomPeople', 'room_type', 'depth', 'width', 'area', 'ceil', 'refl', 'windows', 'dir', 'dirDeg', 'obst', 'skyEl', 'adf', 'window_floor_pct', 'direct_sun', 'layout', 'habArea', 'totArea', 'seats', 'seatArea',
      ...[...codes].sort(), 'notes'];
    // a cell starting with = + - @ (or tab/CR) would run as a formula in a spreadsheet: prefix it with ' (numbers stay numbers)
    const q = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = spaces.map(s0 => {
      const s = forShare(s0), sc = score(s), r = s.room || {}, lc = sc.lc;
      const base = { code: s.code, name: s.name, type: s.type, neighbourhood: s.area, created: isoOf(s.created), updated: isoOf(s.updated), complete: sc.complete, total: sc.complete ? sc.total : '', band: sc.band || '',
        light: sc.res.light, quiet: sc.res.quiet, privacy: sc.res.privacy, flex: sc.res.flex, conn: sc.res.conn, sentence: sc.sentence,
        people: E.household(s).people, roomPeople: s.roomPeople, room_type: r.type, depth: r.depth, width: r.width, area: r.area, ceil: r.ceil, refl: r.refl,
        windows: (s.windows || []).filter(w => w.w && w.h).map(w => `${w.w}x${w.h}@${w.s ?? E.DEFAULT_SILL}`).join(' '), dir: s.dir, dirDeg: s.dirDeg, obst: s.obst, skyEl: s.skyEl,
        adf: lc.adf != null ? lc.adf.toFixed(2) : '', window_floor_pct: lc.ratio != null ? lc.ratio.toFixed(1) : '', direct_sun: lc.direct != null ? Math.round(lc.direct) : '',
        layout: s.layout, habArea: s.habArea, totArea: s.totArea, seats: s.seats, seatArea: s.seatArea, notes: s.notes };
      return cols.map(c => q(c in base ? base[c] : (s.answers || {})[c])).join(',');
    });
    return '﻿' + q(csvNotice(stamp())) + '\n' + cols.join(',') + '\n' + rows.join('\n') + '\n';
  }
  function debugReport(s) {
    const sc = score(s);
    // test report for the designer review mode only; no browser or device details (legal R50)
    return JSON.stringify({ app: 'JEAME Index', appVersion: APP_VERSION, method: E.METHOD_VERSION, notice: NOTICE, at: new Date().toISOString(),
      selfTest: E.selfTest().ok, mic: { offset: settings.micOffset, calibrated: settings.micCalibrated },
      score: { complete: sc.complete, total: sc.total, band: sc.band, pillars: sc.res, sentence: sc.sentence, flags: sc.flags.map(f => f.text), fixes: sc.fixes.map(f => f.id),
        inputs: Object.fromEntries(PK.map(k => [k, sc.pillars[k].map(([c, p, m]) => `${c} ${p}/${m}`)])),
        light: { adf: sc.lc.adf, ratio: sc.lc.ratio, direct: sc.lc.direct, depthFail: sc.lc.depthFail } },
      space: s }, null, 2);
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch (e) { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) {} ta.remove(); return ok; }
  }
  function importJson(file) {
    const fr = new FileReader();
    fr.onload = () => {
      const notOurs = /\.csv$/i.test(file.name) ? 'That’s the CSV. Import the JSON file instead.' : 'Not a JEAME Index file. Choose a .json saved from this app.';
      let d; try { d = JSON.parse(fr.result); } catch (e) { toast(notOurs, 4200); return; }
      try {
        const list = Array.isArray(d) ? d : d && Array.isArray(d.spaces) ? d.spaces : d && d.space ? [d.space] : null;
        if (!list) { toast(notOurs, 4200); return; }
        let added = 0, updated = 0, same = 0;
        let skipped = 0;
        for (const s of list.slice(0, 500)) {
          if (!isObj(s) || !isObj(s.answers)) { skipped++; continue; }
          const copy = cleanSpace(s);
          if (!copy) { skipped++; continue; }
          try { E.score(copy); } catch (e) { skipped++; continue; }   // never keep a space the engine can't read
          // the same space saved earlier: keep whichever copy was edited last, never duplicate it
          const i = copy.id ? spaces.findIndex(x => x.id === copy.id) : -1;
          if (i >= 0) {
            if ((copy.updated || 0) > (spaces[i].updated || 0)) { copy.code = spaces[i].code; spaces[i] = copy; updated++; } else same++;
            continue;
          }
          if (!copy.id) copy.id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          if (!copy.code || spaces.some(x => x.code === copy.code)) copy.code = newCode(copy.type);
          spaces.push(copy); added++;
        }
        persist();
        const parts = [];
        if (added) parts.push(`${added} new space${added === 1 ? '' : 's'}`);
        if (updated) parts.push(`${updated} updated`);
        if (same) parts.push(`${same} already here`);
        if (skipped) parts.push(`${skipped} unreadable, left out`);
        toast(added || updated ? `Imported: ${parts.join(', ')}` : same ? 'Nothing new: it’s all here already.' : skipped ? `Nothing imported: ${skipped} unreadable.` : 'Nothing to import.', 4200); go('#/');
      } catch (e) { toast('Couldn’t read that file. Nothing imported.', 4200); }
    };
    fr.onerror = () => toast('Couldn’t open that file.', 4200);
    fr.readAsText(file);
  }

  // ---------- Input handling ----------
  // Every typed number. lo–hi is what is usual (outside it: "check this", still counted). min/max are hard
  // limits: outside them a value can't be right (a negative depth, 450 m for 450 cm), so it is left out of the
  // score until it is fixed. gt: must be more than min. cm: a metre field where centimetres are a likely slip.
  const RULES = {
    'room.depth': { lo: 1, hi: 30, min: 0, gt: true, max: 100, u: 'm', cm: true },
    'room.width': { lo: 1, hi: 30, min: 0, gt: true, max: 100, u: 'm', cm: true },
    'room.area': { lo: 4, hi: 600, min: 0, gt: true, max: 5000, u: 'm²' },
    'room.ceil': { lo: 2, hi: 8, min: 1.5, max: 30, u: 'm', cm: true },
    'win.w': { lo: 0.2, hi: 8, min: 0, gt: true, max: 30, u: 'm', cm: true, usual: 'usually 0.4–3 m wide' },
    'win.h': { lo: 0.2, hi: 5, min: 0, gt: true, max: 20, u: 'm', cm: true, usual: 'usually 0.5–3 m tall' },
    'win.s': { lo: 0, hi: 3, min: 0, max: 20, u: 'm', cm: true, usual: 'usually 0–1.2 m' },
    'answers.Q1': { lo: 20, hi: 110, min: 0, max: 140, u: 'dB' },
    'answers.QN1': { lo: 20, hi: 110, min: 0, max: 140, u: 'dB' },
    'answers.CS1': { lo: 30, hi: 110, min: 0, max: 140, u: 'dB' },
    'answers.QN2': { min: 0, int: true },
    'answers.ODIST': { min: 0, u: 'm' },
    'habArea': { lo: 9, hi: 1000, min: 0, gt: true, max: 20000, u: 'm²' },
    'totArea': { lo: 9, hi: 1000, min: 0, gt: true, max: 20000, u: 'm²' },
    'seats': { lo: 1, hi: 1000, min: 1, int: true },
    'seatArea': { lo: 5, hi: 2000, min: 0, gt: true, max: 100000, u: 'm²' },
    'answers.CR2N': { min: 0, int: true, ofSeats: true },
    'answers.CR5N': { min: 0, int: true, ofSeats: true },
    'answers.CR3G': { lo: 0, hi: 5, min: 0, max: 50, u: 'm', cm: true },
    'answers.CR4W': { lo: 0.3, hi: 5, min: 0, max: 50, u: 'm', cm: true },
  };
  const ruleKey = path => (/^windows\.\d+\.(w|h|s)$/.test(path) ? 'win.' + path.slice(-1) : path);
  const usable = (R, v) => v != null && !(R.gt ? v <= R.min : v < R.min) && !(R.max != null && v > R.max);
  // what is wrong with a typed value: { msg, counted, fix } or null when it is fine
  function judge(path, raw, s = cur) {
    const R = RULES[ruleKey(path)];
    if (raw === '' || raw == null) return null;
    const v = num(raw);
    if (v == null) return { msg: 'Not a number, so it’s ignored.', counted: false };
    if (!R) return null;
    const u = R.u ? ' ' + R.u : '';
    let fix = null;
    if (R.cm && R.hi != null && v > R.hi && v / 100 >= R.lo && v / 100 <= R.hi) fix = Math.round(v) / 100;
    if (!usable(R, v)) {
      if (R.gt ? v <= R.min : v < R.min) return { msg: R.min > 0 && !R.gt ? `Must be at least ${nf(R.min, 2)}${u}, so it’s ignored.` : R.gt ? 'Must be more than 0, so it’s ignored.' : 'Can’t be negative, so it’s ignored.', counted: false };
      return { msg: `${nf(v, 2)}${u} can’t be right, so it’s ignored.`, counted: false, fix };
    }
    if (R.int && Math.round(v) !== v) return { msg: 'Use a whole number.', counted: true };
    if (R.ofSeats) { const st = num(s.seats); if (st && v > st) return { msg: `More than the ${nf(st, 0)} seats.`, counted: true }; }
    if (R.lo != null && (v < R.lo || v > R.hi)) return { msg: R.usual ? `Check: ${R.usual}.` : `Check: ${nf(v, 2)}${u} is unusual.`, counted: true, fix };
    return null;
  }
  // a copy of the space without the values that can't be right, so a slip never turns into a score
  function sane(s) {
    if (!s) return s;
    const c = JSON.parse(JSON.stringify(s));
    const drop = (o, k, path) => { if (o && o[k] != null && o[k] !== '') { const j = judge(path, o[k], s); if (j && !j.counted) delete o[k]; } };
    ['depth', 'width', 'area', 'ceil'].forEach(k => drop(c.room, k, 'room.' + k));
    (c.windows || []).forEach((w, i) => ['w', 'h', 's'].forEach(k => drop(w, k, `windows.${i}.${k}`)));
    ['habArea', 'totArea', 'seats', 'seatArea'].forEach(k => drop(c, k, k));
    Object.keys(c.answers || {}).forEach(k => { if (RULES['answers.' + k]) drop(c.answers, k, 'answers.' + k); });
    return c;
  }
  const score = s => E.score(sane(s));
  // the typed values that are left out of the score, for the result screen
  function badInputs(s) {
    const out = [], add = (path, raw, label, step) => { const j = judge(path, raw, s); if (j && !j.counted) out.push({ label, raw, step }); };
    const r = s.room || {};
    add('room.depth', r.depth, 'Room depth', 'room'); add('room.width', r.width, 'Room width', 'room'); add('room.area', r.area, 'Floor area', 'room'); add('room.ceil', r.ceil, 'Ceiling height', 'room');
    (s.windows || []).forEach((w, i) => { const n = (s.windows.length > 1 ? `Window ${i + 1} ` : 'Window '); add(`windows.${i}.w`, w.w, n + 'width', 'windows'); add(`windows.${i}.h`, w.h, n + 'height', 'windows'); add(`windows.${i}.s`, w.s, n + 'height off the floor', 'windows'); });
    const a = s.answers || {};
    [['Q1', 'Day sound', 'quiet'], ['QN1', 'Night sound', 'quiet'], ['QN2', 'Times above 45 dB', 'quiet'], ['CS1', 'Sound', 'quiet'], ['ODIST', 'Distance to the facing building', 'privacy'],
      ['CR2N', 'Seats with the back covered', 'privacy'], ['CR5N', 'Seats away from the door', 'privacy'], ['CR3G', 'Gap between tables', 'privacy'], ['CR4W', 'Narrowest aisle', 'privacy']]
      .forEach(([c, l, st]) => add('answers.' + c, a[c], l, st));
    add('seats', s.seats, 'Seats', 'privacy'); add('seatArea', s.seatArea, 'Seating floor', 'privacy');
    add('habArea', s.habArea, 'Habitable area', 'space'); add('totArea', s.totArea, 'Total floor area', 'space');
    return out;
  }
  function checkRange(path, raw) {
    const m = path.match(/^windows\.(\d+)\.(w|h|s)$/);
    let el = $(`[data-warn="${path}"]`), j = judge(path, raw), fixPath = path;
    if (m) {
      // one warning line per window card: show the first field with a problem
      el = $(`[data-warn="windows.${m[1]}"]`); const w = cur.windows[m[1]] || {}; j = null;
      for (const [k, name] of [['w', 'Width'], ['h', 'Height'], ['s', 'Off floor']]) {
        const jj = judge(`windows.${m[1]}.${k}`, w[k]);
        if (jj) { j = Object.assign({}, jj, { msg: `${name}: ${jj.msg.replace(/^Check: /, '').replace(/^[A-Z](?=[a-z’])/, c => c.toLowerCase())}` }); fixPath = `windows.${m[1]}.${k}`; break; }
      }
    }
    if (el) {
      el.innerHTML = j ? IC.warn + '<span>' + esc(j.msg) + (j.fix != null ? ` <button class="linkbtn" type="button" data-act="fixcm" data-path="${fixPath}" data-v="${j.fix}">Meant ${nfx(j.fix, 2)} m?</button>` : '') + '</span>' : '';
      el.hidden = !j;
    }
    // each box is marked by its own value (a window card shares one warning line, not one red border)
    const mark = p => { const inp = $(`[data-bind="${p}"]`); if (inp) inp.setAttribute('aria-invalid', judge(p, getPath(cur, p)) ? 'true' : 'false'); };
    if (m) ['w', 'h', 's'].forEach(k => mark(`windows.${m[1]}.${k}`));
    else { const inp = $(`[data-bind="${path}"]`); if (inp) inp.setAttribute('aria-invalid', j ? 'true' : 'false'); }
  }
  // the room's area follows depth × width until it is typed by hand; emptied, it follows again
  function autoArea(fillInput = true) {
    const r = cur.room, okD = usable(RULES['room.depth'], num(r.depth)), okW = usable(RULES['room.width'], num(r.width));
    if (r.areaManual) return;
    if (okD && okW) r.area = String(Math.round(num(r.depth) * num(r.width) * 100) / 100); else delete r.area;
    const ai = $('[data-bind="room.area"]'); if (ai && fillInput) ai.value = r.area || '';
    checkRange('room.area', fillInput ? r.area : '');
  }
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'setCode') { settings.visionCode = t.value.trim(); saveSettings(); return; }
    if (t.id === 'nArea') { const w = $('#nAreaWarn'); if (w) w.hidden = !/\d/.test(t.value); return; }
    if (!cur || !t.dataset || !t.dataset.bind) return;
    const path = t.dataset.bind, raw = t.value.trim();
    setPath(cur, path, path === 'notes' ? t.value : raw);
    // emptied by hand: the score goes back to depth × width at once, the field shows it again when it is left
    if (path === 'room.area') { cur.room.areaManual = raw !== ''; if (raw === '') autoArea(false); }
    if (path === 'room.depth' || path === 'room.width') autoArea();
    if (path === 'answers.QN2' && raw === '') delete cur.answers.QN2;
    { const wm = /^windows\.(\d+)\.(w|h)$/.exec(path); if (wm && cur.winEst && cur.winEst[wm[1]]) { cur.winEst[wm[1]] = false; } }
    touch(); if (path !== 'notes') checkRange(path, raw);
    if (path === 'seats') ['answers.CR2N', 'answers.CR5N'].forEach(p => checkRange(p, getPath(cur, p)));
    live();
  });
  document.addEventListener('change', e => {
    if (cur && e.target.dataset && e.target.dataset.bind === 'room.area' && !cur.room.areaManual) { autoArea(); touch(); live(); return; }
    if (cur && ['photoFile', 'photoTake', 'vidFile', 'scanFile'].includes(e.target.id) && e.target.files.length) {
      const fs = [...e.target.files]; e.target.value = '';
      if (e.target.id === 'photoFile' || e.target.id === 'photoTake') addPhotos(fs); else if (e.target.id === 'vidFile') addVideoFile(fs[0]); else openScan(fs[0]);
      return;
    }
    if (e.target.id !== 'importFile' || !e.target.files[0]) return;
    const f = e.target.files[0]; e.target.value = '';   // so choosing the same file again still works
    importJson(f);
  });

  const RERENDER = new Set(['room.type', 'layout', 'answers.OFLOOR', 'answers.NMODE', 'dir', 'obst', 'roomPeople']);
  function afterSet(path) {
    // keep the room type and the flat layout consistent
    if (path === 'room.type') { if (cur.room.type === 'oneroom') cur.layout = 'one'; else if (cur.layout === 'one') cur.layout = 'multi'; }
    if (path === 'layout') { if (cur.layout === 'one') cur.room.type = 'oneroom'; else if (cur.room.type === 'oneroom') cur.room.type = 'living'; }
    if (path === 'obst') { delete cur.skyEl; delete cur.skyline; }
    if (path === 'dir') { cur.dirMeasured = false; delete cur.dirDeg; }
    if (path === 'answers.OFLOOR' && cur.answers.OFLOOR !== '0') delete cur.answers.OSTREET;
    if (path === 'answers.NMODE' && cur.answers.NMODE !== 'full') delete cur.answers.QN2;
    if (path.startsWith('hh.')) { cur.people = E.household(cur).people; delete cur.teenRule; }
    touch();
    if (RERENDER.has(path) && curStep && curStep !== 'result') rerenderStep(); else live();
  }

  const tapAt = {};
  document.addEventListener('click', e => {
    const t = e.target.closest('button, [data-open], label[for]');
    if (!t) return;
    // chips: set or toggle a value
    if (t.dataset.set) {
      const path = t.dataset.set, val = t.dataset.val, curv = getPath(cur, path);
      const on = curv != null && String(curv) === val;
      if (on && t.dataset.keep) return;
      let v = on ? undefined : val;
      if (v !== undefined && (path === 'room.refl')) v = Number(v);
      setPath(cur, path, v);
      const grp = t.parentElement; $$('[data-set]', grp).forEach(b => b.setAttribute('aria-pressed', String(b === t && !on)));
      afterSet(path); return;
    }
    if (t.dataset.stepper) {
      const path = t.dataset.stepper, d = Number(t.dataset.d), min = Number(t.dataset.min), max = Number(t.dataset.max);
      const raw = getPath(cur, path); let v = raw == null || raw === '' ? null : Number(raw);
      if (v == null) v = d > 0 ? Math.max(min, 1) : min; else v = Math.max(min, Math.min(max, v + d));
      setPath(cur, path, path.startsWith('answers.') ? String(v) : v);
      const out = $(`[data-out="${path}"]`); if (out) out.textContent = v;
      afterSet(path); return;
    }
    if (t.dataset.open) { go('#/s/' + t.dataset.open + '/result'); return; }
    if (t.dataset.goto) { go('#/s/' + cur.id + '/' + (MOVED[t.dataset.goto] || stepsOf(cur).some(x => x.id === t.dataset.goto) ? t.dataset.goto : stepsOf(cur)[0].id)); return; }
    if (t.dataset.type) { draftType = t.dataset.type; $$('[data-type]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); const cc = $('#cafeConsent'); if (cc) cc.hidden = draftType !== 'cafe'; return; }
    if (t.dataset.page) { go('#/page/' + t.dataset.page); return; }
    if (t.dataset.lang) { settings.lang = t.dataset.lang === 'it' ? 'it' : 'en'; saveSettings(); route(); return; }
    const act = t.dataset.act; if (!act) return;
    // a double tap must not make two spaces, two windows or two downloads
    if (['create', 'example', 'addwin', 'delwin', 'export-one', 'export-json', 'export-csv', 'debug', 'accept'].includes(act)) {
      const now = Date.now(); if (now - (tapAt[act] || 0) < 900) return; tapAt[act] = now;
    }
    const steps = cur ? stepsOf(cur) : [], i = steps.findIndex(x => x.id === curStep);
    switch (act) {
      case 'tip': nextTip(); break;
      case 'guide': settings.guide = !guideOn(); saveSettings(); renderAbout(); break;
      case 'home': go('#/'); break;
      case 'about': go('#/about'); break;
      case 'new': draftType = 'home'; go('#/new'); break;
      case 'accept': settings.betaOk = { at: Date.now(), terms: 'beta-1' }; saveSettings(); go('#/'); break;
      case 'create': {
        const name = $('#nName').value.trim(), area = $('#nArea').value.trim();
        // cafés only with the owner's agreement (legal: Cafe_Owner_Consent)
        if (draftType === 'cafe' && !($('#nConsent') && $('#nConsent').checked)) { toast('Tick the owner’s agreement first.', 3600); const c = $('#nConsent'); if (c) c.focus(); break; }
        const s = makeSpace(draftType, name, area); if (draftType === 'cafe') s.ownerConsent = Date.now(); spaces.push(s); persist();
        go('#/s/' + s.id + '/' + stepsOf(s)[0].id); break;
      }
      case 'example': {
        // the button is always on the main screen: open the example already in the list, unless its answers were changed
        const we = E.workedExample(), old = spaces.find(x => x.name === 'Worked example' && JSON.stringify(x.answers) === JSON.stringify(we.answers) && score(x).total === E.score(we).total);
        if (old) { go('#/s/' + old.id + '/result'); break; }
        const s = Object.assign(makeSpace('home'), E.workedExample());
        s.name = 'Worked example'; s.area = 'Milan'; s.code = newCode('home'); s.meta = {}; s.windows = s.windows.map(w => ({ w: String(w.w), h: String(w.h), s: String(w.s) }));
        spaces.push(s); persist(); go('#/s/' + s.id + '/result'); break;
      }
      case 'prev': if (i > 0) go('#/s/' + cur.id + '/' + steps[i - 1].id); else go('#/'); break;
      case 'next': if (i < steps.length - 1) go('#/s/' + cur.id + '/' + steps[i + 1].id); break;
      case 'result': go('#/s/' + cur.id + '/result'); break;
      case 'edit': go('#/s/' + cur.id + '/' + steps[0].id); break;
      case 'alone': cur.hh = { c: 0, a: 1, t: 0, k: 0 }; cur.people = 1; if (cur.type === 'room') cur.roomPeople = '1'; touch(); rerenderStep(); break;
      case 'addwin': cur.windows.push({}); touch(); rerenderStep(); { const ins = $$('[data-bind$=".w"]'); ins.length && ins[ins.length - 1].focus(); } break;
      case 'delwin': cur.windows.splice(Number(t.dataset.i), 1); if (cur.winEst) cur.winEst.splice(Number(t.dataset.i), 1); touch(); rerenderStep(); break;
      case 'fixcm': {   // "Did you mean 4.50 m?": put the metres in the field
        const p = t.dataset.path, v = String(Number(t.dataset.v)); setPath(cur, p, v);
        const inp = $(`[data-bind="${p}"]`); if (inp) inp.value = v;
        if (p === 'room.depth' || p === 'room.width') autoArea();
        touch(); checkRange(p, v); live(); toast(`Changed to ${nfx(Number(v), 2)} m`); break;
      }
      case 'cap-midday': openCapture('midday'); break;
      case 'cap-night': openCapture('night'); break;
      case 'claude': if (FLAGS.ai) openClaude(); break;
      case 'delphoto': CP.Media.del(t.dataset.id).then(() => { cur.meta.capture = cur.meta.capture || {}; cur.meta.capture.photos = Math.max(0, (cur.meta.capture.photos || 1) - 1); touch(); fillCapture(); }); break;
      case 'sugg-yes': useSugg(t.dataset.c); touch(); renderSugg(); toast('Used. Change it any time in its step.'); break;
      case 'sugg-no': if (cur.meta.suggest && cur.meta.suggest[t.dataset.c]) { cur.meta.skipped = cur.meta.skipped || {}; cur.meta.skipped[t.dataset.c] = String(cur.meta.suggest[t.dataset.c].v); delete cur.meta.suggest[t.dataset.c]; } touch(); renderSugg(); break;
      case 'sugg-all': { const sg = cur.meta.suggest || {}, cs = Object.keys(sg).filter(c => qDef(c) && String(cur.answers[c]) !== String(sg[c].v)); cs.forEach(useSugg); touch(); renderSugg(); toast(`${cs.length} answers filled in. Check them in each step.`); break; }
      case 'compass': openCompass(); break;
      case 'sky': openSky(); break;
      case 'sweep': openSweep(); break;
      case 'camcal': openCamCal(); break;
      case 'a4': openA4(Number(t.dataset.i)); break;
      case 'review': settings.review = !settings.review; saveSettings(); renderAbout(); break;
      case 'approve': { const id = t.dataset.id; if (!E.FIXES[id]) break; settings.approvals = settings.approvals || {};
        if (settings.approvals[id]) delete settings.approvals[id]; else settings.approvals[id] = new Date().toISOString().slice(0, 7);
        saveSettings(); const y = window.scrollY; renderResult(); window.scrollTo(0, y); break; }
      case 'copy-approvals': { const a = settings.approvals || {};
        const txt = Object.keys(a).sort().map(id => `'${id}': approved: true, approvedBy: 'Cem Izgi', approvedOn: '${a[id]}'  // ${E.FIXES[id] ? E.FIXES[id].title : '?'}`).join('\n');
        copyText(txt).then(ok => toast(ok ? 'Copied. Send it to the dev team.' : 'Couldn’t copy.')); break; }
      case 'map': openMap(); break;
      case 'sound-day': openSound('day'); break;
      case 'sound-night': openSound('night'); break;
      case 'sound-cafe': openSound('cafe'); break;
      case 'calibrate': openSound('calibrate'); break;
      case 'weather': if (FLAGS.weatherLookup) checkWeather(t.dataset.w, t); break;
      case 'nearby': lookupNearby(t); break;
      case 'close-sheet': closeSheet(); break;
      case 'export-one': { const sc = score(cur), shown = E.visibleFixes(sc.fixes).shown;
        // a café's file leaves out its name, neighbourhood, notes and place names (nothing about a named café is shared: legal, café beta)
        const sp = forShare(cur);
        download(`jeame-index-${cur.code}-${stamp()}.json`, JSON.stringify({ app: 'JEAME Index', method: E.METHOD_VERSION, notice: NOTICE, notice_it: NOTICE_IT, exported: new Date().toISOString(),
          score: { complete: sc.complete, total: sc.complete ? sc.total : null, band: sc.band, pillars: sc.res, sentence: sc.sentence, flags: sc.flags.map(f => f.text),
            fixes: shown.map(f => `${f.title} (${f.cost}, about +${f.pts} in ${E.PILLAR_NAMES[prof(cur)][f.pillar]}) · ${aiLabel(f.approvedOn)}`), fixesUnderReview: sc.fixes.length - shown.length },
          space: sp }, null, 2), 'application/json'); if (cur.type === 'cafe') toast('Your file has no café name. Share it only as an indicative beta score.', 4200); break; }
      case 'export-json': if (!spaces.length) { toast('Nothing to save yet.'); break; } download(`jeame-index-all-${stamp()}.json`, JSON.stringify({ app: 'JEAME Index', method: E.METHOD_VERSION, notice: NOTICE, notice_it: NOTICE_IT, exported: new Date().toISOString(), spaces: spaces.map(forShare) }, null, 2), 'application/json'); if (spaces.some(s => s.type === 'cafe')) toast('Café names are left out of files.', 3600); break;
      case 'export-csv': if (!spaces.length) { toast('Nothing to save yet.'); break; } download(`jeame-index-all-${stamp()}.csv`, csvAll(), 'text/csv;charset=utf-8'); break;
      case 'debug': if (!reviewOn()) break; copyText(debugReport(cur)).then(ok => toast(ok ? 'Test report copied.' : 'Couldn’t copy. Use Save file.')); break;
      case 'delete': confirmSheet('Delete this space?', `“${esc(cur.name || cur.code)}” and its answers. This can’t be undone.`, 'Delete', () => {
        const gone = cur.id; spaces = spaces.filter(s => s.id !== gone); persist(); CP.Media.delWhere(gone).catch(() => {}); toast('Deleted.'); go('#/');
      }); break;
      case 'wipe': confirmSheet('Delete everything?', `${spaces.length ? (spaces.length === 1 ? 'Your space, its pictures' : `All ${spaces.length} spaces, their pictures`) : 'All pictures'}, every setting (the microphone and camera calibration too) and the app’s offline copy, from this phone. Save a file first to keep your spaces. This can’t be undone.`, 'Delete everything', () => { wipeAll(); }); break;
    }
  });
  // Enter on a number field moves to the next field instead of doing nothing
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches('input[data-bind], #nName, #nArea')) return;
    e.preventDefault();
    if (e.target.id === 'nArea') { const b = $('[data-act="create"]'); if (b) b.click(); return; }   // "Done" on the last field starts
    const ins = $$('input[data-bind], #nName, #nArea').filter(x => x.offsetParent);
    const n = ins[ins.indexOf(e.target) + 1]; if (n) n.focus(); else e.target.blur();
  });

  // Expose for testing in the browser console
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.JEAMEApp = { get spaces() { return spaces; }, score: id => score(getSpace(id)), debugReport: id => debugReport(getSpace(id)), version: APP_VERSION, FLAGS, wipeAll, purgeNow: () => purgePictures() };
  // the camera never runs in the background: leaving the page closes any open sheet (which stops every track)
  window.addEventListener('pagehide', () => closeSheet(true));
  route();
  purgePictures();
  // Offline: a small service worker keeps the last copy of the app (dev team addition, see sw.js)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
