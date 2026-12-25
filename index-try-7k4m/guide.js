/* JEAME Index: Jeame, the guide.
   The drawing is Cem's own character rig (person.js, kept unchanged).
   This file only decides what Jeame does and says. House rules: solid ink, no face, no outline,
   12 drawings a second, never teleports, shows one thing at a time, calm voice.
   Nothing here goes online or stores anything. */
(function (root) {
  'use strict';
  const J = root.JeamePerson, FPS = 12, TALL = 590;   // TALL: rig units from the ground to the top of the head
  const cl = k => Math.max(0, Math.min(1, k)), S = Math.sin;

  // ---------- What Jeame does. t = clock, u = seconds since the act began ----------
  const ACTS = {
    idle: t => ({ lean: 0.03 * S(t * 1.1), ha: 0.08 * S(t * 0.9), hs: 4 * S(t * 0.7) }),
    wave: t => ({ fa: 1, fh: [70 + 34 * S(t * 7), 128], ha: 0.1, lean: -0.03 }),
    think: t => ({ fa: 1, fh: [-20, 58], bh: [62, -108], ha: 0.2 + 0.1 * S(t * 1.6), lean: 0.04 * S(t * 1.3), hs: -8, hip: 288, ff: [62, 0], hx: 4 }),
    listen: t => ({ fa: 1, fh: [-26, 82], ha: 0.3 + 0.05 * S(t * 1.2), lean: 0.12, hx: 8, bh: [-10, -190] }),
    fist: t => ({ fa: 1, fh: [192, 24 + 34 * cl(0.5 + 0.7 * S(t * 1.2))], ha: -0.12, lean: -0.03 }),   // arm out, one fist after the other up the sky
    point: t => ({ fa: 1, fh: [168, 52 + 7 * S(t * 2.4)], ha: -0.05, lean: 0.05 }),
    reach: t => ({ fa: 1, fh: [34 + 6 * S(t * 2), 190], ha: -0.35, lean: -0.05, hip: 294 }),
    film: t => ({ fa: 1, fh: [112 + 26 * S(t * 1.1), 22], bh: [104, -20], ha: 0.02, lean: 0.03 }),   // both hands forward, holding a phone, panning
    stretch: t => ({ fa: 1, fh: [150 + 20 * S(t * 1.5), 70 + 26 * S(t * 1.5)], bh: [-160, 60 - 20 * S(t * 1.5)], ha: -0.1 }),
    jump: (t, u) => { const k = Math.max(0, S(Math.min(u, 1.3) / 0.65 * Math.PI)); return { hip: 292 + 60 * k, ff: [62 + 20 * k, 60 * k], fb: [-52 - 20 * k, 60 * k], fa: 1, fh: [70 + 30 * S(t * 8), 140], bh: [-120, 60 * k - 60], nd: 0.2 * k }; },
    stroll: t => J.stroll(t * 170, 64, 1),
  };
  const poseOf = (name, t, u) => Object.assign({}, J.REST, (ACTS[name] || ACTS.idle)(t, u == null ? 9 : u));

  // one performance: acts blend into each other, the same time always gives the same drawing
  function performer(first) {
    let now = first || 'idle', was = now, t0 = -9;
    return {
      get act() { return now; },
      to(name, t) { if (!ACTS[name] || name === now) return; was = now; now = name; t0 = t; },
      pose(t) { const k = cl((t - t0) / 0.45), p = poseOf(now, t, Math.max(0, t - t0)); return k >= 1 ? p : J.mix(poseOf(was, t), p, J.E.io(k)); },
    };
  }

  // draw at (x, y) = the ground under Jeame, px pixels tall. The drawing changes 12 times a second, the place may move smoothly.
  function sprite() {
    const Q = 0.5; let key = '', D = null;
    return function (g, x, y, px, pose, t, dir, color) {
      const f = Math.floor(t * FPS), k = f + '|' + dir;
      if (k !== key || !D) { key = k; D = J.dabs(pose, f / FPS, { dir, scale: Q, pen: Math.min(24, Math.max(15, 1500 / px)), redraw: 6 }); }
      const s = px / (TALL * Q);
      g.fillStyle = color || '#0A0A0A'; g.beginPath();
      for (const [a, b, r] of D) { const X = x + a * s, Y = y + b * s, r1 = r * s; g.moveTo(X + r1, Y); g.arc(X, Y, r1, 0, 6.2832); }
      g.fill();
    };
  }

  const still = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function fit(cv) {
    const dpr = Math.min(2, root.devicePixelRatio || 1), w = cv.clientWidth || 80, h = cv.clientHeight || 88;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h };
  }
  // runs draw(t) 12 times a second while the canvas is on the page and awake; rests after a while to spare the battery
  function loop(cv, draw, rest = 9) {
    const t0 = performance.now(); let wake = 0, timer = 0;
    const clock = () => (performance.now() - t0) / 1000 + 2;
    function tick() { timer = 0; if (!cv.isConnected) return; const t = clock(); draw(t); if (!still() && t < wake) timer = setTimeout(tick, 1000 / FPS); }
    const api = { clock, wake() { wake = clock() + rest; if (!timer) timer = setTimeout(tick, 0); } };
    api.wake(); return api;
  }

  // Jeame on a small canvas. opt: act, tall (px), at (0..1 across), dir, enter (walks in from the left)
  function stand(cv, opt) {
    const o = Object.assign({ act: 'idle', tall: 0, at: 0.42, dir: 1, enter: false }, opt), who = performer(o.enter ? 'stroll' : o.act), paint = sprite();
    const L = loop(cv, t => {
      const { g, w, h } = fit(cv), px = o.tall || (h - 6) * 0.84, y = h - 4, u = px / TALL, goal = w * o.at;
      if (!o.enter || still()) { if (o.enter) who.to(o.act, t - 9); paint(g, goal, y, px, q => who.pose(q), t, o.dir); return; }
      // walk in: the feet stay on the ground because the steps follow the distance
      const D = (goal + px * 0.4) / u, v = 230, place = q => Math.min(D, Math.max(0, (q - 2) * v)), d = place(t), left = D - d;
      const walk = q => { const e = place(q), k = cl((D - e) / 60); return J.mix(poseOf(o.act, q), Object.assign({}, J.REST, J.stroll(e, 64, 1)), k); };
      paint(g, goal - left * u, y, px, walk, t, o.dir);
    }, o.enter ? 14 : 9);
    return { act(name) { o.act = name; who.to(name, L.clock()); L.wake(); }, wake: L.wake };
  }

  // ---------- On a picture: which corners to tap in the window photo ----------
  function a4Demo(cv) {
    const who = performer('point'), paint = sprite(); let on = true;
    cv.width = 640; cv.height = 400;
    const win = [[150, 50], [400, 50], [400, 330], [150, 330]], sheet = [[215, 130], [275, 130], [275, 215], [215, 215]];
    loop(cv, t => {
      if (!on) return; const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#F1EEE6'; g.fillRect(0, 0, 640, 400); g.fillStyle = '#DCEAF3'; g.fillRect(150, 50, 250, 280);
      g.lineWidth = 8; g.strokeStyle = '#0A0A0A'; g.strokeRect(150, 50, 250, 280); g.fillStyle = '#fff'; g.fillRect(215, 130, 60, 85); g.lineWidth = 2; g.strokeRect(215, 130, 60, 85);
      const n = still() ? 7 : Math.floor((t - 2) / 0.8) % 9;
      [...sheet, ...win].forEach((p, i) => { if (i > n) return; const r = i === n ? 15 : 11; g.fillStyle = i < 4 ? '#283583' : '#AC2B30'; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 15px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), p[0], p[1] + 1); });
      paint(g, 500, 372, 290, q => who.pose(q), t, -1);
    }, 60);
    return { stop() { on = false; } };
  }

  // ---------- What Jeame says: first line on arrival, the next ones on a tap ----------
  const LINES = {
    capture: ['film', ['Show me the room. I fill in what I can, you check it.', 'No scan and no photos? Skip this, typing works too.']],
    who: ['wave', ['Who lives here? Count yourself too.', 'A couple is one tap, two people.']],
    room: ['idle', ['Type the sizes. I walk them for you.', 'Drag the room to turn it. Two taps turn it back.', 'Not a rectangle? Type the real floor area.', 'Two windows or more? Add each one, glass doors too.']],
    light: ['fist', ['Stand at the main window. I’ll show you how to count.', 'Arm out, closed fist. One fist is about 10° of sky.', 'Start at eye level, stop at the rooftops. Trees count too.']],
    'home:quiet': ['listen', ['Shh. Let’s hear the room.', 'The night one can wait: after 23:00, phone on charge.', 'Raining or windy? Better on a calmer day.']],
    'cafe:quiet': ['listen', ['Pick a typical table at the busiest time.', 'Raining or windy? Better on a calmer day.']],
    'home:privacy': ['think', ['Is there a door I can close? Count rooms, then doors.', 'A room has at least 4 m² and more than 2 m of height.', 'Building opposite: look straight out of the main window.']],
    'cafe:privacy': ['point', ['Leave the tables where they normally stand.', 'A covered back: a wall or tall furniture within 0.6 m.', 'The aisle: entrance, counter, toilets. Take the narrowest spot.']],
    'home:space': ['stretch', ['How much room is there to change things?', 'Leave out the bathroom, hall and storage, unless it’s a studio for one or two.']],
    'cafe:space': ['stretch', ['Can this place change with the day?', 'Kinds of seat: counter, two-seat, group, lounge, outdoor.']],
    conn: ['point', ['What can we walk to from here?', 'Tap “Find what’s nearby” and I look it up once.']],
  };
  const FIELD = {
    'room.depth': 'Depth: from the window wall to the wall opposite.',
    'room.width': 'Width: along the window wall.',
    'room.ceil': 'Floor to ceiling. Left empty, I use 2.70 m.',
    'room.area': 'This fills in by itself. Change it if the room isn’t a rectangle.',
    'win.w': 'Width of the glass, inside the frame.',
    'win.h': 'Height of the glass, inside the frame.',
    'win.s': 'From the floor up to the glass. Balcony door: 0. Left empty, I use 0.90 m.',
    seatArea: 'Tables, chairs and aisles. Not the counter, kitchen or toilets.',
    'answers.CR2N': 'A wall, banquette back or tall furniture within 0.6 m behind.',
    'answers.CR3G': 'A typical gap, edge to edge.',
    'answers.CR4W': 'The narrowest clear width from the entrance to the counter and toilets.',
  };
  const linesFor = (prof, step) => LINES[prof + ':' + step] || LINES[step] || null;
  const fieldLine = path => FIELD[path] || FIELD[String(path).replace(/^windows\.\d+\./, 'win.')] || '';

  root.JEAMEGuide = { ACTS, LINES, FIELD, TALL, linesFor, fieldLine, performer, poseOf, sprite, stand, a4Demo };
})(typeof window !== 'undefined' ? window : globalThis);
