/* JEAME Index — phone web app (prototype for testing).
   Screens, autosave, and the guided walk-through. Scoring lives in engine.js (method v0.2, identical to the
   pilot form); phone sensors and open data live in sensors.js. Everything is saved on this phone only. */
(function () {
  'use strict';
  const E = window.JEAMEEngine, SN = window.JEAMESensors, CP = window.JEAMECapture;
  const APP_VERSION = '0.2.0';
  const STORE = 'jeameIndexApp_v1', SETTINGS = 'jeameIndexApp_settings_v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = E.toNum;
  const nf = (v, d = 1) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(v);
  const nfx = (v, d = 1) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
  const dateFmt = t => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(t));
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
  // one icon per pillar, and one per step
  const PIC = { light: IC.sun, quiet: IC.sound, privacy: IC.door, flex: IC.move, conn: IC.tree };
  const SIC = { capture: IC.video, who: IC.users, room: IC.ruler, windows: IC.window, outside: IC.eye, light: IC.sun, quiet: IC.sound, privacy: IC.door, space: IC.move, conn: IC.tree };
  const COST = { 'Free': 'Free', 'Under €50': '< €50', 'Under €500': '< €500', 'A project': 'Project' };
  const LOGO = `<svg viewBox="0 0 51.52 43.71" aria-hidden="true"><path fill="#283583" fill-rule="evenodd" d="M21.83,34.58c-7.01,0-12.7-5.69-12.7-12.7s5.69-12.7,12.7-12.7,12.7,5.69,12.7,12.7-5.69,12.7-12.7,12.7M0,43.71h43.67V0H0v43.71Z"/><rect fill="#283583" x="45.78" width="5.74" height="43.71"/></svg>`;

  // ---------- Storage ----------
  function loadSpaces() { try { const a = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function loadSettings() { try { return Object.assign({ micOffset: SN.DEFAULT_OFFSET, micCalibrated: false }, JSON.parse(localStorage.getItem(SETTINGS) || '{}')); } catch (e) { return { micOffset: SN.DEFAULT_OFFSET, micCalibrated: false }; } }
  let spaces = loadSpaces(), settings = loadSettings(), cur = null, storageOk = true;
  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify(spaces)); storageOk = true; }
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
      { id: 'capture', title: 'Capture', k: 'ink' },
      { id: 'who', title: 'Who lives here', k: 'ink' },
      { id: 'room', title: 'Main room', k: 'light' },
      { id: 'windows', title: 'Windows', k: 'light' },
      { id: 'outside', title: 'Outside', k: 'light' },
      { id: 'light', title: 'Light', k: 'light' },
      { id: 'quiet', title: 'Quiet', k: 'quiet' },
      { id: 'privacy', title: 'Privacy', k: 'privacy' },
      { id: 'space', title: 'Space', k: 'flex' },
      { id: 'conn', title: 'Connection', k: 'conn' },
    ],
    cafe: [
      { id: 'capture', title: 'Capture', k: 'ink' },
      { id: 'room', title: 'Seating room', k: 'light' },
      { id: 'windows', title: 'Windows', k: 'light' },
      { id: 'outside', title: 'Outside', k: 'light' },
      { id: 'light', title: 'Light', k: 'light' },
      { id: 'quiet', title: 'Sound', k: 'quiet' },
      { id: 'privacy', title: 'Refuge', k: 'privacy' },
      { id: 'space', title: 'Flexibility', k: 'flex' },
      { id: 'conn', title: 'Connection', k: 'conn' },
    ],
  };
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
    if (parts[0] === 'new') { cur = null; renderNew(); key = 'new'; }
    else if (parts[0] === 'about') { cur = null; renderAbout(); key = 'about'; }
    else if (parts[0] === 's' && getSpace(parts[1])) {
      cur = getSpace(parts[1]);
      const st = parts[2] || stepsOf(cur)[0].id;
      if (st === 'result') renderResult(); else renderStep(stepsOf(cur).find(x => x.id === st) ? st : stepsOf(cur)[0].id);
      key = 's/' + parts[1] + '/' + st;
    } else { cur = null; renderHome(); }
    if (key !== lastRouteKey) { window.scrollTo(0, 0); const m = $('#main'); m.focus({ preventScroll: true }); }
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
  function totalText(sc) {
    const any = PK.some(k => sc.res[k] != null);
    return sc.complete ? String(sc.total) : any ? sc.total + '+' : '–';
  }
  function bloomBlock(sc, size, opts = {}) {
    const t = totalText(sc);
    const fs = Math.round(size * (t.length > 2 ? 0.24 : 0.3));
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
  function renderHome() {
    setTop(`${brandHtml}<div class="grow"></div><button class="iconbtn" type="button" data-act="about" aria-label="Settings">${IC.gear}</button>`);
    const list = [...spaces].sort((a, b) => b.updated - a.updated);
    const key = PK.map(k => `<span style="--k:var(--c-${k})">${PIC[k]}<b>${E.PILLAR_NAMES.home[k]}</b></span>`).join('');
    $('#main').innerHTML = `
      <section class="intro">
        <h1 class="h1">How well does your space look after you?</h1>
        <ol class="howrow" aria-label="How it works"><li>${IC.video}<span>Film</span></li><li>${IC.hand}<span>Check</span></li><li>${IC.chart}<span>Score</span></li></ol>
        <div class="pillar-key" aria-label="The five pillars">${key}</div>
        <button class="btn primary block" type="button" data-act="new">${IC.plus}Score a space</button>
      </section>
      <h2 class="h2">Your spaces</h2>
      ${list.length ? list.map(spaceCard).join('') : `<div class="empty"><p style="margin:0 0 12px">Nothing scored yet.</p><button class="btn quiet sm" type="button" data-act="example">${IC.eye}See an example</button></div>`}
      <p class="foot">${IC.lock}<span>Stays on this phone · prototype · method ${E.METHOD_VERSION}</span></p>`;
    setBottom('');
  }
  function spaceCard(s) {
    const sc = score(s);
    const sub = [TYPE_TXT[s.type], s.area, sc.complete ? sc.band : 'In progress'].filter(Boolean).join(' · ');
    return `<button class="spacecard" type="button" data-open="${s.id}">${bloomBlock(sc, 52)}<span class="meta"><b>${esc(s.name || s.code)}</b><span>${esc(sub)}</span></span><span class="chev">${IC.chev}</span></button>`;
  }

  // ---------- NEW ----------
  let draftType = 'home';
  function renderNew() {
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">New space</div>`);
    const tc = (t, icon, title, sub) => `<button class="typecard" type="button" data-type="${t}" aria-pressed="${draftType === t}">${icon}<b>${title}</b><span>${sub}</span></button>`;
    $('#main').innerHTML = `
      <h1 class="h1">What are you scoring?</h1>
      <div class="types" role="group" aria-label="Type of space">
        ${tc('home', IC.home, 'Home', 'Flat or house')}
        ${tc('room', IC.room, 'Room', 'In a shared flat')}
        ${tc('cafe', IC.cafe, 'Café', 'Café or bar')}
      </div>
      <div class="field" style="margin-top:16px"><label for="nName">Name</label><div class="inwrap"><input id="nName" name="spacename" type="text" autocomplete="off" placeholder="My flat" maxlength="60" enterkeyhint="next"></div></div>
      <div class="field"><label for="nArea">Neighbourhood</label><div class="inwrap"><input id="nArea" name="neighbourhood" type="text" autocomplete="off" placeholder="Navigli" maxlength="60" enterkeyhint="done"></div><div class="hint ih">${IC.lock}No street address</div><div class="hint bad ih" id="nAreaWarn" hidden>${IC.warn}Looks like an address. Neighbourhood only.</div></div>`;
    setBottom(`<button class="btn back" type="button" data-act="home">Cancel</button><button class="btn primary" type="button" data-act="create">Start</button>`);
  }

  // ---------- Field builders ----------
  function numField(path, label, o = {}) {
    const id = 'f-' + path.replace(/\./g, '-'), v = getPath(cur, path);
    return `<div class="field"><label for="${id}">${label}</label><div class="inwrap"><input id="${id}" name="${id}" data-bind="${path}" type="text" inputmode="${o.mode || 'decimal'}" autocomplete="off" spellcheck="false" enterkeyhint="next" placeholder="${esc(o.ph || '')}" value="${esc(v ?? '')}">${o.unit ? `<span class="unit">${o.unit}</span>` : ''}</div>${o.hint ? `<div class="hint">${o.hint}</div>` : ''}<div class="hint bad" data-warn="${path}" hidden></div></div>`;
  }
  function chipsFor(path, opts, o = {}) {
    const v = getPath(cur, path);
    return `<div class="chips${o.stack ? ' stack' : ''}${o.cls ? ' ' + o.cls : ''}" role="group"${o.labelledby ? ` aria-labelledby="${o.labelledby}"` : ''}>${opts.map(([label, val, small, icon]) =>
      `<button type="button" class="chip" data-set="${path}" data-val="${esc(val)}"${o.keep ? ' data-keep="1"' : ''} aria-pressed="${v != null && String(v) === String(val)}">${icon || ''}${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</button>`).join('')}</div>`;
  }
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
    CS3: ['Easily', 'Some effort', 'Raised voices'], CR3v: ['No', 'A little', 'Easily'], CF2: ['Easily', 'Staff help', 'No'],
  };
  const HELP = {
    L3: [IC.clock, 'Midday, lights off'], L6: [IC.moon, 'At night, lights off'], Q5: [IC.clock, 'Try a 1-minute call'],
    P4: [IC.users, 'Someone listens next door'], P5: [IC.users, 'Partner doesn’t count'], F2: [IC.info, 'Work, eat, sleep, sport, hobbies'], C3: [IC.eye, 'From your usual seat'],
    CL3: [IC.sun, 'Typical table, daylight'], CL7: [IC.moon, 'After dark'], CS2: [IC.info, 'Grinder, steam, crockery, music'], CS3: [IC.users, 'Normal voice'],
    CF1: [IC.chair, 'Counter, 2-seat, group, lounge, outdoor'], CF3: [IC.info, 'Chair, socket, Wi-Fi'], CF4: [IC.info, 'Enter, sit, toilet'], CF5: [IC.clock, 'Morning, lunch, evening'],
  };
  const qLabel = (code, text) => SHORT[code] || text;
  // where an answer came from, shown as a small tag next to the question
  const SRC = { map: [IC.map, 'Map'], video: [IC.video, 'Video'], photo: [IC.camera, 'Photo'], claude: [IC.spark, 'Claude'], scan: [IC.cube, 'Scan'] };
  const srcTag = src => SRC[src] ? `<span class="tag ${src}">${SRC[src][0]}${SRC[src][1]}</span>` : '';
  function question(code, o = {}) {
    const P = prof(cur), all = [].concat(...PK.map(k => E.Q[P][k]));
    const def = all.find(q => q[0] === code); if (!def) return '';
    const [, text, opts] = def, v = cur.answers[code], h = HELP[code];
    const fl = cur.meta.filled && cur.meta.filled[code];
    const mapTag = fl && String(fl.v) === String(v) ? srcTag(fl.src)
      : cur.meta.mapFilled && cur.meta.mapFilled[code] != null && String(cur.meta.mapFilled[code]) === String(v) ? srcTag('map') : '';
    return `<div class="q${o.check ? ' check' : ''}"><div class="qt"><span id="qt-${code}">${esc(qLabel(code, text))}</span>${mapTag}</div>${h ? `<div class="qhelp">${h[0]}${h[1]}</div>` : ''}<div class="chips" role="group" aria-labelledby="qt-${code}">${opts.map(([label, pts], j) =>
      `<button type="button" class="chip" data-set="answers.${code}" data-val="${pts}" aria-pressed="${v !== undefined && String(v) === String(pts)}">${esc((OPTS[code] || [])[j] || label)}</button>`).join('')}</div></div>`;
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
  function renderStep(stepId) {
    const steps = stepsOf(cur), i = steps.findIndex(x => x.id === stepId), st = steps[i];
    curStep = stepId;
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">${esc(cur.name || cur.code)}</div><button class="scorepill" type="button" data-act="result" aria-label="See the score so far" data-live="pill"></button>`);
    const prog = steps.map((x, j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('');
    const body = (BUILD[prof(cur) + ':' + stepId] || BUILD[stepId])();
    $('#main').innerHTML = `<div style="--k:${kVar(st.k)}"><div class="progress" aria-hidden="true">${prog}</div>
      <div class="stephead"><span class="sic">${SIC[stepId]}</span><span><span class="stepline">Step ${i + 1} of ${steps.length}</span><h1 class="h1">${st.title}</h1></span></div>${body}</div>`;
    const next = steps[i + 1];
    setBottom(`<button class="btn back" type="button" data-act="prev" aria-label="${i ? 'Previous step: ' + steps[i - 1].title : 'Back to your spaces'}">${IC.back}</button>` +
      (next ? `<button class="btn primary" type="button" data-act="next" aria-label="Next: ${next.title}"><span class="nx"><small>Next</small>${next.title}</span>${IC.next}</button>` : `<button class="btn blue" type="button" data-act="result">${IC.chart}See the score</button>`));
    $$('input[data-bind]').forEach(inp => { if (inp.value.trim()) checkRange(inp.dataset.bind, inp.value.trim()); });   // coming back shows what still needs fixing
    live();
    if (stepId === 'capture') fillCapture();
  }
  function rerenderStep() { const y = window.scrollY; renderStep(curStep); window.scrollTo(0, y); }

  // a short line with an icon, used instead of paragraphs
  const tip = (icon, text) => `<p class="tip">${icon}<span>${text}</span></p>`;
  const tips = list => `<ul class="tips">${list.map(([icon, text]) => `<li>${icon}<span>${text}</span></li>`).join('')}</ul>`;
  // weather and windows while measuring sound ("Dry, closed" means dry weather with the windows closed)
  const wxField = id => `<div class="field"><span class="lbl" id="lb-${id}">Weather and windows</span>${chipsFor('answers.' + id, [['Dry, closed', 'dry-closed', '', IC.window], ['Dry, open', 'dry-open', '', IC.winopen], ['Rain', 'rain', '', IC.rain], ['Wind', 'wind', '', IC.wind]], { labelledby: 'lb-' + id })}
    <button class="linkbtn ih" type="button" data-act="weather" data-w="${id}">${IC.cloud}<span>Check the weather</span></button></div>`;
  const checkHead = () => `<h2 class="h2 ih">Check questions <span class="tag">Test</span></h2>${tip(IC.info, 'Only count if a measurement is missing')}`;
  // the room seen from above: the window wall on top, width along it, depth away from it
  const PLAN = `<svg class="plan" viewBox="0 0 132 100" aria-hidden="true" font-family="Arial, sans-serif" font-size="10" font-weight="700" text-anchor="middle">
    <rect x="8" y="22" width="98" height="70" rx="1.5" fill="var(--card)" stroke="currentColor" stroke-width="1.8"/>
    <path d="M36 22h42" stroke="var(--c-light)" stroke-width="5"/>
    <path d="M8 10h29M77 10h29M8 6v8M106 6v8M120 22v19M120 73v19M116 22h8M116 92h8" stroke="currentColor" stroke-width="1.4" fill="none"/>
    <text x="57" y="13.5" fill="currentColor">Width</text>
    <text x="120" y="60.5" fill="currentColor" transform="rotate(90 120 57)">Depth</text>
    <text x="57" y="36" fill="var(--t-light)" font-weight="400" font-size="9">window</text>
  </svg>`;

  // a window seen from inside: width, height and its height off the floor
  const WINPLAN = `<svg class="plan" viewBox="0 0 132 100" aria-hidden="true" font-family="Arial, sans-serif" font-size="9" font-weight="700" text-anchor="middle">
    <path d="M4 94h124" stroke="var(--muted)" stroke-width="1.4"/>
    <rect x="40" y="14" width="52" height="36" rx="1" fill="var(--card)" stroke="var(--c-light)" stroke-width="2.4"/>
    <path d="M66 14v36" stroke="var(--c-light)" stroke-width="1.6"/>
    <path d="M40 6h52M40 2v8M92 2v8M108 14v36M104 14h8M104 50h8M24 50v44M20 50h8" stroke="currentColor" stroke-width="1.2" fill="none"/>
    <g fill="currentColor" paint-order="stroke" stroke="var(--paper)" stroke-width="4" stroke-linejoin="round">
      <text x="66" y="9">Width</text>
      <text x="108" y="35" transform="rotate(90 108 32)">Height</text>
      <text x="24" y="75" transform="rotate(-90 24 72)">Off floor</text>
    </g>
  </svg>`;

  const BUILD = {
    // ---- Who lives here (homes and single rooms) ----
    who() {
      const isRoom = cur.type === 'room';
      return `${tip(IC.info, isRoom ? 'Everyone in the flat, you included' : 'Everyone who lives here, you included')}
        <button class="btn quiet block" type="button" data-act="alone" style="margin-bottom:12px">${IC.check}${isRoom ? 'Score it as if I lived alone' : 'I live alone'}</button>
        <div class="panel">
          ${stepper('hh.c', 'Couples', '2 people each')}
          ${stepper('hh.a', 'Other adults', '18 or over')}
          ${stepper('hh.g', 'Girls', '12–17')}
          ${stepper('hh.b', 'Boys', '12–17')}
          ${stepper('hh.k', 'Children', 'Under 12')}
        </div>
        <div class="calc" data-live="hh"></div>
        ${isRoom ? `<h2 class="h2" id="lb-rp">Sleeping in your room</h2>${chipsFor('roomPeople', [['Just me', '1'], ['Two', '2']], { labelledby: 'lb-rp' })}
          ${tip(IC.info, 'Legal minimum: 9 m² for one, 14 m² for two')}` : ''}`;
    },
    // ---- The main room ----
    room() {
      const P = prof(cur), isRoom = cur.type === 'room';
      const rt = P === 'home' && !isRoom ? `<div class="field"><span class="lbl" id="lb-rt">The room you use most</span>${chipsFor('room.type', [['Living room', 'living'], ['Bedroom', 'bedroom'], ['Kitchen-diner', 'kitchen'], ['Studio flat', 'oneroom']], { labelledby: 'lb-rt', keep: true })}</div>` : '';
      return `${rt}
        <div class="planrow">${PLAN}${tips([[IC.ruler, 'Wall to wall, at floor level'], [IC.window, 'Depth starts at the window wall'], [IC.help, 'L-shaped? Add two rectangles']])}</div>
        <div class="grid2">${numField('room.depth', 'Depth', { unit: 'm', ph: '0.00' })}${numField('room.width', 'Width', { unit: 'm', ph: '0.00' })}</div>
        ${numField('room.area', 'Floor area', { unit: 'm²', ph: 'depth × width', hint: 'Fills in by itself. Change it if the room isn’t a rectangle.' })}
        ${numField('room.ceil', 'Ceiling height', { unit: 'm', ph: '2.70', hint: 'Empty = 2.70 m' })}
        <div class="field"><span class="lbl" id="lb-refl">Walls and ceiling</span>${chipsFor('room.refl', [['Light', '0.5'], ['Dark', '0.3']], { labelledby: 'lb-refl', keep: true })}</div>
        <div class="calc" data-live="roomcalc"></div>`;
    },
    // ---- Windows ----
    windows() {
      const ws = cur.windows && cur.windows.length ? cur.windows : (cur.windows = [{}]);
      return `<div class="planrow">${WINPLAN}${tips([[IC.plus, 'Every window and glass door'], [IC.ruler, 'Inside the frame'], [IC.info, 'Off floor empty = 0.90 m'], [IC.door, 'Balcony door = 0']])}</div>
        ${ws.map((w, i) => `<div class="wincard"><div class="hd"><span class="ih">${IC.window}${ws.length > 1 ? 'Window ' + (i + 1) : 'Window'}</span>${ws.length > 1 ? `<button class="iconbtn sm" type="button" data-act="delwin" data-i="${i}" aria-label="Remove window ${i + 1}">${IC.trash}</button>` : ''}</div>
          <div class="grid3">
            <div><label for="f-windows-${i}-w">Width</label><div class="inwrap"><input id="f-windows-${i}-w" name="win${i}w" data-bind="windows.${i}.w" type="text" inputmode="decimal" autocomplete="off" placeholder="m" value="${esc(w.w ?? '')}"></div></div>
            <div><label for="f-windows-${i}-h">Height</label><div class="inwrap"><input id="f-windows-${i}-h" name="win${i}h" data-bind="windows.${i}.h" type="text" inputmode="decimal" autocomplete="off" placeholder="m" value="${esc(w.h ?? '')}"></div></div>
            <div><label for="f-windows-${i}-s">Off floor</label><div class="inwrap"><input id="f-windows-${i}-s" name="win${i}s" data-bind="windows.${i}.s" type="text" inputmode="decimal" autocomplete="off" placeholder="0.90" value="${esc(w.s ?? '')}"></div></div>
          </div><div class="hint bad" data-warn="windows.${i}" hidden></div></div>`).join('')}
        ${ws.length < 6 ? `<button class="btn quiet block" type="button" data-act="addwin" style="margin-bottom:12px">${IC.plus}Add a window</button>` : ''}
        <div class="calc" data-live="wincalc"></div>`;
    },
    // ---- Outside ----
    outside() {
      const dirRes = cur.dir ? `${cur.dir}${cur.dirMeasured && cur.dirDeg != null ? ` ${cur.dirDeg}°` : ''}` : '';
      return `<h2 class="h2 first">Direction</h2>
        ${toolBtn('compass', IC.compass, cur.dir ? DIRS[cur.dir] : 'Use the compass', cur.dirMeasured ? 'Measured' : cur.dir ? 'Picked by hand' : 'At the window, phone flat', dirRes, 'light')}
        <details class="how"${cur.dir && !cur.dirMeasured ? ' open' : ''}><summary>${IC.hand}Pick it by hand</summary>
          <div class="dirgrid" role="group" aria-label="Direction the main window faces">${['NW', 'N', 'NE', 'W', '', 'E', 'SW', 'S', 'SE'].map(d => d ? `<button type="button" class="chip" data-set="dir" data-val="${d}" aria-pressed="${cur.dir === d}" aria-label="${DIRS[d]}">${d}</button>` : `<span class="c">${IC.window}</span>`).join('')}</div></details>
        <h2 class="h2">Sky</h2>
        ${toolBtn('sky', IC.sky, cur.skyEl != null ? OBST_TXT[E.bandFromElevation(cur.skyEl)] : 'Use the camera', cur.skyEl != null ? 'Measured' : 'Tilt up to the rooftops opposite', cur.skyEl != null ? `${cur.skyEl}°` : '', 'light')}
        <details class="how"${cur.obst && cur.skyEl == null ? ' open' : ''}><summary>${IC.hand}Count fists</summary>
          ${tips([[IC.hand, 'Arm out, closed fist: 1 fist ≈ 10°'], [IC.sky, 'Count from eye level to the rooftops'], [IC.tree, 'Trees count too']])}
          <div class="chips stack sub" role="group" aria-label="What blocks the sky">${[['open', 'Under 1 fist'], ['low', '1–2 fists'], ['half', 'About 3 fists'], ['most', '4 fists or more']].map(([v, sm]) =>
            `<button type="button" class="chip" data-set="obst" data-val="${v}" aria-pressed="${cur.skyEl == null && cur.obst === v}">${OBST_TXT[v]}<small>${sm}</small></button>`).join('')}</div></details>
        <div class="calc" data-live="lightcalc"></div>`;
    },
    // ---- Light questions ----
    light() {
      const P = prof(cur);
      return `${tip(IC.eye, P === 'cafe' ? 'From a typical table, by day' : 'From where you sit most')}
        ${E.Q[P].light.map(q => question(q[0])).join('')}`;
    },
    // ---- Quiet (homes) ----
    'home:quiet'() {
      const a = cur.answers, full = a.NMODE === 'full';
      return `<div class="panel"><h3 class="ih">${IC.sun}By day</h3><p class="sub">07:00–23:00, in the main room</p>
          ${wxField('WXD')}
          ${toolBtn('sound-day', IC.mic, 'Measure 30 seconds', 'Phone on a table, everyone silent', a.Q1 ? nf(num(a.Q1)) + ' dB' : '', 'quiet')}
          ${numField('answers.Q1', 'Or type a reading', { unit: 'dB(A)', ph: 'average', hint: '30-second average. Under 30? Type 30.' })}
        </div>
        <div class="panel"><h3 class="ih">${IC.moon}At night</h3><p class="sub">After 23:00, where you sleep</p>
          ${wxField('WXN')}
          ${toolBtn('sound-night', IC.moon, 'Measure the night', 'On charge, all night or 10 minutes', a.QN1 ? nf(num(a.QN1)) + ' dB' : '', 'quiet')}
          <div class="field"><span class="lbl" id="lb-nm">How long</span>${chipsFor('answers.NMODE', [['All night', 'full', '', IC.moon], ['10 minutes', 'short', '', IC.clock]], { labelledby: 'lb-nm' })}</div>
          ${numField('answers.QN1', 'Or type a reading', { unit: 'dB(A)', ph: 'average' })}
          ${full ? numField('answers.QN2', 'Times above 45 dB(A)', { unit: 'times', ph: 'count', mode: 'numeric', hint: 'All night only. Peaks under 3 s apart count once.' }) : ''}
        </div>
        ${['Q3', 'Q4', 'Q5'].map(c => question(c)).join('')}`;
    },
    // ---- Sound (cafés) ----
    'cafe:quiet'() {
      const a = cur.answers;
      return `<div class="field"><span class="lbl" id="lb-atmo">The atmosphere it’s going for</span>${chipsFor('answers.CS0', [['Calm', 'calm', 'up to 59 dB'], ['Balanced', 'balanced', '59–65 dB'], ['Lively', 'lively', '65–71 dB']], { labelledby: 'lb-atmo', keep: true, cls: 'sub' })}
          <div class="hint ih">${IC.users}Ask the owner if you can</div></div>
        <div class="panel">
          ${wxField('WXD')}
          ${toolBtn('sound-cafe', IC.mic, 'Measure 30 seconds', 'Typical table, busiest time', a.CS1 ? nf(num(a.CS1)) + ' dB' : '', 'quiet')}
          ${numField('answers.CS1', 'Or type a reading', { unit: 'dB(A)', ph: 'average' })}
        </div>
        ${['CS2', 'CS3', 'CS4', 'CS5', 'CS6'].map(c => question(c)).join('')}`;
    },
    // ---- Privacy (homes) ----
    'home:privacy'() {
      const a = cur.answers, H = E.household(cur), alone = H.people === 1;
      return `${!H.known ? `<div class="flag check">${IC.users}<span>Who lives here is empty, so 1 person is counted. <button class="linkbtn" type="button" data-goto="who">Fill in step 1</button></span></div>`
          : alone ? `<div class="flag note">${IC.check}<span>You live alone: rooms and doors get full marks.</span></div>` : ''}
        <div class="panel"><h3 class="ih">${IC.door}Rooms and doors</h3>
          <details class="how" style="margin:6px 0 10px"><summary>${IC.help}What counts as a room?</summary>
            ${tips([[IC.check, 'Bedrooms, living and dining rooms, the kitchen'], [IC.ruler, 'At least 4 m² and over 2 m high'], [IC.x, 'Not: bathroom, toilet, hall, storage, work-only room, a kitchen used only for cooking']])}</details>
          ${stepper('answers.ROOMS', 'Rooms', '', { min: 1 })}
          ${stepper('answers.BEDD', 'Bedrooms with a door')}
          ${stepper('answers.BEDC', 'Bedrooms with only a curtain', 'or a sliding panel')}
          <div class="field" style="margin-top:12px"><span class="lbl" id="lb-walk">Do you cross a bedroom to reach another room, the bathroom or the front door?</span>${yn('answers.WALK', 'lb-walk')}</div>
        </div>
        <div class="panel"><h3 class="ih">${IC.sky}Building opposite</h3>
          ${toolBtn('map', IC.map, 'Measure on the map', 'Tap your window, then the wall opposite', a.ODIST ? nf(num(a.ODIST), 0) + ' m' : '', 'privacy')}
          ${numField('answers.ODIST', 'Or type the distance', { unit: 'm', ph: '30 = nothing near', hint: 'Straight out of the main window, up to 45° to each side' })}
          ${stepper('answers.OFLOOR', 'Floor of the main room', 'Ground floor = 0', { min: 0, max: 60 })}
          ${a.OFLOOR === '0' ? `<div class="field" style="margin-top:12px"><span class="lbl" id="lb-ost">Does a window face a street or public path?</span>${yn('answers.OSTREET', 'lb-ost')}</div>` : ''}
          <div class="field" style="margin-top:12px"><span class="lbl" id="lb-ofr">Frosted glass, film or a closed sheer curtain on the overlooked windows?</span>${yn('answers.OFROST', 'lb-ofr')}</div>
        </div>
        ${question('P4')}
        <div class="calc" data-live="privcalc"></div>
        ${checkHead()}
        ${['P1', 'P2', 'P3', 'P5'].map(c => question(c, { check: true })).join('')}`;
    },
    // ---- Refuge (cafés) ----
    'cafe:privacy'() {
      return `${tip(IC.chair, 'Tables and chairs where they normally stand')}
        <div class="grid2">${numField('seats', 'Seats', { mode: 'numeric', ph: 'count' })}${numField('seatArea', 'Seating floor', { unit: 'm²', ph: 'area' })}</div>
        ${tip(IC.info, 'Seating floor: tables, chairs and aisles. Not the counter, kitchen or toilets.')}
        ${numField('answers.CR2N', 'Seats with the back covered', { mode: 'numeric', ph: 'count', hint: 'A wall, banquette back or tall furniture within 0.6 m behind' })}
        ${numField('answers.CR3G', 'Gap between tables', { unit: 'm', ph: 'typical', hint: 'Edge to edge' })}
        ${numField('answers.CR4W', 'Narrowest aisle', { unit: 'm', ph: 'clear width', hint: 'Entrance → counter → toilets' })}
        ${numField('answers.CR5N', 'Seats 2 m or more from the door and queue', { mode: 'numeric', ph: 'count' })}
        <div class="calc" data-live="crcalc"></div>
        ${checkHead()}
        ${['CR2v', 'CR3v', 'CR4v', 'CR5v'].map(c => question(c, { check: true })).join('')}`;
    },
    // ---- Space (homes) ----
    'home:space'() {
      const isRoom = cur.type === 'room', one = cur.layout === 'one';
      return `${tip(IC.ruler, isRoom ? 'Compared with the legal minimum for a bedroom' : 'Compared with the Italian legal minimum')}
        ${isRoom ? '' : `<div class="field"><span class="lbl" id="lb-lay">Layout</span>${chipsFor('layout', [['Several rooms', 'multi'], ['Studio flat', 'one']], { labelledby: 'lb-lay', keep: true })}</div>
        ${one ? numField('totArea', 'Total floor area', { unit: 'm²', ph: (cur.room && cur.room.area) ? String(cur.room.area) : '', hint: 'Bathroom included. Empty = the main room’s area.' })
              : numField('habArea', 'Bedrooms + living room + kitchen', { unit: 'm²', ph: 'add them up', hint: 'Not the bathroom, hall or storage' })}`}
        <div class="calc" data-live="spacecalc"></div>
        ${['F2', 'F3', 'F4', 'F5'].map(c => question(c)).join('')}`;
    },
    'cafe:space'() { return `${E.Q.cafe.flex.map(q => question(q[0])).join('')}`; },
    // ---- Connection ----
    conn() {
      const P = prof(cur), nb = cur.meta.nearby;
      return `${toolBtn('nearby', IC.pin, nb ? 'Look again' : 'Find what’s nearby', nb ? 'From OpenStreetMap' : 'Uses your location once', '', 'conn')}
        <div data-live="nearby"></div>
        ${E.Q[P].conn.map(q => question(q[0])).join('')}`;
    },
  };

  // ---------- Live panels ----------
  // one line of a calculation: a tick when it passes, a cross when it fails
  const ln = (html, ok) => `<div class="l${ok === true ? ' ok' : ok === false ? ' bad' : ''}">${ok === true ? IC.check : ok === false ? IC.x : ''}<span>${html}</span></div>`;
  const LIVE = {
    pill(sc) { return `${bloom(sc.res, 32, { stroke: 5, gap: 2 })}<b>${esc(totalText(sc))}</b><span>score</span>`; },
    hh(sc) {
      const H = E.household(cur);
      if (!H.known) return ln('Add the people above');
      return ln(`<b>${H.people} ${H.people === 1 ? 'person' : 'people'}</b>`) +
        (H.people > 1 ? ln(`Needs <b>${H.minRooms} rooms</b>: ${H.bedsNeeded} bedroom${H.bedsNeeded === 1 ? '' : 's'} + 1 shared <span class="muted">(EU)</span>`) : '');
    },
    roomcalc(sc) {
      const r = sane(cur).room || {}, d = num(r.depth), w = num(r.width), a = num(r.area);   // only the values that count
      const out = [];
      if (a) out.push(ln(`Floor area <b>${nf(a, 2)} m²</b>${d && w && Math.abs(d * w - a) > 0.05 ? ` <span class="muted">(depth × width ${nf(d * w, 2)} m²)</span>` : ''}`));
      if (d && (w || (a && d))) { const ww = w || a / d; out.push(ln(`<b>${nf(d / ww, 2)}×</b> as deep as wide`)); }
      return out.join('') || ln('Enter the depth and width');
    },
    wincalc(sc) {
      const lc = sc.lc, home = prof(cur) === 'home';
      if (lc.ratio == null) return ln(lc.open ? 'Add the floor area (step before) to compare' : 'Enter at least one window');
      return ln(`Glass <b>${nf(lc.open, 2)} m²</b> = <b>${nf(lc.ratio)}%</b> of the floor`) +
        (home ? ln('Legal minimum 1/8 (12.5%)', lc.ratio >= 12.5) : '');
    },
    lightcalc(sc) { return lightCalcHtml(sc); },
    privcalc(sc) { return privCalcHtml(sc); },
    crcalc(sc) { return crCalcHtml(sc); },
    spacecalc(sc) { return spaceCalcHtml(sc); },
    nearby(sc) { return nearbyHtml(); },
  };
  function live() {
    if (!cur) return;
    const sc = score(cur);
    $$('[data-live]').forEach(el => { const f = LIVE[el.dataset.live]; if (f) { const h = f(sc); el.innerHTML = h; el.classList.toggle('hidden', h === ''); } });
    return sc;
  }

  function lightCalcHtml(sc) {
    const lc = sc.lc, home = sc.P === 'home', L = [];
    if (lc.adf != null) {
      L.push(ln(`Daylight factor <b>${nfx(lc.adf, 2)}%</b> <span class="muted">(θ ${nf(lc.theta, 0)}°, surfaces ${nf(lc.A, 1)} m²)</span>`));
      if (home) L.push(ln('Legal minimum 2%', lc.adf >= 2));
      else L.push(ln('European minimum 1.8% (EN 17037)', lc.adf >= 1.8));
      L.push(ln(`${lc.depthFail ? 'Back of the room underlit' : 'Back of the room lit'} <span class="muted">(depth test ${nf(lc.depthLHS, 2)} / ${nf(lc.depthLimit, 2)})</span>`, !lc.depthFail));
    } else if (lc.ratio != null) L.push(ln('Add the room’s depth and the sky for daylight'));
    if (lc.direct != null) L.push(ln(`Direct sun <b>${nf(lc.direct, 0)} kWh/m²</b> a year <span class="muted">(Milan, after what blocks it)</span>`));
    if (lc.ob && lc.ob.measured) L.push(ln(`<span class="muted">Sky by camera: rooftops ${nf(lc.ob.el, 0)}° up</span>`));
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
    const head = ln(`Legal minimum <b>${Lm.min} m²</b> <span class="muted">(${what}, ${src})</span>`);
    if (!Lm.area) return head + ln(`Enter the ${Lm.basis === 'habitable' ? 'habitable' : Lm.basis === 'bedroom' ? 'room’s' : 'total'} area${Lm.basis === 'bedroom' ? ' in step 2' : ''}`);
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
      const v = sc.res[k], d = sc.detail[k], measured = sc.pillars[k].filter(([c]) => isMeasured(c)).length;
      return `<button class="pbar" type="button" data-goto="${pillarStep[k]}" style="--k:var(--c-${k});--t:var(--t-${k})"><span class="top"><span class="pn">${PIC[k]}${pname(cur, k)}</span><b>${v == null ? '<small>needs 3 inputs</small>' : v + '<small>/20</small>'}</b></span>
        <span class="track"><i style="width:${(v || 0) * 5}%"></i></span><span class="note" style="display:block">${d.n} input${d.n === 1 ? '' : 's'}${measured ? ` · ${measured} measured` : ''}</span></button>`;
    };
    const flags = sc.flags.map(f => `<div class="flag ${f.kind}">${f.kind === 'law' ? IC.warn : f.kind === 'note' ? IC.info : f.kind === 'check' ? IC.help : IC.redo}<span>${esc(shortFlag(f.text))}</span></div>`).join('');
    const fixHtml = f => `<div class="fix" style="--k:var(--c-${f.pillar})"><span class="fic">${PIC[f.pillar]}</span><span><b>${esc(f.title)}</b><span class="m"><span class="tag">${esc(COST[f.cost] || f.cost)}</span><span class="tag">+${f.pts} ${esc(pname(cur, f.pillar))}</span></span></span></div>`;
    // the three cheapest first; the rest folded away
    const more = sc.fixes.slice(3);
    const fixes = sc.fixes.slice(0, 3).map(fixHtml).join('') + (more.length ? `<details class="morefix"><summary>${IC.plus}${more.length} more fix${more.length === 1 ? '' : 'es'}</summary>${more.map(fixHtml).join('')}</details>` : '');
    $('#main').innerHTML = `
      <section class="result-top" aria-label="Score">
        ${bloomBlock(sc, 210, { label: sc.complete ? 'out of 100' : 'so far' })}
        <div class="band">${sc.complete ? `${esc(sc.band)}` : 'Not finished yet'}</div>
        ${sc.sentence ? `<p class="sentence">“${esc(sc.sentence)}”</p>` : ''}
        <div class="meta">${[TYPE_TXT[cur.type], cur.area, dateFmt(cur.updated)].filter(Boolean).map(esc).join(' · ')}</div>
      </section>
      ${bad.length ? `<div class="flag law">${IC.warn}<span>${bad.length === 1 ? '1 number' : bad.length + ' numbers'} ignored: ${bad.map(b => `${esc(b.label)} “${esc(b.raw)}”`).join(', ')}. <button class="linkbtn" type="button" data-goto="${bad[0].step}">Fix ${bad.length === 1 ? 'it' : 'them'}</button></span></div>` : ''}
      ${P === 'home' && !E.household(cur).known ? `<div class="flag check">${IC.users}<span>Who lives here is empty, so 1 person is counted. <button class="linkbtn" type="button" data-goto="who">Fill it in</button></span></div>` : ''}
      ${missing.length ? `<div class="flag check">${IC.info}<span>${missing.map(k => pname(cur, k)).join(', ')} ${missing.length === 1 ? 'needs' : 'need'} 3 inputs. Tap ${missing.length === 1 ? 'it' : 'one'} below.</span></div>` : ''}
      <h2 class="h2">Pillars</h2>
      <div class="panel" style="padding:4px 16px">${PK.map(pbar).join('')}</div>
      ${flags ? `<h2 class="h2">Worth knowing</h2>${flags}` : ''}
      ${fixes ? `<h2 class="h2">Fixes, cheapest first</h2><div class="panel" style="padding:2px 16px">${fixes}</div>` : ''}
      <details class="how" style="margin-top:22px"><summary>${IC.chart}How it was worked out</summary>
        <div class="calc" style="background:#fff">${lightCalcHtml(sc)}</div>
        ${P === 'home' ? `<div class="calc" style="background:#fff">${spaceCalcHtml(sc) || ln('No area yet')}</div><div class="calc" style="background:#fff">${privCalcHtml(sc)}</div>` : `<div class="calc" style="background:#fff">${crCalcHtml(sc) || ln('No refuge measurements yet')}</div>`}
        ${breakdownHtml(sc)}
      </details>
      <div class="field" style="margin-top:14px"><label for="f-notes">Notes</label><div class="inwrap"><textarea id="f-notes" name="notes" data-bind="notes" autocomplete="off" placeholder="Anything wrong or surprising?">${esc(cur.notes || '')}</textarea></div></div>
      <div class="actions">
        <button class="act" type="button" data-act="edit">${IC.edit}<span>Edit</span></button>
        <button class="act" type="button" data-act="export-one">${IC.down}<span>Save file</span></button>
        <button class="act" type="button" data-act="debug">${IC.copy}<span>Copy report</span></button>
        <button class="act danger" type="button" data-act="delete">${IC.trash}<span>Delete</span></button>
      </div>`;
    setBottom('');
    // The one orchestrated moment: the five petals grow in. The final ring is already drawn, so if the
    // animation is skipped (reduced motion, old browser) nothing is lost.
    if (document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches) $$('.result-top .petal').forEach((p, i) => {
      if (p.animate) p.animate([{ strokeDasharray: `0 ${p.dataset.c}` }, { strokeDasharray: `${p.dataset.len} ${p.dataset.c}` }],
        { duration: 900, delay: i * 90, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
  }
  function isMeasured(code) { return ['L1', 'L2', 'CL1', 'CL2', 'Q1', 'QN1', 'QN2', 'CS1', 'F1', 'PS1', 'PS2', 'PS3', 'CR1', 'CR2', 'CR3', 'CR4', 'CR5'].includes(code); }
  const CALC_LABEL = {
    L1: 'Daylight factor', L2: 'Direct sun', CL1: 'Daylight factor', CL2: 'Direct sun', F1: 'Floor area vs. the legal minimum',
    PS1: 'Rooms for the household', PS2: 'Doors between people', PS3: 'Distance to the facing building', CR1: 'Floor area per seat',
    CR2: 'Seats with the back covered', CR3: 'Gap between tables', CR4: 'Narrowest aisle', CR5: 'Seats away from door and queue',
    Q1: 'Day sound', QN1: 'Night sound', QN2: 'Night peaks above 45 dB', CS1: 'Sound at a busy time'
  };
  // the engine's notes, shortened for the phone (the export and the report keep the full text)
  const FLAG_SHORT = {
    'Below the Italian legal minimum window area (1/8 of the floor).': 'Windows below the legal 1/8 of the floor.',
    'Below the Italian legal daylight factor (2%).': 'Daylight below the legal 2%.',
    'Fails the BRE room-depth test: the back of the room is underlit.': 'The back of the room is underlit.',
    'Below the Italian legal minimum floor area for this household.': 'Floor area below the legal minimum.',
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
        h += `<tr><td>${esc(label(c))}${isMeasured(c) ? '<span class="tag measured">Measured</span>' : mapped ? '<span class="tag map">Map</span>' : ''}</td><td class="p">${p} / ${m}</td></tr>`;
      }
      if (!sc.pillars[k].length) h += '<tr><td class="muted">Nothing yet</td><td></td></tr>';
    }
    h += '</tbody></table>';
    const rep = [...sc.replaced];
    if (rep.length) h += `<p class="small muted">Not scored, a measurement replaces them: ${rep.map(c => esc(label(c))).join(', ')}.</p>`;
    return h;
  }

  // ---------- ABOUT / SETTINGS ----------
  function renderAbout() {
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">Settings</div>`);
    const st = E.selfTest();
    const key = PK.map(k => `<span style="--k:var(--c-${k})">${PIC[k]}<b>${E.PILLAR_NAMES.home[k]}</b></span>`).join('');
    $('#main').innerHTML = `
      <h1 class="h1">Settings</h1>
      <h2 class="h2">The score</h2>
      <div class="panel">
        <div class="pillar-key" aria-label="The five pillars">${key}</div>
        <div class="bands" aria-label="Bands: under 50 Poor, 50 Fair, 70 Good, 85 Exceptional"><span>Poor<b>0</b></span><span>Fair<b>50</b></span><span>Good<b>70</b></span><span>Exceptional<b>85</b></span></div>
        ${tips([[IC.chart, 'Each pillar out of 20. It counts from 3 inputs.'], [IC.cafe, 'Cafés: Sound and Refuge instead of Quiet and Privacy']])}
        <p class="small muted" style="margin:8px 0 0">BRE daylight · PVGIS sun · DM 5 July 1975 · Eurostat · WHO noise</p></div>
      <h2 class="h2">Microphone</h2>
      <div class="panel">
        <div class="row between"><span class="ih">${IC.mic}Offset <b class="tnum">${nf(settings.micOffset, 0)} dB</b></span><span class="tag ${settings.micCalibrated ? 'done' : 'warn'}">${settings.micCalibrated ? IC.check + 'Calibrated' : 'Not calibrated'}</span></div>
        ${tip(IC.sound, 'Match a sound meter once. Phones differ by a few dB.')}
        <button class="btn quiet block" type="button" data-act="calibrate" style="margin-top:4px">${IC.mic}Calibrate</button></div>
      <h2 class="h2">Claude analysis</h2>
      <div class="panel">
        ${tips([[IC.spark, 'Optional. Suggests answers from your pictures.'], [IC.lock, 'Pictures are sent only when you tap Send']])}
        <div class="field" style="margin-top:8px"><label for="setCode">Access code</label><div class="inwrap"><input id="setCode" type="password" autocomplete="off" value="${esc(settings.visionCode || '')}" placeholder="not set"></div></div></div>
      <h2 class="h2">Engine check</h2>
      <div class="panel">
        ${st.ok ? ln(`Passed: <b>${st.score.total}, ${esc(st.score.band)}</b> <span class="muted">(should be 54, Fair)</span>`, true) : ln('Failed: ' + esc(st.errors.join('; ')), false)}
        <button class="btn quiet block" type="button" data-act="example" style="margin-top:10px">${IC.eye}See the example</button></div>
      <h2 class="h2">Your data</h2>
      <div class="panel">${tip(IC.lock, 'Only on this phone. Save a file now and then.')}
        <span class="lbl">Save everything</span><div class="grid2" style="margin-top:6px"><button class="btn quiet" type="button" data-act="export-json">${IC.down}JSON</button><button class="btn quiet" type="button" data-act="export-csv">${IC.down}CSV</button></div>
        <label class="btn quiet block" style="margin-top:10px" for="importFile">${IC.up}Import JSON</label><input id="importFile" type="file" accept="application/json,.json" class="sr">
        <button class="btn danger block" type="button" data-act="wipe" style="margin-top:10px">${IC.trash}Delete everything</button></div>
      <p class="small muted">App ${APP_VERSION} · method ${E.METHOD_VERSION} · map © OpenStreetMap contributors · weather Open-Meteo</p>`;
    setBottom('');
  }

  // ---------- Sheet ----------
  let sheetCleanup = null;
  function openSheet(title, html, cleanup) {
    closeSheet(true);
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
    const done = () => { sh.classList.add('hidden'); sc.classList.add('hidden'); sh.innerHTML = ''; };
    if (instant) done(); else setTimeout(done, 280);
  }
  $('#scrim').addEventListener('click', () => closeSheet());
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').classList.contains('hidden')) closeSheet(); });

  function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }
  function confirmSheet(title, text, okLabel, onOk) {
    const b = openSheet(title, `<p>${text}</p><div class="grid2" style="margin-top:14px"><button class="btn quiet" type="button" data-act="close-sheet">Cancel</button><button class="btn danger" type="button" id="cfOk">${okLabel}</button></div>`);
    $('#cfOk', b).addEventListener('click', () => { closeSheet(true); onOk(); });
  }

  // ---------- Tool: sound meter ----------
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
    let release = () => {}, running = false, doneAt = null, interrupted = false;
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
      els.use.disabled = false;
      let v = Math.round(avg * 10) / 10; if (mode !== 'cafe' && v < 30) v = 30;
      els.use.innerHTML = IC.check + esc(`Use ${nf(v)} dB` + (mode === 'night' && nightLen === 'full' ? `, ${meter.peaks} peaks` : ''));
      els.use.dataset.v = v;
      els.msg.textContent = (mode !== 'cafe' && avg < 30 ? 'Under 30 dB, too quiet for phones: saved as 30. ' : '') + 'Done.';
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
      else { a.QN1 = v; a.NMODE = nightLen; if (nightLen === 'full') a.QN2 = String(meter.peaks); else delete a.QN2; cur.meta.sound.night = rec; }
      touch(); closeSheet(); rerenderStep(); toast('Reading saved.');
    });
  }

  // ---------- Capture: guided videos, photos, LiDAR scan, suggestions ----------
  // Pictures stay in this browser (IndexedDB). They leave the phone only through "Analyse with Claude", after a yes.
  const VISION_URL = 'https://dezilpkavkwcmidxlxhy.supabase.co/functions/v1/index-vision';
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
      return toolBtn('cap-' + kind, icon, title, c ? `${c.frames} frames · ${ago(c.at)}` : sub, c ? IC.check : '', k);
    };
    return `${tips([[IC.video, 'Film it, add photos'], [IC.hand, 'Check what it found'], [IC.lock, 'Pictures stay on this phone']])}
      <h2 class="h2">Videos</h2>
      ${vid('midday', IC.sun, 'Midday video', P === 'cafe' ? 'Around noon, busy time · 1 min' : 'Around noon · 1 min, guided', 'light')}
      ${vid('night', IC.moon, 'Night video', P === 'cafe' ? 'After dark, evening lights' : 'After dark · lights, then dark', 'quiet')}
      <label class="linkbtn ih" for="vidFile">${IC.video}<span>Use a video from the phone</span></label><input id="vidFile" type="file" accept="video/*" class="sr">
      <h2 class="h2">Photos</h2>
      <div class="thumbs" id="thumbs" aria-live="polite"></div>
      <label class="btn quiet block" for="photoFile">${IC.camera}Add photos</label><input id="photoFile" type="file" accept="image/*" multiple class="sr">
      ${tips([[IC.eye, P === 'cafe' ? 'Seating, windows, entrance, outside' : 'Room, windows, view, storage'], [IC.x, 'No faces or screens']])}
      <h2 class="h2">LiDAR scan</h2>
      <label class="tool" for="scanFile" style="--k:var(--ink)"><span class="ic">${IC.cube}</span><span class="tx"><b>${sc ? `${nf(sc.area)} m² · ${nf(sc.height)} m high` : 'Import a scan'}</b><span>${sc ? esc(sc.file) : 'OBJ, PLY or GLB'}</span></span>${sc ? `<span class="res">${IC.check}</span>` : ''}</label>
      <input id="scanFile" type="file" accept=".obj,.ply,.glb" class="sr">
      <details class="how"><summary>${IC.help}How to scan</summary>
        ${tips([[IC.camera, 'iPhone or iPad Pro with LiDAR'], [IC.cube, 'A scan app, e.g. 3D Scanner App or Polycam'], [IC.ruler, 'Walls, floor and ceiling, one room'], [IC.down, 'Export OBJ, PLY or GLB, then import it here']])}</details>
      <h2 class="h2">Suggestions</h2>
      <div id="sugg" aria-live="polite"></div>
      <div class="panel claude">
        ${toolBtn('claude', IC.spark, cur.meta.claudeAt ? 'Analyse again' : 'Analyse with Claude', cur.meta.claudeAt ? `Last: ${ago(cur.meta.claudeAt)}` : 'Optional · sends the pictures', '', 'ink')}
        ${(cur.meta.claudeNotes || []).length ? tips(cur.meta.claudeNotes.map(n => [IC.info, esc(n)])) : ''}
      </div>`;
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
    box.innerHTML = photos.map(p => { const u = URL.createObjectURL(p.blob); objUrls.push(u);
      return `<figure><img src="${u}" alt="" loading="lazy"><button class="iconbtn sm" type="button" data-act="delphoto" data-id="${p.id}" aria-label="Remove photo">${IC.trash}</button></figure>`; }).join('')
      + (frames.length ? `<p class="small muted ih">${IC.video}${frames.length} video frames kept</p>` : '');
    renderSugg();
  }
  function renderSugg() {
    const el = $('#sugg'); if (!el) return;
    const sg = cur.meta.suggest || {};
    const codes = Object.keys(sg).filter(c => qDef(c) && String(cur.answers[c]) !== String(sg[c].v));
    if (!codes.length) { const cp = cur.meta.capture || {}; el.innerHTML = tip(IC.info, cp.photos || cp.midday || cp.night ? 'Nothing new to check.' : 'Film or add photos to get suggestions.'); return; }
    const order = PK.flatMap(k => E.Q[prof(cur)][k].map(q => q[0]));
    codes.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    el.innerHTML = (codes.length > 1 ? `<button class="btn quiet block" type="button" data-act="sugg-all" style="margin-bottom:8px">${IC.check}Use all ${codes.length}</button>` : '')
      + `<ul class="sugg">${codes.map(c => { const s = sg[c], d = qDef(c);
        const pk = PK.find(k => E.Q[prof(cur)][k].some(q => q[0] === c));
        return `<li style="--k:var(--c-${pk})"><span class="fic">${PIC[pk]}</span><span class="tx"><b>${esc(qLabel(c, d[1]))}</b>
          <span class="ans">${esc(optLabel(c, s.v))}${cur.answers[c] != null ? ` <span class="muted">(now ${esc(optLabel(c, cur.answers[c]))})</span>` : ''}</span>
          <span class="m">${srcTag(s.src)}<span class="tag conf ${s.conf}">${s.conf === 'high' ? 'Sure' : s.conf === 'medium' ? 'Likely' : 'Check'}</span></span>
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
  function addSugg(list) {
    cur.meta.suggest = cur.meta.suggest || {};
    for (const s of list) {
      const d = qDef(s.code);
      if (!d || !Array.isArray(d[2]) || !d[2].some(o => String(o[1]) === String(s.v))) continue;   // only real options of a choice question
      if (!RANK[s.conf]) s.conf = 'low';
      const old = cur.meta.suggest[s.code];
      if (old && old.src === 'claude' && s.src !== 'claude' && RANK[old.conf] >= RANK[s.conf]) continue;
      cur.meta.suggest[s.code] = { v: String(s.v), src: s.src, conf: s.conf, why: s.why };
    }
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
      out.push({ code: 'L6', v: s.bright < 0.005 && s.lum < 0.12 ? 3 : s.bright < 0.03 ? 1 : 0, src: 'video', conf: 'low', why: s.bright < 0.005 ? 'No light leaks with the lights off' : `Light leaks in ${pct(s.bright)} of the dark view` }); }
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
    let heads = [], els_ = [], lastBeta = null, skyEl = null, frames = 0, shotT = 0, running = false, done = false, busy = false;
    const res = { kind, frames: 0 };
    const body = openSheet(kind === 'midday' ? 'Midday video' : 'Night video', `
      <ol class="stages" id="cStages">${stages.map(s => `<li data-s="${s.id}">${s.icon}<span>${s.title}</span></li>`).join('')}</ol>
      <div class="cam" id="cCam"><video id="cVid" playsinline muted></video><div class="hl hidden" id="cLine"></div><div class="ang" id="cAng"></div><div class="nocam" id="cNo">${IC.video}</div></div>
      <p class="stagetext" id="cText" role="status">${esc(stages.map(s => s.title).join(' → '))}</p>
      <div class="stats"><div><b id="cT">–</b><span>Stage</span></div><div><b id="cDb">–</b><span>dB(A)</span></div><div><b id="cF">0</b><span>Frames</span></div></div>
      <p class="small muted" id="cMsg">${kind === 'midday' ? 'About a minute. Stay with the screen.' : 'Lights on first.'}</p>
      <div class="grid2"><button class="btn quiet" type="button" id="cSkip" disabled>Skip</button><button class="btn primary" type="button" id="cGo">${IC.video}Start</button></div>
      <div class="hidden" id="cDone"></div>`,
      () => { stopAll(); });
    const $c = s => $(s, body);
    const els = { vid: $c('#cVid'), no: $c('#cNo'), line: $c('#cLine'), ang: $c('#cAng'), text: $c('#cText'), t: $c('#cT'), db: $c('#cDb'), f: $c('#cF'), msg: $c('#cMsg'), go: $c('#cGo'), skip: $c('#cSkip'), done: $c('#cDone'), cam: $c('#cCam') };
    function stopAll() { clearInterval(timer); timer = null; stopCam(); stopCam = () => {}; unsub(); unsub = () => {}; release(); release = () => {}; if (meter) meter.stop(); running = false; }
    async function camOn() {
      if (stopCam.on) return;
      try { const s = await SN.startCamera(els.vid); stopCam = () => { s(); }; stopCam.on = true; els.no.classList.add('hidden'); }
      catch (e) { els.no.classList.remove('hidden'); els.msg.textContent = 'No camera: the other readings still work.'; }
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
      running = true; els.go.disabled = true; els.skip.disabled = false;
      try { await SN.requestOrientation(); unsub = SN.watchOrientation(e => {
        if (e.beta != null) lastBeta = e.beta;
        if (i >= 0 && stages[i].id === 'dir' && e.heading != null) heads.push(e.heading);
        if (i >= 0 && stages[i].id === 'sky' && e.beta != null) { els_.push(Math.max(0, Math.min(90, e.beta - 90))); if (els_.length > 30) els_.shift(); }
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
      if (laeq != null) {
        let v = Math.round(laeq * 10) / 10;
        if (kind === 'midday' && P !== 'cafe') { if (v < 30) v = 30; if (secs >= 25) { res.Q1 = v; uses.push(['Q1', `${IC.mic}Day sound <b>${nf(v)} dB</b>`]); } }
        else if (kind === 'midday' && P === 'cafe') { if (secs >= 25) { res.CS1 = v; uses.push(['CS1', `${IC.mic}Busy-time sound <b>${nf(v)} dB</b>`]); } }
        else if (kind === 'night' && P !== 'cafe') { if (v < 30) v = 30; if (secs >= 600) { res.QN1 = v; uses.push(['QN1', `${IC.moon}Night sound <b>${nf(v)} dB</b>, 10 min`]); } else res.note = `Night sound ran ${Math.round(secs / 60)} min: needs 10.`; }
        res.sound = { laeq, max, secs, peaks, offset: settings.micOffset, calibrated: !!settings.micCalibrated };
      }
      space.meta.capture = space.meta.capture || {}; space.meta.capture[kind] = res; saveLater(space);
      els.cam.classList.add('hidden'); $c('#cStages').classList.add('hidden'); els.skip.classList.add('hidden'); els.go.classList.add('hidden');
      els.text.innerHTML = `<b>Done.</b> ${frames} frames kept on this phone.`; els.msg.textContent = res.note || '';
      els.done.classList.remove('hidden');
      els.done.innerHTML = (uses.length ? `<div class="calc">${uses.map(([, h]) => `<div class="l ok">${IC.check}<span>${h}</span></div>`).join('')}</div>` : '')
        + `<button class="btn blue block" type="button" id="cUse">${IC.check}${uses.length ? 'Use these' : 'Close'}</button>`;
      $c('#cUse').addEventListener('click', async () => {
        if (res.dir) { space.dir = res.dir; space.dirDeg = res.heading; space.dirMeasured = true; }
        if (res.skyEl != null) { space.skyEl = res.skyEl; space.obst = E.bandFromElevation(res.skyEl); }
        space.meta.filled = space.meta.filled || {}; space.meta.sound = space.meta.sound || {};
        for (const c of ['Q1', 'CS1', 'QN1']) if (res[c] != null) {
          space.answers[c] = String(res[c]); space.meta.filled[c] = { v: String(res[c]), src: 'video' };
          if (c === 'QN1') { space.answers.NMODE = 'short'; delete space.answers.QN2; }
          space.meta.sound[c === 'Q1' ? 'day' : c === 'CS1' ? 'cafe' : 'night'] = Object.assign({ at: res.at, fromVideo: true }, res.sound);
        }
        const before = cur;
        cur = space; await phoneSuggestions(); cur = before;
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
    const onVis = () => { if (running && document.visibilityState === 'hidden' && stages[i] && stages[i].cam) els.msg.textContent = 'The screen went off: some frames may be missing.'; };
    document.addEventListener('visibilitychange', onVis);
    const prevCleanup = sheetCleanup; sheetCleanup = () => { document.removeEventListener('visibilitychange', onVis); prevCleanup && prevCleanup(); };
  }

  // ---------- A video file or photos from the phone ----------
  async function addVideoFile(file) {
    const space = cur;
    const pick = await new Promise(resolve => {
      const b = openSheet('Which video?', `${tips([[IC.video, 'Frames only'], [IC.mic, 'No sound reading: phones adjust the recording volume']])}
        <div class="grid2"><button class="btn quiet" type="button" data-k="midday">${IC.sun}Midday</button><button class="btn quiet" type="button" data-k="night">${IC.moon}Night</button></div>`, () => resolve(null));
      $$('[data-k]', b).forEach(x => x.addEventListener('click', () => { const k = x.dataset.k; sheetCleanup = null; closeSheet(); resolve(k); }));
    });
    if (!pick) return;
    toast('Reading the video…', 6000);
    try {
      const { frames, secs } = await CP.framesFromVideoFile(file, 8);
      for (const [j, f] of frames.entries()) await CP.Media.add({ space: space.id, kind: pick, tag: pick === 'midday' && j < 2 ? 'win' : 'file', blob: f.blob, w: f.w, h: f.h, stats: f.stats });
      space.meta.capture = space.meta.capture || {};
      space.meta.capture[pick] = Object.assign(space.meta.capture[pick] || {}, { kind: pick, frames: frames.length, at: Date.now(), fromFile: true, secs: Math.round(secs) });
      const before = cur; cur = space; await phoneSuggestions(); cur = before;
      saveLater(space); if (stillOn(space, 'capture')) rerenderStep();
      toast(`${frames.length} frames kept.`);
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
        addSugg((out.answers || []).map(a => ({ code: a.code, v: a.points, src: 'claude', conf: a.confidence, why: a.evidence })));
        cur = before;
        space.meta.claudeAt = Date.now(); space.meta.claudeNotes = out.notes || []; space.meta.claudeModel = out.model;
        saveLater(space); closeSheet(); if (stillOn(space, 'capture')) rerenderStep();
        toast(`${(out.answers || []).length} suggestions from Claude.`);
      } catch (e) {
        go.disabled = false;
        msg.textContent = e instanceof TypeError ? 'No connection, or Claude analysis isn’t set up yet.' : e.message;
      }
    });
  }

  // ---------- LiDAR scan ----------
  async function openScan(file) {
    const space = cur;
    let mesh = null, r = null, up = null, winOn = null;
    const body = openSheet('LiDAR scan', `<p class="small muted ih" id="lMsg">${IC.cube}Reading ${esc(file.name)}…</p><div id="lRes"></div>`);
    const msg = $('#lMsg', body), box = $('#lRes', body);
    try { mesh = CP.parseScan(file.name, await file.arrayBuffer()); }
    catch (e) { msg.innerHTML = `${IC.warn}<span>${esc(e.message)}</span>`; msg.classList.add('bad'); return; }
    const run = () => {
      try { r = CP.roomFromScan(mesh, up == null ? {} : { up }); }
      catch (e) { msg.innerHTML = `${IC.warn}<span>${esc(e.message)}</span>`; box.innerHTML = upChips(); bind(); return; }
      msg.innerHTML = `${IC.check}<span>${nf(r.points, 0)} points read</span>`;
      const p = r.plan, k = 120 / Math.max(p.gw, p.gh);
      let cells = ''; for (let y = 0; y < p.gh; y++) for (let x = 0; x < p.gw; x++) if (p.grid[y * p.gw + x]) cells += `M${(x * k).toFixed(1)} ${(y * k).toFixed(1)}h${k.toFixed(2)}v${k.toFixed(2)}h-${k.toFixed(2)}z`;
      const depth = winOn === 'long' ? r.short : winOn === 'short' ? r.long : null, width = winOn === 'long' ? r.long : winOn === 'short' ? r.short : null;
      box.innerHTML = `<div class="scanplan"><svg viewBox="-4 -4 ${p.gw * k + 8} ${p.gh * k + 8}" aria-hidden="true"><path d="${cells}" fill="#E8E5DD"/><rect x="0" y="0" width="${p.gw * k}" height="${p.gh * k}" fill="none" stroke="#0A0A0A" stroke-width="2"/></svg>
        <div class="calc">${ln(`Height <b>${nf(r.height)} m</b>${r.ceilingFound ? '' : ' <span class="muted">(no ceiling in the scan)</span>'}`)}${ln(`Sides <b>${nf(r.long)} × ${nf(r.short)} m</b>`)}${ln(`Floor <b>${nf(r.area)} m²</b>${r.areaFromFloor && r.area < r.rect - 0.5 ? ` <span class="muted">(not a rectangle)</span>` : ''}`)}</div></div>
        <div class="field"><span class="lbl" id="lb-won">The window is on the</span><div class="chips" role="group" aria-labelledby="lb-won"><button type="button" class="chip" data-won="long" aria-pressed="${winOn === 'long'}">Long side<small>${nf(r.long)} m</small></button><button type="button" class="chip" data-won="short" aria-pressed="${winOn === 'short'}">Short side<small>${nf(r.short)} m</small></button></div></div>
        ${depth ? tip(IC.ruler, `Depth ${nf(depth)} m · width ${nf(width)} m`) : ''}
        ${upChips()}
        <button class="btn blue block" type="button" id="lUse" ${winOn ? '' : 'disabled'}>${IC.check}${winOn ? 'Use these' : 'Pick the window side'}</button>`;
      bind();
    };
    const upChips = () => `<details class="how"><summary>${IC.help}Numbers look wrong?</summary>${tip(IC.cube, 'Pick which way is up in the file')}<div class="chips" role="group" aria-label="Up axis">${['auto', 0, 1, 2].map(a => `<button type="button" class="chip" data-up="${a}" aria-pressed="${a === 'auto' ? up == null : up === a}">${a === 'auto' ? 'Auto' : 'XYZ'[a] + ' up'}</button>`).join('')}</div></details>`;
    function bind() {
      $$('[data-up]', box).forEach(b => b.addEventListener('click', () => { up = b.dataset.up === 'auto' ? null : Number(b.dataset.up); run(); }));
      $$('[data-won]', box).forEach(b => b.addEventListener('click', () => { winOn = b.dataset.won; run(); }));
      const u = $('#lUse', box); if (u) u.addEventListener('click', () => {
        const depth = winOn === 'long' ? r.short : r.long, width = winOn === 'long' ? r.long : r.short;
        space.room.depth = String(depth); space.room.width = String(width); space.room.ceil = String(r.height);
        space.room.area = String(r.area); space.room.areaManual = Math.abs(r.area - depth * width) > 0.05;
        space.meta.scan = { file: file.name, up: r.up, height: r.height, long: r.long, short: r.short, area: r.area, rect: r.rect, at: Date.now() };
        space.meta.filled = space.meta.filled || {}; space.meta.filled.room = { v: 'scan', src: 'scan' };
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
    let stopCam = () => {}, unsub = () => {}, els_ = [], got = false;
    const body = openSheet('Sky outside', `
      ${tips([[IC.window, 'Middle of the window, phone upright'], [IC.sky, 'Tilt until the line touches the rooftops'], [IC.tree, 'Trees count too']])}
      <div class="cam"><video id="sVid" playsinline muted></video><div class="hl"></div><div class="ang" id="sAng">–</div><div class="nocam" id="sNo">Tap Start</div></div>
      <p class="small muted" id="sMsg" role="status">&nbsp;</p>
      <div class="grid2"><button class="btn primary" type="button" id="sGo">${IC.sky}Start</button><button class="btn blue" type="button" id="sUse" disabled>${IC.check}Use angle</button></div>`,
      () => { stopCam(); unsub(); });
    const els = { vid: $('#sVid', body), ang: $('#sAng', body), no: $('#sNo', body), msg: $('#sMsg', body), go: $('#sGo', body), use: $('#sUse', body) };
    els.go.addEventListener('click', async () => {
      els.go.disabled = true;
      try { await SN.requestOrientation(); }
      catch (e) { els.msg.textContent = 'No motion sensor. Close this and count fists.'; els.go.disabled = false; return; }
      unsub = SN.watchOrientation(e => {
        if (e.beta == null) return;
        got = true;
        const el = Math.max(0, Math.min(90, e.beta - 90));
        els_.push(el); if (els_.length > 10) els_.shift();
        const avg = els_.reduce((a, b) => a + b, 0) / els_.length;
        els.ang.textContent = `${Math.round(avg)}°, ${OBST_TXT[E.bandFromElevation(avg)]}`;
        els.use.disabled = false; els.use.innerHTML = IC.check + `Use ${Math.round(avg)}°`;
        if (e.gamma != null && Math.abs(e.gamma) > 25 && e.beta > 45) els.msg.textContent = 'Keep it upright, not sideways.';
        else if (e.beta < 70) els.msg.textContent = 'Hold it upright, camera out of the window.';
        else els.msg.textContent = 'Line up the rooftops, hold still.';
      });
      try { stopCam = await SN.startCamera(els.vid); els.no.classList.add('hidden'); }
      catch (e) { els.no.textContent = 'No camera. Aim along the phone’s top edge.'; }
      setTimeout(() => { if (!got) { els.msg.textContent = 'No tilt reading. Close this and count fists.'; els.go.disabled = false; } }, 3000);
    });
    els.use.addEventListener('click', () => {
      const avg = els_.reduce((a, b) => a + b, 0) / els_.length;
      cur.skyEl = Math.round(avg); cur.obst = E.bandFromElevation(cur.skyEl);
      touch(); closeSheet(); rerenderStep(); toast(`Saved: ${cur.skyEl}°, ${OBST_TXT[cur.obst].toLowerCase()}`);
    });
  }

  // ---------- Tool: distance on the map ----------
  async function openMap() {
    let map = null, pts = [], layer = null;
    const body = openSheet('Building opposite', `
      ${tips([[IC.hand, '1. Tap your window'], [IC.sky, '2. Tap the wall straight across']])}
      <div class="mapbox" id="mBox" role="application" aria-label="Map"></div>
      <div class="row between"><span id="mRes" class="tnum" role="status">Tap your window</span><button class="linkbtn ih" type="button" id="mLoc">${IC.pin}<span>My location</span></button></div>
      <div class="grid2" style="margin-top:10px"><button class="btn quiet" type="button" id="mReset">${IC.redo}Reset</button><button class="btn blue" type="button" id="mUse" disabled>${IC.check}Use it</button></div>`,
      () => { if (map) { map.remove(); map = null; } });
    const res = $('#mRes', body), use = $('#mUse', body);
    let L;
    try { L = await SN.loadLeaflet(); } catch (e) { res.textContent = e.message + ' Type it instead.'; return; }
    if (!$('#mBox', body)) return;
    map = L.map($('#mBox', body), { zoomControl: true, attributionControl: true }).setView([45.4642, 9.19], 16);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    layer = L.layerGroup().addTo(map);
    setTimeout(() => map && map.invalidateSize(), 320);
    const locate = () => SN.getLocation().then(p => { if (map) map.setView([p.lat, p.lon], 19); }).catch(e => { res.textContent = e.message + ' Move the map by hand.'; });
    locate();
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
      const keep = x => x ? { name: x.name, min: Math.round(x.min * 10) / 10, d: Math.round(x.d) } : null;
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
    const q = v => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = spaces.map(s => {
      const sc = score(s), r = s.room || {}, lc = sc.lc;
      const base = { code: s.code, name: s.name, type: s.type, neighbourhood: s.area, created: new Date(s.created).toISOString(), updated: new Date(s.updated).toISOString(), complete: sc.complete, total: sc.complete ? sc.total : '', band: sc.band || '',
        light: sc.res.light, quiet: sc.res.quiet, privacy: sc.res.privacy, flex: sc.res.flex, conn: sc.res.conn, sentence: sc.sentence,
        people: E.household(s).people, roomPeople: s.roomPeople, room_type: r.type, depth: r.depth, width: r.width, area: r.area, ceil: r.ceil, refl: r.refl,
        windows: (s.windows || []).filter(w => w.w && w.h).map(w => `${w.w}x${w.h}@${w.s ?? E.DEFAULT_SILL}`).join(' '), dir: s.dir, dirDeg: s.dirDeg, obst: s.obst, skyEl: s.skyEl,
        adf: lc.adf != null ? lc.adf.toFixed(2) : '', window_floor_pct: lc.ratio != null ? lc.ratio.toFixed(1) : '', direct_sun: lc.direct != null ? Math.round(lc.direct) : '',
        layout: s.layout, habArea: s.habArea, totArea: s.totArea, seats: s.seats, seatArea: s.seatArea, notes: s.notes };
      return cols.map(c => q(c in base ? base[c] : (s.answers || {})[c])).join(',');
    });
    return '﻿' + cols.join(',') + '\n' + rows.join('\n') + '\n';
  }
  function debugReport(s) {
    const sc = score(s);
    return JSON.stringify({ app: 'JEAME Index', appVersion: APP_VERSION, method: E.METHOD_VERSION, at: new Date().toISOString(), device: navigator.userAgent, screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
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
        for (const s of list) {
          if (!s || typeof s !== 'object' || !['home', 'room', 'cafe'].includes(s.type) || !s.answers || typeof s.answers !== 'object') continue;
          const copy = JSON.parse(JSON.stringify(s));
          copy.meta = copy.meta || {}; copy.windows = Array.isArray(copy.windows) && copy.windows.length ? copy.windows : [{}]; copy.room = copy.room || {}; copy.hh = copy.hh || {};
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
        toast(added || updated ? `Imported: ${parts.join(', ')}` : same ? 'Nothing new: it’s all here already.' : 'Nothing to import.', 3600); go('#/');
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
    touch(); if (path !== 'notes') checkRange(path, raw);
    if (path === 'seats') ['answers.CR2N', 'answers.CR5N'].forEach(p => checkRange(p, getPath(cur, p)));
    live();
  });
  document.addEventListener('change', e => {
    if (cur && e.target.dataset && e.target.dataset.bind === 'room.area' && !cur.room.areaManual) { autoArea(); touch(); live(); return; }
    if (cur && ['photoFile', 'vidFile', 'scanFile'].includes(e.target.id) && e.target.files.length) {
      const fs = [...e.target.files]; e.target.value = '';
      if (e.target.id === 'photoFile') addPhotos(fs); else if (e.target.id === 'vidFile') addVideoFile(fs[0]); else openScan(fs[0]);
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
    if (path === 'obst') { delete cur.skyEl; }
    if (path === 'dir') { cur.dirMeasured = false; delete cur.dirDeg; }
    if (path === 'answers.OFLOOR' && cur.answers.OFLOOR !== '0') delete cur.answers.OSTREET;
    if (path === 'answers.NMODE' && cur.answers.NMODE !== 'full') delete cur.answers.QN2;
    if (path.startsWith('hh.')) cur.people = E.household(cur).people;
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
    if (t.dataset.goto) { go('#/s/' + cur.id + '/' + (stepsOf(cur).some(x => x.id === t.dataset.goto) ? t.dataset.goto : stepsOf(cur)[0].id)); return; }
    if (t.dataset.type) { draftType = t.dataset.type; $$('[data-type]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); return; }
    const act = t.dataset.act; if (!act) return;
    // a double tap must not make two spaces, two windows or two downloads
    if (['create', 'example', 'addwin', 'delwin', 'export-one', 'export-json', 'export-csv', 'debug'].includes(act)) {
      const now = Date.now(); if (now - (tapAt[act] || 0) < 900) return; tapAt[act] = now;
    }
    const steps = cur ? stepsOf(cur) : [], i = steps.findIndex(x => x.id === curStep);
    switch (act) {
      case 'home': go('#/'); break;
      case 'about': go('#/about'); break;
      case 'new': draftType = 'home'; go('#/new'); break;
      case 'create': {
        const name = $('#nName').value.trim(), area = $('#nArea').value.trim();
        const s = makeSpace(draftType, name, area); spaces.push(s); persist();
        go('#/s/' + s.id + '/' + stepsOf(s)[0].id); break;
      }
      case 'example': {
        const s = Object.assign(makeSpace('home'), E.workedExample());
        s.name = 'Worked example'; s.area = 'Milan'; s.code = newCode('home'); s.meta = {}; s.windows = s.windows.map(w => ({ w: String(w.w), h: String(w.h), s: String(w.s) }));
        spaces.push(s); persist(); go('#/s/' + s.id + '/result'); break;
      }
      case 'prev': if (i > 0) go('#/s/' + cur.id + '/' + steps[i - 1].id); else go('#/'); break;
      case 'next': if (i < steps.length - 1) go('#/s/' + cur.id + '/' + steps[i + 1].id); break;
      case 'result': go('#/s/' + cur.id + '/result'); break;
      case 'edit': go('#/s/' + cur.id + '/' + steps[0].id); break;
      case 'alone': cur.hh = { c: 0, a: 1, g: 0, b: 0, k: 0 }; cur.people = 1; if (cur.type === 'room') cur.roomPeople = '1'; touch(); rerenderStep(); break;
      case 'addwin': cur.windows.push({}); touch(); rerenderStep(); { const ins = $$('[data-bind$=".w"]'); ins.length && ins[ins.length - 1].focus(); } break;
      case 'delwin': cur.windows.splice(Number(t.dataset.i), 1); touch(); rerenderStep(); break;
      case 'fixcm': {   // "Did you mean 4.50 m?": put the metres in the field
        const p = t.dataset.path, v = String(Number(t.dataset.v)); setPath(cur, p, v);
        const inp = $(`[data-bind="${p}"]`); if (inp) inp.value = v;
        if (p === 'room.depth' || p === 'room.width') autoArea();
        touch(); checkRange(p, v); live(); toast(`Changed to ${nfx(Number(v), 2)} m`); break;
      }
      case 'cap-midday': openCapture('midday'); break;
      case 'cap-night': openCapture('night'); break;
      case 'claude': openClaude(); break;
      case 'delphoto': CP.Media.del(t.dataset.id).then(() => { cur.meta.capture = cur.meta.capture || {}; cur.meta.capture.photos = Math.max(0, (cur.meta.capture.photos || 1) - 1); touch(); fillCapture(); }); break;
      case 'sugg-yes': useSugg(t.dataset.c); touch(); renderSugg(); toast('Used. Change it any time in its step.'); break;
      case 'sugg-no': if (cur.meta.suggest) delete cur.meta.suggest[t.dataset.c]; touch(); renderSugg(); break;
      case 'sugg-all': { const sg = cur.meta.suggest || {}, cs = Object.keys(sg).filter(c => qDef(c) && String(cur.answers[c]) !== String(sg[c].v)); cs.forEach(useSugg); touch(); renderSugg(); toast(`${cs.length} answers filled in. Check them in each step.`); break; }
      case 'compass': openCompass(); break;
      case 'sky': openSky(); break;
      case 'map': openMap(); break;
      case 'sound-day': openSound('day'); break;
      case 'sound-night': openSound('night'); break;
      case 'sound-cafe': openSound('cafe'); break;
      case 'calibrate': openSound('calibrate'); break;
      case 'weather': checkWeather(t.dataset.w, t); break;
      case 'nearby': lookupNearby(t); break;
      case 'close-sheet': closeSheet(); break;
      case 'export-one': { const sc = score(cur);
        download(`jeame-index-${cur.code}-${stamp()}.json`, JSON.stringify({ app: 'JEAME Index', method: E.METHOD_VERSION, exported: new Date().toISOString(),
          score: { complete: sc.complete, total: sc.complete ? sc.total : null, band: sc.band, pillars: sc.res, sentence: sc.sentence, flags: sc.flags.map(f => f.text), fixes: sc.fixes.map(f => `${f.title} (${f.cost}, about +${f.pts} in ${E.PILLAR_NAMES[prof(cur)][f.pillar]})`) },
          space: cur }, null, 2), 'application/json'); break; }
      case 'export-json': if (!spaces.length) { toast('Nothing to save yet.'); break; } download(`jeame-index-all-${stamp()}.json`, JSON.stringify({ app: 'JEAME Index', method: E.METHOD_VERSION, exported: new Date().toISOString(), spaces }, null, 2), 'application/json'); break;
      case 'export-csv': if (!spaces.length) { toast('Nothing to save yet.'); break; } download(`jeame-index-all-${stamp()}.csv`, csvAll(), 'text/csv;charset=utf-8'); break;
      case 'debug': copyText(debugReport(cur)).then(ok => toast(ok ? 'Report copied. Paste it to Claude.' : 'Couldn’t copy. Use Save file.')); break;
      case 'delete': confirmSheet('Delete this space?', `“${esc(cur.name || cur.code)}” and its answers. This can’t be undone.`, 'Delete', () => {
        const gone = cur.id; spaces = spaces.filter(s => s.id !== gone); persist(); CP.Media.delWhere(gone).catch(() => {}); toast('Deleted.'); go('#/');
      }); break;
      case 'wipe': if (!spaces.length) { toast('Nothing to delete.'); break; } confirmSheet('Delete everything?', `All ${spaces.length} space${spaces.length === 1 ? '' : 's'} on this phone. Save a file first to keep them. This can’t be undone.`, 'Delete everything', () => {
        spaces = []; persist(); CP.Media.clear().catch(() => {}); toast('Everything deleted.'); go('#/');
      }); break;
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
  window.JEAMEApp = { get spaces() { return spaces; }, score: id => score(getSpace(id)), debugReport: id => debugReport(getSpace(id)), version: APP_VERSION };
  route();
})();
