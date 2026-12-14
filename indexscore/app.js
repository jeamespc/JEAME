/* JEAME Index — phone web app (prototype for testing).
   Screens, autosave, and the guided walk-through. Scoring lives in engine.js (method v0.2, identical to the
   pilot form); phone sensors and open data live in sensors.js. Everything is saved on this phone only. */
(function () {
  'use strict';
  const E = window.JEAMEEngine, SN = window.JEAMESensors;
  const APP_VERSION = '0.1.0';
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
  const OBST_TXT = { open: 'Open sky', low: 'Low buildings or trees', half: 'Half-way up the view', most: 'Fills most of the view' };
  const TYPE_TXT = { home: 'Home', room: 'Single room', cafe: 'Café' };

  // ---------- Icons (decorative; buttons carry their own labels) ----------
  const ic = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  const IC = {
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
    home: ic('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>', 'stroke-width="1.6"'),
    room: ic('<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 14h7v7M14 3v6"/><path d="M15 15h3v3"/>', 'stroke-width="1.6"'),
    cafe: ic('<path d="M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2c-1 1.3 1 2.2 0 4M12 2c-1 1.3 1 2.2 0 4"/>', 'stroke-width="1.6"'),
  };
  const LOGO = `<svg viewBox="0 0 51.52 43.71" aria-hidden="true"><path fill="#283583" fill-rule="evenodd" d="M21.83,34.58c-7.01,0-12.7-5.69-12.7-12.7s5.69-12.7,12.7-12.7,12.7,5.69,12.7,12.7-5.69,12.7-12.7,12.7M0,43.71h43.67V0H0v43.71Z"/><rect fill="#283583" x="45.78" width="5.74" height="43.71"/></svg>`;

  // ---------- Storage ----------
  function loadSpaces() { try { const a = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function loadSettings() { try { return Object.assign({ micOffset: SN.DEFAULT_OFFSET, micCalibrated: false }, JSON.parse(localStorage.getItem(SETTINGS) || '{}')); } catch (e) { return { micOffset: SN.DEFAULT_OFFSET, micCalibrated: false }; } }
  let spaces = loadSpaces(), settings = loadSettings(), cur = null, storageOk = true;
  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify(spaces)); storageOk = true; }
    catch (e) { if (storageOk) toast('Could not save on this phone (storage full or private browsing).'); storageOk = false; }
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
      { id: 'who', title: 'Who lives here', k: 'ink' },
      { id: 'room', title: 'The main room', k: 'light' },
      { id: 'windows', title: 'Its windows', k: 'light' },
      { id: 'outside', title: 'Outside the window', k: 'light' },
      { id: 'light', title: 'Light, as you live it', k: 'light' },
      { id: 'quiet', title: 'Quiet', k: 'quiet' },
      { id: 'privacy', title: 'Privacy', k: 'privacy' },
      { id: 'space', title: 'Space and flexibility', k: 'flex' },
      { id: 'conn', title: 'Connection', k: 'conn' },
    ],
    cafe: [
      { id: 'room', title: 'The seating room', k: 'light' },
      { id: 'windows', title: 'Its windows', k: 'light' },
      { id: 'outside', title: 'Outside the window', k: 'light' },
      { id: 'light', title: 'Light, as guests see it', k: 'light' },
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
    setTop(`${brandHtml}<div class="grow"></div><button class="iconbtn" type="button" data-act="about" aria-label="Settings and help">${IC.gear}</button>`);
    const list = [...spaces].sort((a, b) => b.updated - a.updated);
    const key = PK.map(k => `<span style="--k:var(--c-${k})"><i></i>${E.PILLAR_NAMES.home[k]}</span>`).join('');
    $('#main').innerHTML = `
      <section class="intro">
        <h1 class="h1">How well does your space look after you?</h1>
        <p class="lead">Walk through a home or café with your phone. It measures what it can (sound, direction, the sky outside, what’s nearby), asks you the rest, and gives a score out of 100 with fixes that would help.</p>
        <div class="pillar-key" aria-label="The five pillars">${key}</div>
        <button class="btn primary block" type="button" data-act="new">${IC.plus}Score a space</button>
      </section>
      <h2 class="h2">Your spaces</h2>
      ${list.length ? list.map(spaceCard).join('') : `<div class="empty"><p style="margin:0 0 12px">Nothing scored yet. Start with the room you’re in, or open the worked example to see a finished score.</p><button class="btn quiet sm" type="button" data-act="example">Open the worked example</button></div>`}
      <p class="small muted" style="margin-top:22px">Prototype for testing, method ${E.METHOD_VERSION}. Scores are indicative. Everything stays on this phone.</p>`;
    setBottom('');
  }
  function spaceCard(s) {
    const sc = score(s);
    const sub = [TYPE_TXT[s.type], s.area, sc.complete ? sc.band : 'Not finished'].filter(Boolean).join(', ');
    return `<button class="spacecard" type="button" data-open="${s.id}">${bloomBlock(sc, 52)}<span class="meta"><b>${esc(s.name || s.code)}</b><span>${esc(sub)}</span></span>${IC.back.replace('<svg', '<svg style="width:20px;height:20px;transform:rotate(180deg);color:var(--muted)"')}</button>`;
  }

  // ---------- NEW ----------
  let draftType = 'home';
  function renderNew() {
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">New space</div>`);
    const tc = (t, icon, title, sub) => `<button class="typecard" type="button" data-type="${t}" aria-pressed="${draftType === t}">${icon}<span><b>${title}</b><span>${sub}</span></span></button>`;
    $('#main').innerHTML = `
      <h1 class="h1">What are you scoring?</h1>
      <div role="group" aria-label="Type of space">
        ${tc('home', IC.home, 'A home', 'A flat or a house, scored from its main room.')}
        ${tc('room', IC.room, 'A single room', 'Your room in a shared flat.')}
        ${tc('cafe', IC.cafe, 'A café', 'A café, bar or small restaurant, from a guest’s seat.')}
      </div>
      <div class="field" style="margin-top:16px"><label for="nName">Name</label><div class="inwrap"><input id="nName" name="spacename" type="text" autocomplete="off" placeholder="e.g. My flat…" maxlength="60" enterkeyhint="next"></div></div>
      <div class="field"><label for="nArea">Neighbourhood</label><div class="inwrap"><input id="nArea" name="neighbourhood" type="text" autocomplete="off" placeholder="e.g. Navigli…" maxlength="60" enterkeyhint="done"></div><div class="hint">Only the neighbourhood, never the address.</div><div class="hint bad" id="nAreaWarn" hidden>That looks like an address. Just the neighbourhood is enough, for your privacy.</div></div>`;
    setBottom(`<button class="btn back" type="button" data-act="home">Cancel</button><button class="btn primary" type="button" data-act="create">Start</button>`);
  }

  // ---------- Field builders ----------
  function numField(path, label, o = {}) {
    const id = 'f-' + path.replace(/\./g, '-'), v = getPath(cur, path);
    return `<div class="field"><label for="${id}">${label}</label><div class="inwrap"><input id="${id}" name="${id}" data-bind="${path}" type="text" inputmode="${o.mode || 'decimal'}" autocomplete="off" spellcheck="false" enterkeyhint="next" placeholder="${esc(o.ph || '')}" value="${esc(v ?? '')}">${o.unit ? `<span class="unit">${o.unit}</span>` : ''}</div>${o.hint ? `<div class="hint">${o.hint}</div>` : ''}<div class="hint bad" data-warn="${path}" hidden></div></div>`;
  }
  function chipsFor(path, opts, o = {}) {
    const v = getPath(cur, path);
    return `<div class="chips${o.stack ? ' stack' : ''}${o.cls ? ' ' + o.cls : ''}" role="group"${o.labelledby ? ` aria-labelledby="${o.labelledby}"` : ''}>${opts.map(([label, val, small]) =>
      `<button type="button" class="chip" data-set="${path}" data-val="${esc(val)}"${o.keep ? ' data-keep="1"' : ''} aria-pressed="${v != null && String(v) === String(val)}">${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</button>`).join('')}</div>`;
  }
  const HELP = {
    L3: 'Sit there around midday with the lights off, and judge the room.',
    L4: 'From your usual seat, looking out of the window.',
    L6: 'Try it at night with the lights off.',
    Q5: 'Talk on the phone in the main room for a minute.',
    P4: 'Ask someone to listen from the next room while you talk normally.',
    F2: 'For example: work, eating, sleeping, exercise, hobbies.',
    C3: 'From where you sit most.',
    CL3: 'Sit at a typical table in daylight.',
    CL7: 'Think of the room after dark.',
    CS3: 'Talk with someone across the table at a normal voice.',
    CF1: 'Solo counter, two-person tables, group tables, lounge seats, outdoor seats: how many of these?',
  };
  function question(code, o = {}) {
    const P = prof(cur), all = [].concat(...PK.map(k => E.Q[P][k]));
    const def = all.find(q => q[0] === code); if (!def) return '';
    const [, text, opts] = def, v = cur.answers[code];
    const mapTag = cur.meta.mapFilled && cur.meta.mapFilled[code] != null && String(cur.meta.mapFilled[code]) === String(v) ? '<span class="tag map">From the map</span>' : '';
    return `<div class="q${o.check ? ' check' : ''}"><div class="qt"><span id="qt-${code}">${esc(text)}</span>${mapTag}</div>${(o.help ?? HELP[code]) ? `<div class="qhelp">${o.help ?? HELP[code]}</div>` : ''}<div class="chips" role="group" aria-labelledby="qt-${code}">${opts.map(([label, pts]) =>
      `<button type="button" class="chip" data-set="answers.${code}" data-val="${pts}" aria-pressed="${v !== undefined && String(v) === String(pts)}">${esc(label)}</button>`).join('')}</div></div>`;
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
    $('#main').innerHTML = `<div style="--k:${kVar(st.k)}"><div class="stepline"><span class="sw"></span><span>Step ${i + 1} of ${steps.length}</span></div><div class="progress" aria-hidden="true">${prog}</div>
      <h1 class="h1">${st.title}</h1>${body}</div>`;
    const next = steps[i + 1];
    setBottom(`<button class="btn back" type="button" data-act="prev" aria-label="${i ? 'Previous step: ' + steps[i - 1].title : 'Back to your spaces'}">${IC.back.replace('<svg', '<svg style="width:20px;height:20px"')}</button>` +
      (next ? `<button class="btn primary" type="button" data-act="next">Next: ${next.title}</button>` : `<button class="btn blue" type="button" data-act="result">See the score</button>`));
    $$('input[data-bind]').forEach(inp => { if (inp.value.trim()) checkRange(inp.dataset.bind, inp.value.trim()); });   // coming back shows what still needs fixing
    live();
  }
  function rerenderStep() { const y = window.scrollY; renderStep(curStep); window.scrollTo(0, y); }

  const BUILD = {
    // ---- Who lives here (homes and single rooms) ----
    who() {
      const isRoom = cur.type === 'room';
      return `<p class="lead">${isRoom ? 'Count everyone who lives in the flat, you included.' : 'Count everyone who normally lives here.'} A couple counts once. Teenagers are counted by sex, because two of the same sex can share a room.</p>
        <button class="btn quiet block" type="button" data-act="alone" style="margin-bottom:12px">${isRoom ? 'I’d score it as if I lived alone' : 'I live alone'}</button>
        <div class="panel">
          ${stepper('hh.c', 'Couples', 'Each couple is 2 people')}
          ${stepper('hh.a', 'Other adults', '18 or over')}
          ${stepper('hh.g', 'Girls aged 12–17')}
          ${stepper('hh.b', 'Boys aged 12–17')}
          ${stepper('hh.k', 'Children under 12')}
        </div>
        <div class="calc" data-live="hh"></div>
        ${isRoom ? `<h2 class="h2" id="lb-rp">People sleeping in your room</h2>${chipsFor('roomPeople', [['Just me', '1'], ['Two of us', '2']], { labelledby: 'lb-rp' })}
          <p class="small muted">The legal minimum for a bedroom is 9 m² for one person and 14 m² for two.</p>` : ''}`;
    },
    // ---- The main room ----
    room() {
      const P = prof(cur), isRoom = cur.type === 'room';
      const rt = P === 'home' && !isRoom ? `<div class="field"><span class="lbl" id="lb-rt">Which room is this?</span>${chipsFor('room.type', [['Living room', 'living'], ['Bedroom', 'bedroom'], ['Kitchen with dining', 'kitchen'], ['One-room flat', 'oneroom']], { labelledby: 'lb-rt', keep: true })}<div class="hint">The one you spend most of the day in.</div></div>` : '';
      return `<p class="lead">${P === 'cafe' ? 'Measure the main seating room.' : isRoom ? 'Measure your room.' : 'Measure the room you spend most of the day in.'} Wall to wall at floor level, as if the room were empty.</p>
        <details class="how"><summary>How to measure</summary><ol>
          <li><b>Depth</b>: from the wall with the main window straight across to the opposite wall.</li>
          <li><b>Width</b>: along the wall with the main window.</li>
          <li>L-shaped room: split it into two rectangles and add up the areas; use the part with the window for depth and width.</li>
          <li>A tape measure or a laser measure works. Your phone’s Measure app is fine for a first go.</li></ol></details>
        ${rt}
        <div class="grid2">${numField('room.depth', 'Depth', { unit: 'm', ph: '0.00' })}${numField('room.width', 'Width', { unit: 'm', ph: '0.00' })}</div>
        ${numField('room.area', 'Floor area', { unit: 'm²', ph: 'depth × width', hint: 'Fills in from depth × width. Change it if the room isn’t a rectangle.' })}
        ${numField('room.ceil', 'Ceiling height', { unit: 'm', ph: '2.70', hint: 'Leave empty to use 2.70 m.' })}
        <div class="field"><span class="lbl" id="lb-refl">Colour of walls and ceiling</span>${chipsFor('room.refl', [['Light or white', '0.5'], ['Dark, or dark wood', '0.3']], { labelledby: 'lb-refl', keep: true })}</div>
        <div class="calc" data-live="roomcalc"></div>`;
    },
    // ---- Windows ----
    windows() {
      const ws = cur.windows && cur.windows.length ? cur.windows : (cur.windows = [{}]);
      return `<p class="lead">Every window and glass door in ${prof(cur) === 'cafe' ? 'the seating room' : 'this room'}. Measure the part that opens, inside the frame.</p>
        ${ws.map((w, i) => `<div class="wincard"><div class="hd"><span>${ws.length > 1 ? 'Window ' + (i + 1) : 'Window'}</span>${ws.length > 1 ? `<button class="linkbtn" type="button" data-act="delwin" data-i="${i}" aria-label="Remove window ${i + 1}">Remove</button>` : ''}</div>
          <div class="grid3">
            <div><label for="f-windows-${i}-w">Width</label><div class="inwrap"><input id="f-windows-${i}-w" name="win${i}w" data-bind="windows.${i}.w" type="text" inputmode="decimal" autocomplete="off" placeholder="m" value="${esc(w.w ?? '')}"></div></div>
            <div><label for="f-windows-${i}-h">Height</label><div class="inwrap"><input id="f-windows-${i}-h" name="win${i}h" data-bind="windows.${i}.h" type="text" inputmode="decimal" autocomplete="off" placeholder="m" value="${esc(w.h ?? '')}"></div></div>
            <div><label for="f-windows-${i}-s">Off floor</label><div class="inwrap"><input id="f-windows-${i}-s" name="win${i}s" data-bind="windows.${i}.s" type="text" inputmode="decimal" autocomplete="off" placeholder="0.90" value="${esc(w.s ?? '')}"></div></div>
          </div><div class="hint bad" data-warn="windows.${i}" hidden></div></div>`).join('')}
        ${ws.length < 6 ? `<button class="btn quiet block" type="button" data-act="addwin">${IC.plus}Add another window</button>` : ''}
        <p class="small muted">“Off floor” is the height from the floor to the bottom of the opening. A French or balcony door starts at 0. Leave it empty for 0.90 m.</p>
        <div class="calc" data-live="wincalc"></div>`;
    },
    // ---- Outside ----
    outside() {
      const dirRes = cur.dir ? `${cur.dir}${cur.dirMeasured && cur.dirDeg != null ? ` ${cur.dirDeg}°` : ''}` : '';
      const ob = cur.skyEl != null ? `${cur.skyEl}°` : cur.obst ? OBST_TXT[cur.obst].split(' ')[0] : '';
      return `<p class="lead">Which way the main window faces, and how much of the sky the buildings or trees opposite block. Trees count as blocking all year.</p>
        <h2 class="h2">Direction</h2>
        ${toolBtn('compass', IC.compass, cur.dir ? DIRS[cur.dir] : 'Measure with the compass', cur.dirMeasured ? 'Measured with the compass' : cur.dir ? 'Picked by hand' : 'Stand at the window, phone flat, top edge pointing out', dirRes, 'light')}
        <details class="how"${cur.dir && !cur.dirMeasured ? ' open' : ''}><summary>Or pick it by hand</summary>
          <div class="dirgrid" role="group" aria-label="Direction the main window faces">${['NW', 'N', 'NE', 'W', '', 'E', 'SW', 'S', 'SE'].map(d => d ? `<button type="button" class="chip" data-set="dir" data-val="${d}" aria-pressed="${cur.dir === d}" aria-label="${DIRS[d]}">${d}</button>` : '<span class="c">Faces</span>').join('')}</div></details>
        <h2 class="h2">The sky outside</h2>
        ${toolBtn('sky', IC.sky, cur.skyEl != null ? OBST_TXT[E.bandFromElevation(cur.skyEl)] : 'Measure with the camera', cur.skyEl != null ? `Rooftops ${cur.skyEl}° above eye level` : 'Tilt the phone until the line touches the rooftops', ob && cur.skyEl != null ? ob : '', 'light')}
        <details class="how"${cur.obst && cur.skyEl == null ? ' open' : ''}><summary>Or count fists</summary>
          <p>Stand at the middle of the window. Stretch your arm out with a closed fist (one fist is about 10°) and count fists from eye level up to the rooftops opposite.</p>
          <div class="chips stack sky" role="group" aria-label="What blocks the sky">${[['open', 'Under 1 fist'], ['low', '1–2 fists'], ['half', 'About 3 fists'], ['most', '4 fists or more']].map(([v, sm]) =>
            `<button type="button" class="chip" data-set="obst" data-val="${v}" aria-pressed="${cur.skyEl == null && cur.obst === v}">${OBST_TXT[v]}<small>${sm}</small></button>`).join('')}</div></details>
        <div class="calc" data-live="lightcalc"></div>`;
    },
    // ---- Light questions ----
    light() {
      const P = prof(cur);
      return `<p class="lead">${P === 'cafe' ? 'Answer from a typical table in daylight.' : 'Answer for where you sit most, on a typical day.'}</p>
        ${E.Q[P].light.map(q => question(q[0])).join('')}`;
    },
    // ---- Quiet (homes) ----
    'home:quiet'() {
      const a = cur.answers, full = a.NMODE === 'full';
      return `<p class="lead">Two short readings with the phone’s microphone, one by day in the main room and one at night where you sleep, plus three questions.</p>
        <div class="panel"><h3>By day</h3><p class="sub">Between 07:00 and 23:00. Windows as you usually keep them by day.</p>
          <div class="field"><span class="lbl" id="lb-wxd">Weather and windows right now</span>${chipsFor('answers.WXD', [['Dry, windows closed', 'dry-closed'], ['Dry, windows open', 'dry-open'], ['Raining', 'rain'], ['Windy', 'wind']], { labelledby: 'lb-wxd' })}
          <button class="linkbtn" type="button" data-act="weather" data-w="WXD">${'Check the weather for me'}</button></div>
          ${toolBtn('sound-day', IC.mic, 'Measure 30 seconds', 'Phone on a table, everyone silent', a.Q1 ? nf(num(a.Q1)) + ' dB' : '', 'quiet')}
          ${numField('answers.Q1', 'Or type a reading from another app', { unit: 'dB(A)', ph: 'average', hint: 'The 30-second average (LAeq). Below 30, type 30.' })}
        </div>
        <div class="panel"><h3>At night</h3><p class="sub">After 23:00, where you sleep, windows as you sleep.</p>
          <div class="field"><span class="lbl" id="lb-wxn">Weather and windows tonight</span>${chipsFor('answers.WXN', [['Dry, windows closed', 'dry-closed'], ['Dry, windows open', 'dry-open'], ['Raining', 'rain'], ['Windy', 'wind']], { labelledby: 'lb-wxn' })}
          <button class="linkbtn" type="button" data-act="weather" data-w="WXN">Check the weather for me</button></div>
          ${toolBtn('sound-night', IC.moon, 'Measure the night', 'Whole night on charge, or 10 minutes', a.QN1 ? nf(num(a.QN1)) + ' dB' : '', 'quiet')}
          <div class="field"><span class="lbl" id="lb-nm">Length of the night reading</span>${chipsFor('answers.NMODE', [['Whole night', 'full'], ['10 minutes', 'short']], { labelledby: 'lb-nm' })}</div>
          ${numField('answers.QN1', 'Night average', { unit: 'dB(A)', ph: 'average' })}
          ${full ? numField('answers.QN2', 'Times it went above 45 dB(A)', { unit: 'times', ph: 'count', mode: 'numeric', hint: 'Spikes less than 3 seconds apart count as one. Only scored for a whole night.' }) : ''}
        </div>
        ${['Q3', 'Q4', 'Q5'].map(c => question(c)).join('')}`;
    },
    // ---- Sound (cafés) ----
    'cafe:quiet'() {
      const a = cur.answers;
      return `<p class="lead">Measure at the busiest time from a typical table, then answer from that table.</p>
        <div class="field"><span class="lbl" id="lb-atmo">The atmosphere the café is going for</span>${chipsFor('answers.CS0', [['Calm (up to 59 dB)', 'calm'], ['Balanced (59–65 dB)', 'balanced'], ['Lively (65–71 dB)', 'lively']], { labelledby: 'lb-atmo', keep: true })}<div class="hint">Ask the owner if you can. A café scores best when its sound matches what it is going for.</div></div>
        <div class="panel">
          <div class="field"><span class="lbl" id="lb-wxd">Weather right now</span>${chipsFor('answers.WXD', [['Dry, windows closed', 'dry-closed'], ['Dry, windows open', 'dry-open'], ['Raining', 'rain'], ['Windy', 'wind']], { labelledby: 'lb-wxd' })}
          <button class="linkbtn" type="button" data-act="weather" data-w="WXD">Check the weather for me</button></div>
          ${toolBtn('sound-cafe', IC.mic, 'Measure 30 seconds', 'At a typical table, at the busiest time', a.CS1 ? nf(num(a.CS1)) + ' dB' : '', 'quiet')}
          ${numField('answers.CS1', 'Or type a reading from another app', { unit: 'dB(A)', ph: 'average' })}
        </div>
        ${['CS2', 'CS3', 'CS4', 'CS5', 'CS6'].map(c => question(c)).join('')}`;
    },
    // ---- Privacy (homes) ----
    'home:privacy'() {
      const a = cur.answers, H = E.household(cur), alone = H.people === 1;
      return `<p class="lead">Privacy is measured from the plan of the home. Only one thing is a question.</p>
        ${!H.known ? `<div class="flag check">${IC.info}<span>Step 1, Who lives here, is empty, so this counts one person and gives rooms and doors full marks. <button class="linkbtn" type="button" data-goto="who">Fill in step 1</button></span></div>`
          : alone ? `<div class="flag note">${IC.info}<span>You live alone, so rooms and doors score full marks. Skip to the facing building.</span></div>` : ''}
        <div class="panel"><h3>Rooms and doors</h3>
          <details class="how" style="margin:6px 0 10px"><summary>What counts as a room</summary><p>Every room of at least 4 m² and over 2 m high: bedrooms, living and dining rooms, and the kitchen. Leave the kitchen out only if it is used just for cooking. Bathrooms, toilets, corridors, utility rooms, lobbies, verandas and rooms used only for work don’t count.</p></details>
          ${stepper('answers.ROOMS', 'Rooms in the home', 'Counted as above', { min: 1 })}
          ${stepper('answers.BEDD', 'Bedrooms with a door that closes')}
          ${stepper('answers.BEDC', 'Bedrooms closed only by a curtain or sliding panel')}
          <div class="field" style="margin-top:12px"><span class="lbl" id="lb-walk">Do you have to cross a bedroom to reach another room, the bathroom or the front door?</span>${yn('answers.WALK', 'lb-walk')}</div>
        </div>
        <div class="panel"><h3>The building opposite</h3>
          ${toolBtn('map', IC.map, 'Measure it on the map', 'Tap your window, then the wall opposite', a.ODIST ? nf(num(a.ODIST), 0) + ' m' : '', 'privacy')}
          ${numField('answers.ODIST', 'Distance to the facing building', { unit: 'm', ph: '30 if none within 30 m', hint: 'Straight out of the main window, up to 45° to either side.' })}
          ${stepper('answers.OFLOOR', 'Floor of the main room', 'Ground and raised ground = 0', { min: 0, max: 60 })}
          ${a.OFLOOR === '0' ? `<div class="field" style="margin-top:12px"><span class="lbl" id="lb-ost">Does a window face a street, square or public path?</span>${yn('answers.OSTREET', 'lb-ost')}</div>` : ''}
          <div class="field" style="margin-top:12px"><span class="lbl" id="lb-ofr">Do the overlooked windows have frosted glass or film, or a sheer curtain you keep closed?</span>${yn('answers.OFROST', 'lb-ofr')}</div>
        </div>
        ${question('P4')}
        <div class="calc" data-live="privcalc"></div>
        <details class="how"><summary>Check questions (for the test)</summary>
          <p>Answer these as if there were no measurements. They are kept next to the measurements so we can see whether the two agree, and only count if a measurement is missing.</p></details>
        ${['P1', 'P2', 'P3', 'P5'].map(c => question(c, { check: true })).join('')}`;
    },
    // ---- Refuge (cafés) ----
    'cafe:privacy'() {
      return `<p class="lead">Count and measure with the tables and chairs where they normally stand.</p>
        <div class="grid2">${numField('seats', 'Seats', { mode: 'numeric', ph: 'count' })}${numField('seatArea', 'Seating floor', { unit: 'm²', ph: 'tables + aisles' })}</div>
        <p class="small muted" style="margin-top:-4px">Seating floor: tables, chairs and the aisles between them, not the counter, kitchen or toilets.</p>
        ${numField('answers.CR2N', 'Seats with a wall, banquette back or tall furniture within 0.6 m behind', { mode: 'numeric', ph: 'count' })}
        ${numField('answers.CR3G', 'Typical gap between neighbouring tables, edge to edge', { unit: 'm', ph: 'middle value' })}
        ${numField('answers.CR4W', 'Narrowest aisle from the entrance to the counter and toilets', { unit: 'm', ph: 'clear width' })}
        ${numField('answers.CR5N', 'Seats at least 2 m from the door and the queue', { mode: 'numeric', ph: 'count' })}
        <div class="calc" data-live="crcalc"></div>
        <details class="how"><summary>Check questions (for the test)</summary><p>Answer from a typical table. They are kept next to the measurements and only count if a measurement is missing.</p></details>
        ${['CR2v', 'CR3v', 'CR4v', 'CR5v'].map(c => question(c, { check: true })).join('')}`;
    },
    // ---- Space (homes) ----
    'home:space'() {
      const isRoom = cur.type === 'room', one = cur.layout === 'one';
      return `<p class="lead">${isRoom ? 'Your room is compared with the legal minimum for a bedroom.' : 'The home is compared with the Italian legal minimum for the people living here.'}</p>
        ${isRoom ? '' : `<div class="field"><span class="lbl" id="lb-lay">Layout</span>${chipsFor('layout', [['Several rooms', 'multi'], ['One-room flat', 'one']], { labelledby: 'lb-lay', keep: true })}</div>
        ${one ? numField('totArea', 'Total floor area, bathroom included', { unit: 'm²', ph: (cur.room && cur.room.area) ? String(cur.room.area) : '', hint: 'Leave empty to use the main room’s area.' })
              : numField('habArea', 'Bedrooms + living room + kitchen', { unit: 'm²', ph: 'add them up', hint: 'Measure each wall to wall and add them up. Bathrooms, corridors and storage don’t count.' })}`}
        <div class="calc" data-live="spacecalc"></div>
        ${['F2', 'F3', 'F4', 'F5'].map(c => question(c)).join('')}`;
    },
    'cafe:space'() { return `<p class="lead">How many ways the café can be used.</p>${E.Q.cafe.flex.map(q => question(q[0])).join('')}`; },
    // ---- Connection ----
    conn() {
      const P = prof(cur), nb = cur.meta.nearby;
      return `<p class="lead">${P === 'cafe' ? 'The street around the café and the life inside it.' : 'Parks, shops and transport within a walk, and the life around you.'}</p>
        ${toolBtn('nearby', IC.pin, nb ? 'Look again' : 'Find what’s nearby', nb ? 'From OpenStreetMap, walking times estimated' : 'Uses your location once, then OpenStreetMap', '', 'conn')}
        <div data-live="nearby"></div>
        ${E.Q[P].conn.map(q => question(q[0])).join('')}`;
    },
  };

  // ---------- Live panels ----------
  const LIVE = {
    pill(sc) { return `${bloom(sc.res, 32, { stroke: 5, gap: 2 })}<b>${esc(totalText(sc))}</b><span>score</span>`; },
    hh(sc) {
      const H = E.household(cur);
      if (!H.known) return 'Add the people above.';
      return `<div class="l"><b>${H.people} ${H.people === 1 ? 'person' : 'people'}</b> ${H.people === 1 ? 'lives' : 'live'} here.</div>` +
        (H.people > 1 ? `<div class="l">The EU (Eurostat) says this household needs at least <b>${H.minRooms} rooms</b>: ${H.bedsNeeded} bedroom${H.bedsNeeded === 1 ? '' : 's'} and 1 shared room.</div>` : '');
    },
    roomcalc(sc) {
      const r = sane(cur).room || {}, d = num(r.depth), w = num(r.width), a = num(r.area);   // only the values that count
      const out = [];
      if (a) out.push(`<div class="l">Floor area <b>${nf(a, 2)} m²</b>${d && w && Math.abs(d * w - a) > 0.05 ? ` (depth × width is ${nf(d * w, 2)} m²)` : ''}</div>`);
      if (d && (w || (a && d))) { const ww = w || a / d; out.push(`<div class="l">The room is <b>${nf(d / ww, 2)}×</b> as deep as it is wide.</div>`); }
      return out.join('') || 'Enter the depth and width.';
    },
    wincalc(sc) {
      const lc = sc.lc, home = prof(cur) === 'home';
      if (lc.ratio == null) return lc.open ? 'Enter the room’s floor area (previous step) to compare.' : 'Enter at least one window.';
      return `<div class="l">Window opening <b>${nf(lc.open, 2)} m²</b>, that is <b>${nf(lc.ratio)}%</b> of the floor.</div>` +
        (home ? `<div class="l ${lc.ratio >= 12.5 ? 'ok' : 'bad'}">${lc.ratio >= 12.5 ? 'Meets' : 'Below'} the Italian legal minimum of 1/8 (12.5%).</div>` : '');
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
      L.push(`<div class="l">Average daylight factor <b>${nfx(lc.adf, 2)}%</b> <span class="muted">(θ ${nf(lc.theta, 0)}°, room surfaces ${nf(lc.A, 1)} m²)</span></div>`);
      if (home) L.push(`<div class="l ${lc.adf >= 2 ? 'ok' : 'bad'}">${lc.adf >= 2 ? 'Meets' : 'Below'} the Italian legal 2%.</div>`);
      else L.push(`<div class="l ${lc.adf >= 1.8 ? 'ok' : 'bad'}">${lc.adf >= 1.8 ? 'Meets' : 'Below'} the European minimum of 1.8% (EN 17037).</div>`);
      L.push(`<div class="l ${lc.depthFail ? 'bad' : 'ok'}">Room-depth test ${nf(lc.depthLHS, 2)} against a limit of ${nf(lc.depthLimit, 2)}: ${lc.depthFail ? 'the back of the room is underlit' : 'passes'}.</div>`);
    } else if (lc.ratio != null) L.push(`<div class="l">Add the room’s depth and the sky outside for the full daylight calculation.</div>`);
    if (lc.direct != null) L.push(`<div class="l">Direct sun on the window <b>${nf(lc.direct, 0)} kWh/m² a year</b> <span class="muted">(Milan, after what blocks it)</span></div>`);
    if (lc.ob && lc.ob.measured) L.push(`<div class="l muted">Sky measured with the camera: rooftops ${nf(lc.ob.el, 0)}° above eye level.</div>`);
    return L.join('') || 'Fill in the room, its windows and the view to see the daylight calculation.';
  }
  function privCalcHtml(sc) {
    if (!sc.pv) return '';
    const pv = sc.pv, H = pv.H, a = cur.answers, L = [];
    if (!H.known) L.push('<div class="l">Who lives here is empty, so one person is counted: rooms and doors score full marks (4 + 4).</div>');
    else if (H.people === 1) L.push('<div class="l">Lives alone: rooms and doors score full marks (4 + 4).</div>');
    else if (H.known) {
      L.push(`<div class="l">This household needs <b>${H.minRooms} rooms</b> (Eurostat).${pv.ps1 != null ? ` The home has <b>${Math.floor(num(a.ROOMS))}</b>: <b>${pv.ps1} of 4</b>${pv.roomDiff < 0 ? ', overcrowded by the EU rule' : ''}.` : ' Count the rooms.'}</div>`);
      if (pv.ps2 != null) L.push(`<div class="l">Doors between the people living here: <b>${pv.ps2} of 4</b>.</div>`);
    } else L.push('<div class="l">Add who lives here (step 1) to compare the rooms with the minimum.</div>');
    if (pv.ps3 != null) L.push(`<div class="l">Facing building ${nf(pv.dist, 0)} m away: <b>${pv.ps3} of 4</b> <span class="muted">(21 m or more scores 4, 10–21 m scores 2${a.OFROST === 'yes' ? ', one band up for frosted or sheer' : ''})</span>.</div>`);
    return L.join('');
  }
  function crCalcHtml(sc) {
    const s = sane(cur), r = sc.rf, L = [], sa = num(s.seatArea), st = num(s.seats);
    if (sa && st) L.push(`<div class="l">${nf(sa / st, 2)} m² per seat.</div>`);
    if (r) {
      const share = '<span class="muted">(half or more scores 4, a quarter to half scores 2)</span>';
      if (r.s2 != null) L.push(`<div class="l">Back covered at ${nf(r.s2 * 100, 0)}% of seats: <b>${r.cr2} of 4</b> ${share}</div>`);
      if (r.cr3 != null) L.push(`<div class="l">Table gap ${nf(num(cur.answers.CR3G), 2)} m: <b>${r.cr3} of 4</b> <span class="muted">(1.5 m or more scores 4, 1.2–1.5 m scores 2)</span></div>`);
      if (r.cr4 != null) L.push(`<div class="l">Narrowest aisle ${nf(num(cur.answers.CR4W), 2)} m: <b>${r.cr4} of 4</b> <span class="muted">(1.2 m or more scores 4, 1.0–1.2 m scores 2)</span></div>`);
      if (r.s5 != null) L.push(`<div class="l">Away from the door and queue at ${nf(r.s5 * 100, 0)}% of seats: <b>${r.cr5} of 4</b> ${share}</div>`);
    }
    if (!st && (cur.answers.CR2N || cur.answers.CR5N)) L.push('<div class="l">Enter the number of seats to work out the shares.</div>');
    return L.join('');
  }
  function spaceCalcHtml(sc) {
    if (!sc.f1) return '';
    const f = sc.f1, Lm = f.L;
    // engine rules read "3 people, habitable rooms (Art. 2)": show the article next to the decree instead
    const m = /^(.*) \((Art\. \d+)\)$/.exec(Lm.rule) || [null, Lm.rule, ''];
    const what = esc(m[1]), src = `DM 5 July 1975${m[2] ? ', ' + m[2] : ''}`;
    if (!Lm.area) return `Legal minimum: <b>${Lm.min} m²</b> for ${what} <span class="muted">(${src})</span>. Enter the ${Lm.basis === 'habitable' ? 'habitable' : Lm.basis === 'bedroom' ? 'room’s' : 'total'} area${Lm.basis === 'bedroom' ? ' in step 2' : ''}.`;
    return `<div class="l">Legal minimum <b>${Lm.min} m²</b> for ${what} <span class="muted">(${src})</span>. This space: <b>${nf(Lm.area, 1)} m²</b>, which is <b>${nfx(f.ratio, 2)}×</b> the minimum${f.ratio < 1 ? ', below the legal minimum' : ''}.</div>`;
  }
  function nearbyHtml() {
    const nb = cur.meta.nearby; if (!nb) return '';
    const row = (label, x, max) => `<li><span>${label}${x ? `: ${esc(x.name)}` : ''}</span><span>${x ? `about ${nf(Math.max(1, Math.round(x.min)), 0)} min` : `none within ${max} min`}</span></li>`;
    return `<div class="panel"><ul class="nearby">${row('Park', nb.park, 20)}${row('Food shop', nb.food, 10)}${row('Pharmacy', nb.pharmacy, 10)}${row('Transport stop', nb.transport, 10)}</ul>
      <p class="small muted" style="margin:8px 0 0">Walking times are straight-line distance plus 25% for streets, at 4.8 km/h. Change any answer below if it looks wrong.</p></div>`;
  }

  // ---------- RESULT ----------
  function renderResult() {
    const sc = score(cur), P = sc.P, bad = badInputs(cur);
    curStep = 'result';
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">${esc(cur.name || cur.code)}</div><button class="iconbtn" type="button" data-act="edit" aria-label="Edit the answers">${IC.edit}</button>`);
    const missing = PK.filter(k => sc.res[k] == null);
    const pbar = k => {
      const v = sc.res[k], d = sc.detail[k], measured = sc.pillars[k].filter(([c]) => isMeasured(c)).length;
      return `<button class="pbar" type="button" data-goto="${pillarStep[k]}" style="--k:var(--c-${k});--t:var(--t-${k})"><span class="top"><span>${pname(cur, k)}</span><b>${v == null ? '<small>needs more answers</small>' : v + '<small> of 20</small>'}</b></span>
        <span class="track"><i style="width:${(v || 0) * 5}%"></i></span><span class="note" style="display:block">${d.n} input${d.n === 1 ? '' : 's'}${measured ? `, ${measured} measured` : ''}${v == null ? '. Needs at least 3.' : ''}</span></button>`;
    };
    const flags = sc.flags.map(f => `<div class="flag ${f.kind}">${f.kind === 'law' ? IC.warn : f.kind === 'note' ? IC.info : IC.redo}<span>${esc(f.text)}</span></div>`).join('');
    const fixes = sc.fixes.map(f => `<div class="fix" style="--k:var(--c-${f.pillar})"><span class="bar"></span><span><b>${esc(f.title)}</b><span class="m"><span class="tag">${esc(f.cost)}</span><span class="tag">about +${f.pts} point${f.pts === 1 ? '' : 's'} in ${pname(cur, f.pillar)}</span></span></span></div>`).join('');
    $('#main').innerHTML = `
      <section class="result-top" aria-label="Score">
        ${bloomBlock(sc, 210, { label: sc.complete ? 'out of 100' : 'so far' })}
        <div class="band">${sc.complete ? `${esc(sc.band)}` : 'Not finished yet'}</div>
        ${sc.sentence ? `<p class="sentence">“${esc(sc.sentence)}”</p>` : ''}
        <div class="meta">Indicative score, method ${E.METHOD_VERSION}. ${esc(TYPE_TXT[cur.type])}${cur.area ? ', ' + esc(cur.area) : ''}, ${dateFmt(cur.updated)}.</div>
      </section>
      ${bad.length ? `<div class="flag law">${IC.warn}<span>${bad.length === 1 ? 'One number' : bad.length + ' numbers'} can’t be right, so ${bad.length === 1 ? 'it isn’t' : 'they aren’t'} counted: ${bad.map(b => `${esc(b.label)} “${esc(b.raw)}”`).join(', ')}. <button class="linkbtn" type="button" data-goto="${bad[0].step}">Fix ${bad.length === 1 ? 'it' : 'them'}</button></span></div>` : ''}
      ${P === 'home' && !E.household(cur).known ? `<div class="flag check">${IC.info}<span>Who lives here is empty, so the score counts one person living alone. That can raise Privacy and Flexibility. <button class="linkbtn" type="button" data-goto="who">Fill it in</button></span></div>` : ''}
      ${missing.length ? `<div class="flag check">${IC.info}<span>${missing.map(k => pname(cur, k)).join(', ')} ${missing.length === 1 ? 'needs' : 'need'} at least 3 answers before the total counts. Tap a pillar below to fill it in.</span></div>` : ''}
      <h2 class="h2">The five pillars</h2>
      <div class="panel" style="padding:4px 16px">${PK.map(pbar).join('')}</div>
      ${flags ? `<h2 class="h2">Worth knowing</h2>${flags}` : ''}
      ${fixes ? `<h2 class="h2">Fixes to try</h2><p class="small muted" style="margin-top:-4px">Cheapest first. Points are estimates.</p><div class="panel" style="padding:2px 16px">${fixes}</div>` : ''}
      <h2 class="h2">How it was worked out</h2>
      <details class="how"><summary>The calculations</summary>
        <div class="calc" style="background:#fff">${lightCalcHtml(sc)}</div>
        ${P === 'home' ? `<div class="calc" style="background:#fff">${spaceCalcHtml(sc) || 'No area yet.'}</div><div class="calc" style="background:#fff">${privCalcHtml(sc)}</div>` : `<div class="calc" style="background:#fff">${crCalcHtml(sc) || 'No refuge measurements yet.'}</div>`}
      </details>
      <details class="how"><summary>Every input and its points</summary>${breakdownHtml(sc)}</details>
      <div class="field" style="margin-top:14px"><label for="f-notes">Notes for the test</label><div class="inwrap"><textarea id="f-notes" name="notes" data-bind="notes" autocomplete="off" placeholder="Anything that felt wrong or surprising…">${esc(cur.notes || '')}</textarea></div></div>
      <div class="grid2" style="margin-top:6px">
        <button class="btn quiet" type="button" data-act="edit">${IC.edit}Edit answers</button>
        <button class="btn quiet" type="button" data-act="export-one">${IC.down}Save file</button>
        <button class="btn quiet" type="button" data-act="debug">${IC.copy}Copy report</button>
        <button class="btn danger" type="button" data-act="delete">${IC.trash}Delete</button>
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
    L1: 'Daylight factor', L2: 'Direct sun', CL1: 'Daylight factor', CL2: 'Direct sun', F1: 'Floor area against the legal minimum',
    PS1: 'Rooms for the household', PS2: 'Doors between people', PS3: 'Distance to the facing building', CR1: 'Floor area per seat',
    CR2: 'Seats with the back covered', CR3: 'Gap between tables', CR4: 'Narrowest aisle', CR5: 'Seats away from door and queue',
  };
  function breakdownHtml(sc) {
    const all = [].concat(...PK.map(k => E.Q[sc.P][k]));
    const label = c => CALC_LABEL[c] || (all.find(q => q[0] === c) || [, c])[1];
    let h = '<table class="breakdown"><tbody>';
    for (const k of PK) {
      h += `<tr class="head" style="--k:var(--c-${k});--t:var(--t-${k})"><td>${pname(cur, k)}</td><td class="p">${sc.res[k] == null ? '–' : sc.res[k] + ' / 20'}</td></tr>`;
      for (const [c, p, m] of sc.pillars[k]) {
        const mapped = cur.meta.mapFilled && cur.meta.mapFilled[c] != null && String(cur.meta.mapFilled[c]) === String(cur.answers[c]);
        h += `<tr><td>${esc(label(c))}${isMeasured(c) ? '<span class="tag measured">Measured</span>' : mapped ? '<span class="tag map">Map</span>' : ''}</td><td class="p">${p} / ${m}</td></tr>`;
      }
      if (!sc.pillars[k].length) h += '<tr><td class="muted">Nothing answered yet</td><td></td></tr>';
    }
    h += '</tbody></table>';
    const rep = [...sc.replaced];
    if (rep.length) h += `<p class="small muted">Check questions recorded but not scored, because a measurement replaces them: ${rep.join(', ')}.</p>`;
    return h;
  }

  // ---------- ABOUT / SETTINGS ----------
  function renderAbout() {
    setTop(`<button class="iconbtn" type="button" data-act="home" aria-label="Back to your spaces">${IC.back}</button><div class="grow where">Settings and help</div>`);
    const st = E.selfTest();
    $('#main').innerHTML = `
      <h1 class="h1">Settings and help</h1>
      <h2 class="h2">How the score works</h2>
      <div class="how"><p>Five pillars, each out of 20: <b>Light</b>, <b>Quiet</b>, <b>Privacy</b>, <b>Flexibility</b> and <b>Connection</b> (for cafés: Sound and Refuge instead of Quiet and Privacy). A pillar counts once it has at least 3 inputs. Bands: 85 and over Exceptional, 70 Good, 50 Fair, below 50 Poor.</p>
        <p>Daylight uses the BRE average daylight factor and Milan sun data (PVGIS). Space uses the Italian legal minimums (DM 5 July 1975) and the EU (Eurostat) room rule. Quiet uses the WHO noise guidelines.</p></div>
      <h2 class="h2">Microphone</h2>
      <div class="panel"><p class="sub" style="margin-bottom:10px">Phone microphones differ by several decibels. Calibrate once: put this phone next to a sound meter (or a sound-meter app you trust) and adjust until the two read the same.</p>
        <div class="row between"><span>Offset <b class="tnum">${nf(settings.micOffset, 0)} dB</b></span><span class="tag ${settings.micCalibrated ? 'done' : 'warn'}">${settings.micCalibrated ? 'Calibrated' : 'Not calibrated'}</span></div>
        <button class="btn quiet block" type="button" data-act="calibrate" style="margin-top:12px">${IC.mic}Calibrate the microphone</button></div>
      <h2 class="h2">Check the engine</h2>
      <div class="panel"><p class="sub" style="margin:0 0 10px">The worked example from the method should score 54, Fair.</p>
        <div class="${st.ok ? 'ok' : 'bad'}" style="font-weight:700">${st.ok ? `Passed: ${st.score.total}, ${st.score.band}. “${esc(st.score.sentence)}”` : 'Failed: ' + esc(st.errors.join('; '))}</div>
        <button class="btn quiet block" type="button" data-act="example" style="margin-top:12px">Open the worked example</button></div>
      <h2 class="h2">Your data</h2>
      <div class="panel"><p class="sub">Saved in this browser on this phone only. Save a file now and then so nothing is lost.</p>
        <div class="grid2"><button class="btn quiet" type="button" data-act="export-json">${IC.down}All, as JSON</button><button class="btn quiet" type="button" data-act="export-csv">${IC.down}All, as CSV</button></div>
        <label class="btn quiet block" style="margin-top:10px" for="importFile">Import a JSON file</label><input id="importFile" type="file" accept="application/json,.json" class="sr">
        <button class="btn danger block" type="button" data-act="wipe" style="margin-top:10px">${IC.trash}Delete everything</button></div>
      <p class="small muted">JEAME Index app ${APP_VERSION}, method ${E.METHOD_VERSION}. Map data © OpenStreetMap contributors. Weather by Open-Meteo.</p>`;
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
    if (!SN.SoundMeter.supported()) { toast('This browser can’t use the microphone. Type a reading from another app instead.', 4200); return; }
    const titles = { day: 'Day sound', night: 'Night sound', cafe: 'Sound at a busy time', calibrate: 'Calibrate the microphone' };
    const how = {
      day: 'Put the phone face up on a table in the main room. Everyone stays silent for 30 seconds.',
      night: 'Put the phone near the bed, on charge, screen up. Keep this page open: the screen stays on but you can turn it face down.',
      cafe: 'Put the phone on a typical table at the busiest time and carry on as normal for 30 seconds.',
      calibrate: 'Hold this phone next to a sound meter you trust. Play steady noise (a fan or a tap) and adjust until both read the same.',
    };
    let nightLen = cur && cur.answers.NMODE === 'short' ? 'short' : 'full';
    const meter = new SN.SoundMeter({ offset: settings.micOffset });
    let release = () => {}, running = false, doneAt = null, interrupted = false;
    const body = openSheet(titles[mode], `
      <p class="small" style="margin:0 0 6px">${how[mode]}</p>
      ${mode === 'night' ? `<div class="chips" role="group" aria-label="Length" id="nLen" style="margin:8px 0 4px"><button type="button" class="chip" data-len="full" aria-pressed="${nightLen === 'full'}">Whole night</button><button type="button" class="chip" data-len="short" aria-pressed="${nightLen === 'short'}">10 minutes</button></div>` : ''}
      <div class="meter" aria-live="off"><span class="n" id="mNow">–</span> <span class="u">dB(A) now</span></div>
      <div class="mtrack"><i id="mPin" style="left:0%"></i></div><div class="mscale"><span>20</span><span>40</span><span>60</span><span>80</span><span>100</span></div>
      <div class="stats"><div><b id="mAvg">–</b><span>Average</span></div><div><b id="mMax">–</b><span>Loudest</span></div><div><b id="mThird">–</b><span id="mThirdL">${mode === 'night' ? 'Above 45 dB' : 'Time'}</span></div></div>
      ${mode === 'calibrate' ? `<div class="row between" style="margin:4px 0 12px"><button class="btn quiet sm" type="button" data-cal="-5">−5</button><button class="btn quiet sm" type="button" data-cal="-1">−1</button><span class="tnum">Offset <b id="calOff">${nf(meter.offset, 0)}</b></span><button class="btn quiet sm" type="button" data-cal="1">+1</button><button class="btn quiet sm" type="button" data-cal="5">+5</button></div>` : ''}
      <p class="small muted" id="mMsg" role="status">${settings.micCalibrated || mode === 'calibrate' ? 'Readings are indicative.' : 'Not calibrated yet, so the reading may be several decibels off. You can calibrate in Settings.'}</p>
      <div class="grid2" style="margin-top:8px"><button class="btn primary" type="button" id="mGo">${IC.mic}Start</button><button class="btn blue" type="button" id="mUse" disabled>${mode === 'calibrate' ? 'Save the offset' : 'Use the reading'}</button></div>`,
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
      if (mode === 'night') els.msg.textContent = `Measuring for ${fmtT(m.elapsed)}${lim ? ' of 10:00' : ''}.${interrupted ? ' The screen went off for a while, so part of the night may be missing.' : ''}`;
      else if (lim) els.msg.textContent = `Measuring… ${Math.max(0, Math.ceil(lim - m.elapsed))} s left.`;
      if (lim && m.elapsed >= lim) finish();
    };
    function finish() {
      if (!running) return; running = false; doneAt = Date.now();
      const avg = meter.laeq; meter.stop(); release();
      els.go.innerHTML = IC.redo + 'Measure again'; els.go.classList.remove('primary'); els.go.classList.add('quiet');
      if (mode === 'calibrate') { els.use.disabled = false; els.msg.textContent = 'Stopped. Save the offset when the two meters agreed.'; return; }
      if (avg == null) { els.msg.textContent = 'No sound came through. Check the microphone permission and try again.'; return; }
      els.use.disabled = false;
      let v = Math.round(avg * 10) / 10; if (mode !== 'cafe' && v < 30) v = 30;
      els.use.textContent = `Use ${nf(v)} dB(A)` + (mode === 'night' && nightLen === 'full' ? `, ${meter.peaks} peaks` : '');
      els.use.dataset.v = v;
      els.msg.textContent = (mode !== 'cafe' && avg < 30 ? 'Below 30 dB, which most phones can’t measure, so it is saved as 30. ' : '') + 'Done.';
    }
    async function start() {
      try {
        els.go.disabled = true; els.msg.textContent = 'Asking for the microphone…';
        meter.offset = settings.micOffset;
        await meter.start();
        running = true; interrupted = false; els.go.disabled = false; els.use.disabled = mode !== 'calibrate';
        els.go.innerHTML = 'Stop'; els.go.classList.add('primary'); els.go.classList.remove('quiet');
        els.msg.textContent = 'Listening…';
        if (mode === 'night') { lim = nightLen === 'short' ? 600 : null; release = await SN.keepAwake(); }
      } catch (e) {
        els.go.disabled = false;
        els.msg.textContent = e && e.name === 'NotAllowedError' ? (mode === 'calibrate' ? 'Microphone access was not allowed. Allow it in the browser settings, then try again.' : 'Microphone access was not allowed. Allow it in the browser settings, or close this and type a reading from another app.') : 'Could not start the microphone: ' + (e && e.message ? e.message : e);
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

  // ---------- Tool: compass ----------
  function openCompass() {
    let unsub = () => {}, heads = [], gotHeading = false, lastBeta = null;
    const body = openSheet('Which way the window faces', `
      <p class="small" style="margin:0 0 6px">Stand at the main window looking straight out. Hold the phone flat, screen up, with its top edge pointing out of the window.</p>
      <div class="dial">${dialSvg()}</div>
      <div class="meter" style="padding-top:0"><span class="n" id="cDeg" style="font-size:48px">–</span><div class="u" id="cDir">Start the compass</div></div>
      <p class="small muted" id="cMsg" role="status">Keep the phone away from metal and speakers. If the reading jumps, move it in a figure of eight once.</p>
      <div class="grid2"><button class="btn primary" type="button" id="cGo">${IC.compass}Start</button><button class="btn blue" type="button" id="cUse" disabled>Use this direction</button></div>`,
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
          els.msg.textContent = lastBeta != null && Math.abs(lastBeta) > 35 ? 'Hold the phone flatter for a steady reading.' : 'Hold steady for two seconds, then use the direction.';
        });
        setTimeout(() => { if (!gotHeading) { els.msg.textContent = 'This phone isn’t giving a compass direction here. Close this and pick the direction by hand.'; els.go.disabled = false; els.go.textContent = 'Try again'; } }, 3500);
      } catch (e) { els.msg.textContent = (e && e.message ? e.message : 'The compass is not available.') + ' Pick the direction by hand instead.'; }
    });
    els.use.addEventListener('click', () => {
      const h = SN.circularMean(heads);
      cur.dirDeg = Math.round(h) % 360; cur.dir = SN.sectorOf(h); cur.dirMeasured = true;
      touch(); closeSheet(); rerenderStep(); toast(`Saved: ${DIRS[cur.dir]}, ${cur.dirDeg}°.`);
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
    const body = openSheet('The sky outside', `
      <p class="small" style="margin:0 0 6px">Stand in the middle of the window. Hold the phone upright and tilt it until the white line touches the tops of the buildings or trees opposite.</p>
      <div class="cam"><video id="sVid" playsinline muted></video><div class="hl"></div><div class="ang" id="sAng">–</div><div class="nocam" id="sNo">Tap Start to open the camera.</div></div>
      <p class="small muted" id="sMsg" role="status">Trees count as blocking the sky.</p>
      <div class="grid2"><button class="btn primary" type="button" id="sGo">${IC.sky}Start</button><button class="btn blue" type="button" id="sUse" disabled>Use this angle</button></div>`,
      () => { stopCam(); unsub(); });
    const els = { vid: $('#sVid', body), ang: $('#sAng', body), no: $('#sNo', body), msg: $('#sMsg', body), go: $('#sGo', body), use: $('#sUse', body) };
    els.go.addEventListener('click', async () => {
      els.go.disabled = true;
      try { await SN.requestOrientation(); }
      catch (e) { els.msg.textContent = 'This needs a phone with motion sensors. Close this and count fists instead.'; els.go.disabled = false; return; }
      unsub = SN.watchOrientation(e => {
        if (e.beta == null) return;
        got = true;
        const el = Math.max(0, Math.min(90, e.beta - 90));
        els_.push(el); if (els_.length > 10) els_.shift();
        const avg = els_.reduce((a, b) => a + b, 0) / els_.length;
        els.ang.textContent = `${Math.round(avg)}°, ${OBST_TXT[E.bandFromElevation(avg)]}`;
        els.use.disabled = false; els.use.textContent = `Use ${Math.round(avg)}°`;
        if (e.gamma != null && Math.abs(e.gamma) > 25 && e.beta > 45) els.msg.textContent = 'Keep the phone upright, not tilted sideways.';
        else if (e.beta < 70) els.msg.textContent = 'Hold the phone upright, camera facing out of the window.';
        else els.msg.textContent = 'Line up the rooftops, then hold still for a second.';
      });
      try { stopCam = await SN.startCamera(els.vid); els.no.classList.add('hidden'); }
      catch (e) { els.no.textContent = 'The camera didn’t open. You can still aim along the top edge of the phone.'; }
      setTimeout(() => { if (!got) { els.msg.textContent = 'No tilt reading from this device. Close this and count fists instead.'; els.go.disabled = false; } }, 3000);
    });
    els.use.addEventListener('click', () => {
      const avg = els_.reduce((a, b) => a + b, 0) / els_.length;
      cur.skyEl = Math.round(avg); cur.obst = E.bandFromElevation(cur.skyEl);
      touch(); closeSheet(); rerenderStep(); toast(`Saved: rooftops ${cur.skyEl}° up, ${OBST_TXT[cur.obst].toLowerCase()}.`);
    });
  }

  // ---------- Tool: distance on the map ----------
  async function openMap() {
    let map = null, pts = [], layer = null;
    const body = openSheet('Distance to the building opposite', `
      <p class="small" style="margin:0 0 6px">Zoom in on your building. Tap the façade outside the main window, then the nearest wall straight across.</p>
      <div class="mapbox" id="mBox" role="application" aria-label="Map"></div>
      <div class="row between"><span id="mRes" class="tnum" role="status">Tap your window first.</span><button class="linkbtn" type="button" id="mLoc">${'Go to my location'}</button></div>
      <div class="grid2" style="margin-top:10px"><button class="btn quiet" type="button" id="mReset">Start again</button><button class="btn blue" type="button" id="mUse" disabled>Use the distance</button></div>`,
      () => { if (map) { map.remove(); map = null; } });
    const res = $('#mRes', body), use = $('#mUse', body);
    let L;
    try { L = await SN.loadLeaflet(); } catch (e) { res.textContent = e.message + ' Type the distance instead.'; return; }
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
        res.innerHTML = `<b>${nf(d, 0)} m</b> apart${d > 30 ? ' (saved as 30: nothing within 30 m)' : ''}`;
        use.disabled = false; use.dataset.v = String(Math.min(30, Math.round(d)));
      } else { res.textContent = pts.length ? 'Now tap the wall opposite.' : 'Tap your window first.'; use.disabled = true; }
    };
    map.on('click', e => { if (pts.length >= 2) pts = []; pts.push(e.latlng); draw(); });
    $('#mReset', body).addEventListener('click', () => { pts = []; draw(); });
    use.addEventListener('click', () => { cur.answers.ODIST = use.dataset.v; cur.meta.odistFromMap = true; touch(); closeSheet(); rerenderStep(); toast(`Saved: ${use.dataset.v} m.`); });
  }

  // ---------- Tool: weather ----------
  // Lookups take a while, and people move on meanwhile. The answer goes to the space it was asked for, and the
  // screen is only redrawn if that same step is still showing.
  function saveLater(s) { s.updated = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(persist, 250); }
  function stillOn(s, step) { return cur === s && curStep === step && location.hash.endsWith('/' + step); }
  async function checkWeather(which, btn) {
    const s = cur, step = curStep, old = btn.textContent; btn.disabled = true; btn.textContent = 'Checking the weather…';
    try {
      const loc = await SN.getLocation(); const w = await SN.weatherNow(loc);
      const prev = s.answers[which];
      s.answers[which] = w.kind === 'rain' ? 'rain' : w.kind === 'wind' ? 'wind' : (prev === 'dry-open' ? 'dry-open' : 'dry-closed');
      s.meta.weather = Object.assign({}, s.meta.weather, { [which]: { kind: w.kind, wind: w.wind, time: w.time } });
      saveLater(s);
      if (!stillOn(s, step)) return;
      rerenderStep();
      toast(w.kind === 'rain' ? 'It’s raining. Better to measure on a dry day.' : w.kind === 'wind' ? `Windy (${nf(w.wind, 0)} km/h). Better to measure on a calmer day.` : `Dry, wind ${nf(w.wind, 0)} km/h. Choose windows open or closed.`, 4200);
    } catch (e) {
      btn.disabled = false; btn.textContent = old;
      if (stillOn(s, step)) toast(e && e.name !== 'TypeError' && e.message ? e.message : 'Could not check the weather.', 4200);
    }
  }

  // ---------- Tool: nearby ----------
  async function lookupNearby(btn) {
    const s = cur, step = curStep, sub = btn.querySelector('.tx span'), old = sub.textContent; btn.disabled = true;
    try {
      sub.textContent = 'Finding your location…';
      const loc = await SN.getLocation();
      sub.textContent = 'Asking OpenStreetMap, this can take up to a minute…';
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
      if (!stillOn(s, step)) { toast(`Nearby places saved for “${s.name || s.code}”.`, 3600); if (cur === s) live(); return; }
      rerenderStep();
      toast(filled.length ? 'Filled in from the map. Check the answers below.' : 'Done. Use the list to answer the questions below.', 3600);
    } catch (e) {
      btn.disabled = false; sub.textContent = old;
      if (stillOn(s, step)) toast(e && e.name !== 'TypeError' && e.message ? e.message : 'Could not look up what’s nearby.', 4200);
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
      const notOurs = /\.csv$/i.test(file.name) ? 'That’s the CSV file, which is for spreadsheets. Import the JSON file instead.' : 'That isn’t a JEAME Index file. Choose a .json file saved from this app.';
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
        toast(added || updated ? `Imported: ${parts.join(', ')}.` : same ? 'Nothing new: everything in this file is already here.' : 'Nothing to import in this file.', 3600); go('#/');
      } catch (e) { toast('Something in that file couldn’t be read, so nothing was imported.', 4200); }
    };
    fr.onerror = () => toast('That file couldn’t be opened.', 4200);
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
    'win.w': { lo: 0.2, hi: 8, min: 0, gt: true, max: 30, u: 'm', cm: true, usual: 'windows are usually 0.4–3 m wide' },
    'win.h': { lo: 0.2, hi: 5, min: 0, gt: true, max: 20, u: 'm', cm: true, usual: 'windows are usually 0.5–3 m tall' },
    'win.s': { lo: 0, hi: 3, min: 0, max: 20, u: 'm', cm: true, usual: 'usually 0–1.2 m off the floor' },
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
    if (v == null) return { msg: 'That isn’t a number, so it isn’t counted.', counted: false };
    if (!R) return null;
    const u = R.u ? ' ' + R.u : '';
    let fix = null;
    if (R.cm && R.hi != null && v > R.hi && v / 100 >= R.lo && v / 100 <= R.hi) fix = Math.round(v) / 100;
    if (!usable(R, v)) {
      if (R.gt ? v <= R.min : v < R.min) return { msg: R.min > 0 && !R.gt ? `It has to be at least ${nf(R.min, 2)}${u}, so it isn’t counted.` : R.gt ? 'It has to be more than 0, so it isn’t counted.' : 'It can’t be negative, so it isn’t counted.', counted: false };
      return { msg: `${nf(v, 2)}${u} can’t be right, so it isn’t counted.`, counted: false, fix };
    }
    if (R.int && Math.round(v) !== v) return { msg: 'Use a whole number.', counted: true };
    if (R.ofSeats) { const st = num(s.seats); if (st && v > st) return { msg: `That’s more than the ${nf(st, 0)} seats.`, counted: true }; }
    if (R.lo != null && (v < R.lo || v > R.hi)) return { msg: R.usual ? `Check this: ${R.usual}.` : `Check this: ${nf(v, 2)}${u} looks unusual.`, counted: true, fix };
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
        if (jj) { j = Object.assign({}, jj, { msg: `${name}: ${jj.msg.replace(/^Check this: /, '').replace(/^[A-Z](?=[a-z’])/, c => c.toLowerCase())}` }); fixPath = `windows.${m[1]}.${k}`; break; }
      }
    }
    if (el) {
      el.innerHTML = j ? esc(j.msg) + (j.fix != null ? ` Typed in centimetres? <button class="linkbtn" type="button" data-act="fixcm" data-path="${fixPath}" data-v="${j.fix}">Use ${nfx(j.fix, 2)} m</button>` : '') : '';
      el.hidden = !j;
    }
    const inp = $(`[data-bind="${path}"]`); if (inp) inp.setAttribute('aria-invalid', j ? 'true' : 'false');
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
        touch(); checkRange(p, v); live(); toast(`Changed to ${nfx(Number(v), 2)} m.`); break;
      }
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
      case 'debug': copyText(debugReport(cur)).then(ok => toast(ok ? 'Report copied. Paste it into a message to Claude.' : 'Could not copy. Use Save file instead.')); break;
      case 'delete': confirmSheet('Delete this space?', `“${esc(cur.name || cur.code)}” and all its answers will be removed from this phone. This can’t be undone.`, 'Delete', () => {
        spaces = spaces.filter(s => s.id !== cur.id); persist(); toast('Deleted.'); go('#/');
      }); break;
      case 'wipe': if (!spaces.length) { toast('There’s nothing to delete.'); break; } confirmSheet('Delete everything?', `All ${spaces.length} space${spaces.length === 1 ? '' : 's'} on this phone will be removed. Save a file first if you want to keep them. This can’t be undone.`, 'Delete everything', () => {
        spaces = []; persist(); toast('Everything deleted.'); go('#/');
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
