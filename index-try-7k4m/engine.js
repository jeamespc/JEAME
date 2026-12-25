/* JEAME Index — scoring engine, method v0.2.
   A faithful port of the hand-scoring pilot form (JEAME INDEX/pilot/JEAME_Index_Pilot_Form.html):
   every number mirrors JEAME_Index_Question_Bank.md and JEAME_Index_Cafe_Profile.md.
   Pure functions over one plain "space" object, no DOM, so the app and the tests share it.

   Space object (all fields optional unless noted):
   { type:'home'|'room'|'cafe',
     hh:{c,a,t,k}, people,    (c couples, a other adults, t people 12–17, k children under 12; older files: g/b)
     room:{type:'living'|'bedroom'|'kitchen'|'oneroom', depth, width, area, ceil, refl:0.5|0.3},
     windows:[{w,h,s}], dir:'N'|'NE'|…, obst:'open'|'low'|'half'|'most', skyEl (measured skyline °),
     layout:'multi'|'one', habArea, totArea, seatArea, seats,
     answers:{ CODE: string } }                                                                  */
(function (root) {
  'use strict';
  const METHOD_VERSION = 'v0.2';

  // PVGIS v5.3, Milan, vertical window, open sky: direct sun kWh/m²/yr (data/pvgis_reference_2005-2023.json)
  const MILAN_DIRECT = { S: 724, SW: 682, SE: 633, W: 466, E: 414, NW: 176, NE: 152, N: 26 };
  const OBST = { open: { theta: 90, f: 1.0 }, low: { theta: 75, f: 0.85 }, half: { theta: 60, f: 0.6 }, most: { theta: 40, f: 0.35 } };
  const ROOM_MIN = { living: 1.5, bedroom: 1.0, kitchen: 2.0, oneroom: 1.5 };   // BRE minimum ADF %
  const T = 0.68, GLASS = 0.8, WORK_PLANE = 0.85, FLOOR_R = 0.2;
  const DEFAULT_CEIL = 2.70, DEFAULT_SILL = 0.90;

  // A measured skyline height (degrees above the horizon, straight out of the window) maps to the
  // same four bands as the fist-count picker (1 fist ≈ 10°): under 1 fist open · 1–2 low · ~3 half · 4+ most.
  function bandFromElevation(e) { return e < 10 ? 'open' : e < 25 ? 'low' : e < 40 ? 'half' : 'most'; }

  // ---- Questions: [code, text, options [[label, points]...] | control type] ----
  const Q = {
    home: {
      light: [
        ['L3', 'Brightness check from the main seat', [['Bright', 2], ['Fairly bright', 1], ['Dim or dark', 0]]],
        ['L4', 'How much sky can you see from where you sit most?', [['A large piece', 3], ['A little', 1], ['None', 0]]],
        ['L5', 'Glare on screens or in your eyes during the day?', [['Never', 2], ['Sometimes', 1], ['Often', 0]]],
        ['L6', 'Can you make the room fully dark for sleep?', [['Yes, easily', 3], ['Partly', 1], ['No', 0]]],
        ['L7', 'Evening artificial light comfortable (warm, not harsh, no flicker)?', [['Yes', 2], ['Mostly', 1], ['No', 0]]],
      ],
      quiet: [
        ['WXD', 'Day visit: weather and windows during the reading', 'wxd'],
        ['Q1', 'Day: background level, 30 s of silence, main room — dB(A)', 'db'],
        ['WXN', 'Night visit: weather and windows during the reading', 'wxn'],
        ['NMODE', 'Night reading: how long?', 'nmode'],
        ['QN1', 'Night: average level in the bedroom — dB(A)', 'db'],
        ['QN2', 'Night: peaks above 45 dB(A) over the full night — count', 'peaks'],
        ['Q3', 'Street or neighbour noise bothers you during the day?', [['Never', 4], ['Sometimes', 2], ['Often', 0]]],
        ['Q4', 'Noise wakes you up or keeps you awake at night?', [['Never', 4], ['Sometimes', 2], ['Often', 0]]],
        ['Q5', 'Take a call without raising your voice or hearing an echo?', [['Yes', 4], ['Mostly', 2], ['No', 0]]],
      ],
      privacy: [
        ['ROOMS', 'Rooms in the home (Eurostat count)', 'num'],
        ['BEDD', 'Bedrooms with a door that closes', 'num'],
        ['BEDC', 'Bedrooms closed only by a curtain or sliding panel', 'num'],
        ['WALK', 'Do you have to cross a bedroom to reach another room, the bathroom or the front door?', 'yn'],
        ['ODIST', 'Main room window: distance to the facing building (m; 30 if nothing within 30 m)', 'num'],
        ['OFLOOR', 'Floor of the main room (ground and raised ground = 0)', 'num'],
        ['OSTREET', 'Ground floor only: does a window face a street, square or public path?', 'yn'],
        ['OFROST', 'Overlooked windows: frosted glass or film, or a sheer curtain kept closed?', 'yn'],
        ['P4', 'Can others hear you on the phone from another room?', [['No', 4], ['A little', 2], ['Clearly', 0]]],
        ['P1', 'A place in the home where you can be completely alone?', [['Yes, always', 4], ['Sometimes', 2], ['No', 0]]],
        ['P2', 'Can you close a door between you and the people you live with?', [['Yes', 4], ['Only a curtain or partial', 2], ['No', 0]]],
        ['P3', 'Can people outside see into the room you use most?', [['No', 4], ['A little', 2], ['Easily', 0]]],
        ['P5', 'People sharing the room you sleep in (besides a partner)?', [['None', 4], ['One', 2], ['Two or more', 0]]],
      ],
      flex: [
        ['F2', 'Different things done regularly in the main room', [['1–2, each with its own place', 4], ['3 with clear zones', 3], ['3 or more, all mixed', 1]]],
        ['F3', 'Rearrange the furniture yourself, without help or tools?', [['Most of it', 4], ['Some of it', 2], ['Hardly any', 0]]],
        ['F4', 'Enough storage to keep surfaces clear?', [['Yes', 4], ['Almost', 2], ['No', 0]]],
        ['F5', 'Could the space adapt if life changed?', [['Easily', 4], ['With effort', 2], ['Not really', 0]]],
      ],
      conn: [
        ['C1', 'Walk to the nearest park', [['Under 5 min', 4], ['5–10 min', 3], ['10–20 min', 1], ['Further', 0]]],
        ['C2', 'Food shop, pharmacy, public transport within 10 min walk', [['All three', 4], ['Two', 2], ['One', 1], ['None', 0]]],
        ['C3', 'Trees, plants or greenery visible from inside?', [['Yes, a lot', 4], ['A little', 2], ['None', 0]]],
        ['C4', 'Outdoor space you can step into?', [['Private', 4], ['Shared', 2], ['None', 0]]],
        ['C5', 'Know any neighbours by name?', [['Several', 4], ['One or two', 2], ['None', 0]]],
      ],
    },
    cafe: {
      light: [
        ['CL3', 'Brightness at a typical table, daytime', [['Bright', 2], ['Fairly bright', 1], ['Dim', 0]]],
        ['CL4', 'Can you see outside from most seats?', [['Most seats', 3], ['Some', 1], ['Few', 0]]],
        ['CL5', 'Glare at window tables?', [['Never', 3], ['Sometimes', 1], ['Often', 0]]],
        ['CL6', 'Enough light at the table to read the menu or a book?', [['Yes', 3], ['Just about', 1], ['No', 0]]],
        ['CL7', 'Evening light warm and comfortable (no harsh overhead, no flicker)?', [['Yes', 3], ['Mostly', 1], ['No', 0]]],
      ],
      quiet: [
        ['CS0', 'Atmosphere the owner is going for', 'atmo'],
        ['WXD', 'Visit: weather and windows during the reading', 'wxd'],
        ['CS1', 'Sound level at a busy time, 30 s — dB(A)', 'cafedb'],
        ['CS2', 'Sudden peaks (grinder, steam, crockery, music)', [['Few', 3], ['Some', 1], ['Many', 0]]],
        ['CS3', 'Talk across the table at a normal voice?', [['Easily', 4], ['With some effort', 2], ['Had to raise voices', 0]]],
        ['CS4', 'Does the room echo?', [['No', 3], ['A little', 1], ['A lot', 0]]],
        ['CS5', 'A quieter area for a call, work or a calm chat?', [['Yes', 3], ['Sort of', 1], ['No', 0]]],
        ['CS6', 'Music suits the place without competing with conversation?', [['Yes', 2], ['Sometimes too loud', 1], ['No', 0]]],
      ],
      privacy: [
        ['CR2N', 'Seats with a wall, banquette back or tall furniture within 0.6 m behind — count', 'num'],
        ['CR3G', 'Typical gap between neighbouring tables, edge to edge (m)', 'num'],
        ['CR4W', 'Narrowest clear width, entrance → counter → toilets (m)', 'num'],
        ['CR5N', 'Seats at least 2 m from the entrance door and the queue — count', 'num'],
        ['CR2v', 'Seats with a wall, high back or screen behind you?', [['Many', 4], ['Some', 2], ['Hardly any', 0]]],
        ['CR3v', 'Could the next table hear your conversation?', [['No', 4], ['Probably a little', 2], ['Easily', 0]]],
        ['CR4v', 'Room to sit and move without squeezing past people?', [['Yes', 4], ['Mostly', 2], ['No', 0]]],
        ['CR5v', 'Seats away from the door, the queue and passing traffic?', [['Many', 4], ['A few', 2], ['None', 0]]],
      ],
      flex: [
        ['CF1', 'Seat types present (solo counter, two-tops, group tables, lounge, outdoor)', [['5 types', 4], ['4', 3], ['3', 2], ['2', 1], ['1', 0]]],
        ['CF2', 'Tables can be joined or moved for a group?', [['Easily', 4], ['With staff help', 2], ['No', 0]]],
        ['CF3', 'Comfortable to stay long (chair, socket, Wi-Fi, welcome)?', [['Yes', 4], ['Partly', 2], ['No', 0]]],
        ['CF4', 'Wheelchair / pram: enter, sit, use the toilet?', [['Yes', 4], ['Partly', 2], ['No', 0]]],
        ['CF5', 'Works well across the day (morning, lunch, evening)?', [['Yes', 4], ['Somewhat', 2], ['No', 0]]],
      ],
      conn: [
        ['CC1', 'Public transport stop within 5 min and walkable street', [['Both', 4], ['One', 2], ['Neither', 0]]],
        ['CC2', 'Park or tree-lined street within 5 min', [['Park', 4], ['Trees on the street', 2], ['Neither', 0]]],
        ['CC3', 'Plants, greenery or natural materials inside or in view?', [['A lot', 3], ['Some', 1], ['None', 0]]],
        ['CC4', 'Somewhere to sit outside?', [['Yes', 3], ['A little', 1], ['No', 0]]],
        ['CC5', 'Open to the street (see in and out, inviting front)?', [['Yes', 3], ['Somewhat', 1], ['No', 0]]],
        ['CC6', 'Feels like a local place (regulars, events, staff who know people)?', [['Yes', 3], ['Somewhat', 1], ['No', 0]]],
      ],
    },
  };

  // Low inputs (≤ 40% of their max) trigger these fixes
  const FIX_TRIGGERS = {
    L1: ['F-L1', 'F-L2'], L4: ['F-L1', 'F-L2'], DEPTH: ['F-L5'], L5: ['F-L3'], L6: ['F-L4'], L7: ['F-L6'], WEST: ['F-L3'],
    Q1: ['F-Q1', 'F-Q2'], QN1: ['F-Q1', 'F-Q3'], QN2: ['F-Q2', 'F-Q3'], Q3: ['F-Q1', 'F-Q2'], Q4: ['F-Q3'], Q5: ['F-Q4'],
    PS1: ['F-P1'], PS2: ['F-P1', 'F-P2'], PS3: ['F-P3'],
    P1: ['F-P1', 'F-P2'], P2: ['F-P1', 'F-P2'], P3: ['F-P3'], P4: ['F-P2', 'F-Q4'], P5: ['F-P1', 'F-P2'],
    F2: ['F-F1', 'F-F2'], F3: ['F-F2'], F4: ['F-F3'], F5: ['F-F1'],
    C1: ['F-C1'], C3: ['F-C1'], C4: ['F-C2'], C5: ['F-C3'],
    CL1: ['H-L1'], CL5: ['H-L2'], CL6: ['H-L3'], CL7: ['H-L3', 'H-L4'],
    CS1: ['H-S1', 'H-S4'], CS2: ['H-S3'], CS3: ['H-S1', 'H-S2'], CS4: ['H-S1', 'H-S2'], CS5: ['H-S5'], CS6: ['H-S4'],
    CR1: ['H-R3'], CR2: ['H-R1'], CR3: ['H-R2'], CR4: ['H-R3'], CR5: ['H-R4'],
    CR2v: ['H-R1'], CR3v: ['H-R2'], CR4v: ['H-R3'], CR5v: ['H-R4'],
    CF1: ['H-F1'], CF3: ['H-F2'], CF4: ['H-F3'],
    CC3: ['H-C1'], CC4: ['H-C2'], CC5: ['H-C3'], CC6: ['H-C4'],
  };
  // Every fix was drafted with AI help (Claude). A fix reaches users only once a JEAME designer has read, edited
  // and approved it: set approved: true, approvedBy and approvedOn ('2026-12') here (dev team, legal R20).
  // While JEAME has one designer, Cem's approval alone is enough. None is approved yet.
  const FIXES = {
    'F-L1': { title: 'Move the main seat or desk beside the window', cost: 'Free', pts: 2, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'F-L2': { title: 'Pale, matte surfaces near the window to bounce light deeper in', cost: 'Under €50', pts: 1, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'F-L3': { title: 'A sheer curtain or adjustable blind to soften glare', cost: 'Under €50', pts: 1, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'F-L4': { title: 'Blackout lining or a blind for the sleeping area', cost: 'Under €50', pts: 2, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'F-L5': { title: 'Keep daytime life near the window; use the back of the room for storage or sleep', cost: 'Free', pts: 1, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'F-L6': { title: 'Warm, dimmable lamps at eye level instead of one bright ceiling light', cost: 'Under €50', pts: 1, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'F-Q1': { title: 'Heavy curtains and a rug to absorb street noise', cost: 'Under €50', pts: 2, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'F-Q2': { title: 'Seal the gaps around windows and doors', cost: 'Under €50', pts: 1, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'F-Q3': { title: 'Move the bed to the wall furthest from the street', cost: 'Free', pts: 2, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'F-Q4': { title: 'Soft panels, books or textiles on bare walls to cut echo', cost: 'Under €50', pts: 1, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'F-P1': { title: 'A retreat corner with a screen, shelf or canopy', cost: 'Under €50', pts: 2, pillar: 'privacy', approved: false, approvedBy: '', approvedOn: '' },
    'F-P2': { title: 'A door curtain or sliding panel on an open doorway', cost: 'Under €50', pts: 3, pillar: 'privacy', approved: false, approvedBy: '', approvedOn: '' },
    'F-P3': { title: 'Frosted film or a sheer curtain on overlooked windows', cost: 'Under €50', pts: 2, pillar: 'privacy', approved: false, approvedBy: '', approvedOn: '' },
    'F-F1': { title: 'Zone the main room by activity: a rug, a lamp, a shelf as a divider', cost: 'Free', pts: 2, pillar: 'flex', approved: false, approvedBy: '', approvedOn: '' },
    'F-F2': { title: 'Swap fixed pieces for folding or wheeled furniture', cost: 'A project', pts: 3, pillar: 'flex', approved: false, approvedBy: '', approvedOn: '' },
    'F-F3': { title: 'Vertical storage: shelving up to the ceiling, under-bed boxes', cost: 'Under €50', pts: 2, pillar: 'flex', approved: false, approvedBy: '', approvedOn: '' },
    'F-C1': { title: 'Plants in the line of sight from your main seat', cost: 'Under €50', pts: 2, pillar: 'conn', approved: false, approvedBy: '', approvedOn: '' },
    'F-C2': { title: 'Make a window an "outdoor edge": a wide sill, a chair, a planter', cost: 'Under €50', pts: 1, pillar: 'conn', approved: false, approvedBy: '', approvedOn: '' },
    'F-C3': { title: 'Join or start a building group, plant swap or courtyard meal', cost: 'Free', pts: 2, pillar: 'conn', approved: false, approvedBy: '', approvedOn: '' },
    'H-L1': { title: 'Put the longest-stay seats nearest the windows', cost: 'Free', pts: 2, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'H-L2': { title: 'Blinds or sheer film on sun-facing windows', cost: 'Under €500', pts: 2, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'H-L3': { title: 'Low, warm table or pendant lights in the evening', cost: 'Under €500', pts: 3, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'H-L4': { title: 'Replace flickering or cold-white lamps', cost: 'Under €500', pts: 1, pillar: 'light', approved: false, approvedBy: '', approvedOn: '' },
    'H-S1': { title: 'Sound-absorbing ceiling panels or baffles', cost: 'A project', pts: 4, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'H-S2': { title: 'Soft surfaces: banquettes, curtains, fabric', cost: 'Under €500', pts: 2, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'H-S3': { title: 'Move or screen the grinder and kitchen noise', cost: 'A project', pts: 2, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'H-S4': { title: 'Music by time of day, lower as the room fills', cost: 'Free', pts: 2, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'H-S5': { title: 'Zone a quieter corner for calls and work', cost: 'Free', pts: 2, pillar: 'quiet', approved: false, approvedBy: '', approvedOn: '' },
    'H-R1': { title: 'Booths or high-back banquettes', cost: 'A project', pts: 4, pillar: 'privacy', approved: false, approvedBy: '', approvedOn: '' },
    'H-R2': { title: 'Plants, shelving or screens between tables', cost: 'Under €500', pts: 2, pillar: 'privacy', approved: false, approvedBy: '', approvedOn: '' },
    'H-R3': { title: 'Remove a few seats to widen the gaps', cost: 'Free', pts: 2, pillar: 'privacy', approved: false, approvedBy: '', approvedOn: '' },
    'H-R4': { title: 'Move seats away from the queue and the door', cost: 'Under €500', pts: 2, pillar: 'privacy', approved: false, approvedBy: '', approvedOn: '' },
    'H-F1': { title: 'Mix seat types: a solo counter, joinable two-tops, a big table', cost: 'Under €500', pts: 3, pillar: 'flex', approved: false, approvedBy: '', approvedOn: '' },
    'H-F2': { title: 'Sockets at long-stay seats and a "welcome to stay" signal', cost: 'Under €500', pts: 2, pillar: 'flex', approved: false, approvedBy: '', approvedOn: '' },
    'H-F3': { title: 'A step-free entrance, an accessible table and toilet', cost: 'A project', pts: 3, pillar: 'flex', approved: false, approvedBy: '', approvedOn: '' },
    'H-C1': { title: 'Plants and natural materials at eye level', cost: 'Under €500', pts: 2, pillar: 'conn', approved: false, approvedBy: '', approvedOn: '' },
    'H-C2': { title: 'Outdoor seats or a window bench', cost: 'Under €500', pts: 2, pillar: 'conn', approved: false, approvedBy: '', approvedOn: '' },
    'H-C3': { title: 'A clear, open frontage', cost: 'Free', pts: 1, pillar: 'conn', approved: false, approvedBy: '', approvedOn: '' },
    'H-C4': { title: 'Community moments: a notice board, events, a regulars\' table', cost: 'Free', pts: 2, pillar: 'conn', approved: false, approvedBy: '', approvedOn: '' },
  };

  const PILLARS = ['light', 'quiet', 'privacy', 'flex', 'conn'];
  const PILLAR_NAMES = {
    home: { light: 'Light', quiet: 'Quiet', privacy: 'Privacy', flex: 'Flexibility', conn: 'Connection' },
    cafe: { light: 'Light', quiet: 'Sound', privacy: 'Refuge', flex: 'Flexibility', conn: 'Connection' },
  };
  const SENT = {
    home: {
      light: ['Bright and open', 'struggles for daylight'], quiet: ['Calm and quiet', 'never fully quiet'], privacy: ['A real place to retreat', 'hard to retreat in'],
      flex: ['Adapts to your day', 'locked into one way of living'], conn: ['Connected to people and nature', 'cut off from the outside'],
    },
    cafe: {
      light: ['Sun-filled', 'dim by day'], quiet: ['Easy to talk in', 'hard to hear each other'], privacy: ['Full of corners to settle into', 'exposed, with nowhere to tuck in'],
      flex: ['Works for a solo coffee or a long table', 'one way to sit'], conn: ['Part of the street\'s life', 'closed off from the street'],
    },
  };
  const ATMO = { calm: [0, 59], balanced: [59, 65], lively: [65, 71] };
  const MEASURED = new Set(['ROOMS', 'BEDD', 'BEDC', 'WALK', 'ODIST', 'OFLOOR', 'OSTREET', 'OFROST', 'CR2N', 'CR3G', 'CR4W', 'CR5N']);
  const MAX = {
    L1: 5, L2: 3, L3: 2, L4: 3, L5: 2, L6: 3, L7: 2, Q1: 3, QN1: 4, QN2: 3, Q3: 4, Q4: 4, Q5: 4, F1: 4,
    CL1: 4, CL2: 2, CL3: 2, CL4: 3, CL5: 3, CL6: 3, CL7: 3, CS1: 5, CS2: 3, CS3: 4, CS4: 3, CS5: 3, CS6: 2, CR1: 4, CF1: 4, CC1: 4, CC2: 4, CC3: 3, CC4: 3, CC5: 3, CC6: 3,
  };
  const maxOf = code => (MAX[code] != null ? MAX[code] : 4);

  // ---- helpers ----
  const toNum = v => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : null;
  };
  const profile = s => (s.type === 'cafe' ? 'cafe' : 'home');
  // Imported files can hold anything: treat a missing or non-object part as empty (dev team fix).
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const answers = s => obj(s.answers);
  const winList = s => (Array.isArray(s.windows) ? s.windows.filter(w => w && typeof w === 'object') : []);
  // The points each option question can give, per profile: an answer must be one of them to count.
  const OPT_PTS = {};
  for (const P of Object.keys(Q)) { OPT_PTS[P] = {};
    for (const pillar of Object.keys(Q[P])) for (const q of Q[P][pillar]) if (Array.isArray(q[2])) OPT_PTS[P][q[0]] = new Set(q[2].map(o => o[1])); }

  // ---- Light ----
  function obstruction(s) {
    const e = toNum(s.skyEl);
    if (e != null) {
      const el = Math.max(0, Math.min(90, e)), band = bandFromElevation(el);
      return { theta: 90 - el, f: OBST[band].f, band, measured: true, el };
    }
    const ob = OBST[s.obst];
    return ob ? { theta: ob.theta, f: ob.f, band: s.obst, measured: false } : null;
  }
  function lightCalc(s) {
    const r = obj(s.room);
    const area = toNum(r.area), depth = toNum(r.depth), ceil = toNum(r.ceil) || DEFAULT_CEIL;
    const R = toNum(r.refl) || 0.5;
    let width = toNum(r.width); if (!width && area && depth) width = area / depth;
    let open = 0, glazedEff = 0, head = 0, any = false;
    for (const win of winList(s)) {
      const w = toNum(win.w), h = toNum(win.h); if (!w || !h) continue;
      const sill = toNum(win.s) ?? DEFAULT_SILL; any = true;
      open += w * h; head = Math.max(head, sill + h);
      const low = Math.max(0, Math.min(h, WORK_PLANE - sill));           // part below the 0.85 m working plane
      glazedEff += w * (h - low) * GLASS + w * low * GLASS * FLOOR_R;    // BRE: low glazing × floor reflectance
    }
    const ob = obstruction(s);
    const out = { open, ratio: (any && area) ? open / area * 100 : null, head, width, ob };
    if (any && area && depth && width && ob) {
      const A = 2 * (area + depth * ceil + width * ceil);
      out.adf = T * glazedEff * ob.theta / (A * (1 - R * R));
      out.A = A; out.theta = ob.theta;
      out.depthLHS = depth / width + depth / head; out.depthLimit = 2 / (1 - R);
      out.depthFail = out.depthLHS > out.depthLimit;
    }
    if (s.dir && MILAN_DIRECT[s.dir] != null && ob) out.direct = MILAN_DIRECT[s.dir] * ob.f;
    return out;
  }
  function l1Points(lc, s) {
    const P = profile(s);
    if (lc.adf == null) {
      if (lc.ratio == null || P === 'cafe') return null;
      const r = lc.ratio; return r >= 25 ? 5 : r >= 20 ? 4 : r >= 15 ? 3 : r >= 12.5 ? 2 : 0;   // fallback (only 12.5% sourced)
    }
    const d = lc.adf;
    if (P === 'cafe') return d >= 5 ? 4 : d >= 2.9 ? 3 : d >= 2.0 ? 2 : d >= 1.8 ? 1 : 0;
    const rt = obj(s.room).type, min = has(ROOM_MIN, rt) ? ROOM_MIN[rt] : ROOM_MIN.living;
    let band = d >= 5 ? 5 : d >= 4.4 ? 4 : d >= 2.9 ? 3 : d >= 2.0 ? 2 : d >= min ? 1 : 0;
    if (lc.depthFail && band > 0) band -= 1;
    return band;
  }
  function l2Points(lc, s) {
    if (lc.direct == null) return null;
    const d = lc.direct;
    if (profile(s) === 'cafe') return d >= 600 ? 2 : d >= 100 ? 1 : 0;
    return d >= 600 ? 3 : d >= 350 ? 2 : d >= 100 ? 1 : 0;
  }

  // ---- Household and space ----
  function household(s) {
    const h = obj(s.hh), v = ['c', 'a', 'g', 'b', 't', 'k'].map(k => toNum(h[k]));
    const any = v.some(x => x != null && x > 0);
    const [c, a, g, b, t, k] = v.map(x => Math.max(0, Math.round(x || 0)));
    if (!any) return { known: false, people: Math.max(1, Math.round(toNum(s.people) || 1)) };
    // Eurostat overcrowding rule: 1 communal room + 1 per couple + 1 per other adult 18+
    // + 1 per pair of same-sex 12–17 (one each for any left over) + 1 per pair under 12 (an odd child gets a room: JEAME reading).
    // The app now asks only how many people are 12–17 (t), not girls and boys (legal R09). Without genders,
    // JEAME counts one room per pair of 12–17s (t / 2, rounded up). PENDING CEM'S DECISION: this is more lenient
    // than Eurostat for mixed-sex teenagers. Saved files are converted on load (app.js cleanSpace merges g and b
    // into t), so their scores CAN change; such spaces are marked teenRule and the result says so.
    // The g/b terms below only apply to data that has not been through cleanSpace (tests, old engine callers).
    const minRooms = 1 + c + a + Math.ceil(g / 2) + Math.ceil(b / 2) + Math.ceil(t / 2) + Math.ceil(k / 2);
    return { known: true, people: 2 * c + a + g + b + t + k, minRooms, bedsNeeded: minRooms - 1 };
  }
  // Older saved files held girls (g) and boys (b) aged 12–17: keep only how many (t). Returns a new object.
  function migrateHousehold(hh) {
    const h = obj(hh), out = {};
    for (const k of ['c', 'a', 'k']) { const n = toNum(h[k]); if (n != null) out[k] = Math.max(0, Math.round(n)); }
    const parts = ['t', 'g', 'b'].map(k => toNum(h[k])).filter(n => n != null);
    if (parts.length) out.t = parts.reduce((x, n) => x + Math.max(0, Math.round(n)), 0);
    return out;
  }
  // true when merging girls/boys into one 12–17 count changes the rooms needed (e.g. 1 girl + 1 boy: 2 rooms → 1)
  function teenRoomsChanged(hh) {
    const h = obj(hh), n = k => Math.max(0, Math.round(toNum(h[k]) || 0)), g = n('g'), b = n('b'), t = n('t');
    if (!g && !b) return false;
    return Math.ceil(g / 2) + Math.ceil(b / 2) + Math.ceil(t / 2) !== Math.ceil((g + b + t) / 2);
  }
  function legalMinimum(s) {
    const n = household(s).people, t = s.type;
    const r = obj(s.room);
    // Single room in a shared flat: the bedroom minimum counts the people who sleep in THIS room
    // (1 → 9 m², 2 → 14 m²), not everyone in the flat. Falls back to the household if not given.
    if (t === 'room') { const rp = Math.round(toNum(s.roomPeople) || n); return { min: rp >= 2 ? 14 : 9, basis: 'bedroom', area: toNum(r.area), rule: `a bedroom for ${rp >= 2 ? 2 : 1} (Art. 2)` }; }
    if (s.layout === 'one' && n <= 2) return { min: n === 1 ? 28 : 38, basis: 'total', area: toNum(s.totArea) ?? toNum(r.area), rule: `a one-room flat for ${n} (Art. 3)` };
    return { min: 14 * Math.min(n, 4) + 10 * Math.max(n - 4, 0), basis: 'habitable', area: toNum(s.habArea), rule: `${n} ${n === 1 ? 'person' : 'people'}, habitable rooms (Art. 2)` };
  }
  function f1Points(s) {
    const L = legalMinimum(s); if (!L.area) return { pts: null, L };
    const ratio = L.area / L.min;
    const pts = ratio < 1 ? 0 : ratio < 1.25 ? 1 : ratio < 1.5 ? 2 : ratio < 2 ? 3 : 4;
    return { pts, L, ratio };
  }

  // ---- Privacy (homes) and Refuge (cafés), measured from the plan ----
  function privacyCalc(s) {
    const ans = answers(s), H = household(s), out = { H };
    const alone = H.people === 1;
    const n = c => toNum(ans[c]);
    const rooms = n('ROOMS');
    if (alone) out.ps1 = 4;
    else if (H.known && rooms != null) { const d = Math.floor(rooms) - H.minRooms; out.ps1 = d >= 1 ? 4 : d === 0 ? 3 : d === -1 ? 1 : 0; out.roomDiff = d; }
    else out.ps1 = null;
    const doors = n('BEDD'), curt = n('BEDC') || 0, walk = ans.WALK;
    if (alone) out.ps2 = 4;
    else if (H.known && doors != null) {
      const need = H.bedsNeeded;
      if (doors >= need) out.ps2 = (walk === 'yes') ? 2 : 4;
      else if (doors + curt >= need) out.ps2 = 2;
      else out.ps2 = 0;
    } else out.ps2 = null;
    const dist = n('ODIST'), floor = n('OFLOOR');
    if (dist != null) {
      let b = dist >= 21 ? 4 : dist >= 10 ? 2 : 0;
      if (floor === 0 && ans.OSTREET === 'yes') b = 0;
      if (ans.OFROST === 'yes') b = Math.min(4, b + 2);
      out.ps3 = b; out.dist = dist;
    } else out.ps3 = null;
    return out;
  }
  function refugeCalc(s) {
    const ans = answers(s), seats = toNum(s.seats), out = {};
    const n = c => toNum(ans[c]);
    const share = c => (seats && n(c) != null) ? Math.min(1, n(c) / seats) : null;
    const s2 = share('CR2N'), s5 = share('CR5N'), g = n('CR3G'), w = n('CR4W');
    out.cr2 = s2 == null ? null : s2 >= 0.5 ? 4 : s2 >= 0.25 ? 2 : 0;
    out.cr3 = g == null ? null : g >= 1.5 ? 4 : g >= 1.2 ? 2 : 0;
    out.cr4 = w == null ? null : w >= 1.2 ? 4 : w >= 1.0 ? 2 : 0;
    out.cr5 = s5 == null ? null : s5 >= 0.5 ? 4 : s5 >= 0.25 ? 2 : 0;
    out.s2 = s2; out.s5 = s5;
    return out;
  }

  // ---- Points for one answered input ----
  function inputPoints(code, raw, s) {
    if (raw === undefined || raw === null || raw === '') return null;
    const v = parseFloat(raw), ans = answers(s);
    if (code === 'WXD' || code === 'WXN' || code === 'NMODE' || code === 'CS0') return undefined;   // context only
    if (MEASURED.has(code)) return undefined;                                       // scored as PS1–PS3 / CR2–CR5
    if (!isFinite(v)) return null;
    const opts = OPT_PTS[profile(s)][code];
    if (opts) return opts.has(v) ? v : null;                                         // only a listed option's points count
    if ((code === 'Q1' || code === 'QN1' || code === 'CS1') && (v < 0 || v > 140)) return null;   // not a sound level
    if (code === 'QN2' && v < 0) return null;
    if (code === 'Q1') return v <= 35 ? 3 : v <= 45 ? 1 : 0;                        // day, WHO 35 dB
    if (code === 'QN1') return v <= 30 ? 4 : v <= 35 ? 2 : v <= 45 ? 1 : 0;          // night, WHO 30 dB
    if (code === 'QN2') { if ((ans.NMODE || '') !== 'full') return undefined;      // peaks only from a full night
      return v <= 10 ? 3 : v <= 15 ? 1 : 0; }                                       // WHO: ≤ 10–15 per night
    if (code === 'CS1') {
      const [lo, hi] = has(ATMO, ans.CS0 || '') ? ATMO[ans.CS0] : ATMO.balanced;
      if (v > 83) return 0; if (v > 71) return 1;
      return (v >= lo && v <= hi) ? 5 : 3;
    }
    return null;                                                                    // not a known input: it cannot score
  }

  // ---- Score a space ----
  function score(s) {
    const P = profile(s), ans = answers(s), lc = lightCalc(s);
    const pillars = { light: [], quiet: [], privacy: [], flex: [], conn: [] };
    const push = (pillar, code, pts) => { if (pts !== null && pts !== undefined && !isNaN(pts)) pillars[pillar].push([code, pts, maxOf(code)]); };
    push('light', P === 'cafe' ? 'CL1' : 'L1', l1Points(lc, s));
    push('light', P === 'cafe' ? 'CL2' : 'L2', l2Points(lc, s));
    let f1 = null, pv = null, rf = null;
    const replaced = new Set();
    if (P === 'home') {
      f1 = f1Points(s); push('flex', 'F1', f1.pts);
      pv = privacyCalc(s);
      push('privacy', 'PS1', pv.ps1); push('privacy', 'PS2', pv.ps2); push('privacy', 'PS3', pv.ps3);
      if (pv.ps1 != null) { replaced.add('P1'); replaced.add('P5'); }
      if (pv.ps2 != null) replaced.add('P2');
      if (pv.ps3 != null) replaced.add('P3');
    } else {
      const sa = toNum(s.seatArea), st = toNum(s.seats);
      if (sa && st) { const m = sa / st; push('privacy', 'CR1', m >= 1.7 ? 4 : m >= 1.4 ? 3 : m >= 1.2 ? 2 : m >= 1.0 ? 1 : 0); }
      rf = refugeCalc(s);
      [['CR2', rf.cr2], ['CR3', rf.cr3], ['CR4', rf.cr4], ['CR5', rf.cr5]].forEach(([c, v]) => { push('privacy', c, v); if (v != null) replaced.add(c + 'v'); });
    }
    for (const pillar of PILLARS) {
      for (const [code] of Q[P][pillar]) {
        if (replaced.has(code)) continue;
        push(pillar, code, inputPoints(code, ans[code], s));
      }
    }
    // pillar scores: points earned / points available × 20, need ≥ 3 inputs
    const res = {}, detail = {};
    for (const k of PILLARS) {
      const list = pillars[k];
      const earned = list.reduce((a, x) => a + x[1], 0), avail = list.reduce((a, x) => a + x[2], 0);
      res[k] = list.length >= 3 && avail > 0 ? Math.round(earned / avail * 20) : null;
      detail[k] = { earned, avail, n: list.length };
    }
    const vals = PILLARS.map(k => res[k]);
    const complete = vals.every(v => v !== null);
    const total = vals.reduce((a, v) => a + (v || 0), 0);
    const out = { P, res, detail, pillars, lc, f1, pv, rf, replaced, complete, total, method: METHOD_VERSION };
    out.band = complete ? bandName(total) : null;
    out.sentence = complete ? sentence(P, res) : '';
    out.flags = flags(s, out);
    out.fixes = fixes(s, out);
    return out;
  }
  function bandName(total) { return total >= 85 ? 'Exceptional' : total >= 70 ? 'Good' : total >= 50 ? 'Fair' : 'Poor'; }

  // Question Bank §8: up to two strongest pillars scoring ≥ 15, then ", but" + the weakest pillar scoring ≤ 9.
  function sentence(P, res) {
    const ent = PILLARS.map(k => [k, res[k]]), vals = ent.map(e => e[1]);
    const lower = t => t.charAt(0).toLowerCase() + t.slice(1);
    const upper = t => t.charAt(0).toUpperCase() + t.slice(1);
    const strong = ent.filter(([, v]) => v >= 15).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => SENT[P][k][0]);
    const weakest = ent.filter(([, v]) => v <= 9).sort((a, b) => a[1] - b[1])[0];
    const weak = weakest ? SENT[P][weakest[0]][1] : null;
    const strongText = strong.map((t, i) => (i ? lower(t) : t)).join(weak ? ', ' : ', and ');
    if (vals.every(v => v >= 15)) return P === 'cafe' ? 'A place that looks after its guests.' : 'A space that looks after you.';
    if (vals.every(v => v <= 9)) return 'A space working against you — start with one small fix.';
    if (strong.length && weak) return `${strongText}, but ${weak}.`;
    if (strong.length) return `${strongText}.`;
    if (weak) return `${upper(weak)}.`;
    return '';
  }

  function flags(s, sc) {
    const P = sc.P, lc = sc.lc, wx = answers(s), out = [];
    const add = (kind, text) => out.push({ kind, text });
    if (P === 'home' && lc.ratio != null && lc.ratio < 12.5) add('law', 'May be below the Italian minimum window area (1/8 of the floor), based on the sizes you entered. Only a professional survey can confirm.');
    if (P === 'home' && lc.adf != null && lc.adf < 2) add('law', 'May be below the Italian minimum daylight factor (2%), based on the sizes you entered. Only a professional survey can confirm.');
    if (lc.adf != null && lc.depthFail) add('note', 'Fails the BRE room-depth test: the back of the room is underlit.');
    if (P === 'home' && sc.f1 && sc.f1.ratio != null && sc.f1.ratio < 1) add('law', 'May be below the Italian minimum floor area for this household, based on the sizes you entered. Only a professional survey can confirm.');
    const bad = v => v === 'rain' || v === 'wind';
    if (bad(wx.WXD)) add('redo', (P === 'cafe' ? 'Sound reading' : 'Day sound reading') + ' taken in ' + (wx.WXD === 'rain' ? 'rain' : 'strong wind') + ': unreliable, repeat it on a dry, calmer day.');
    if (P === 'home' && bad(wx.WXN)) add('redo', 'Night sound reading taken in ' + (wx.WXN === 'rain' ? 'rain' : 'strong wind') + ': unreliable, repeat it on a dry, calmer night.');
    if (P === 'home' && wx.QN2 && wx.NMODE !== 'full') add('note', 'Night peaks are only scored after a full-night reading, so they are left out.');
    if (P === 'home' && wx.Q1 && !wx.QN1) add('note', 'Night reading not done yet: Quiet is based on the day reading and answers only (lower confidence).');
    const pairs = P === 'home' && sc.pv ? [['PS1', sc.pv.ps1, 'P1'], ['PS1', sc.pv.ps1, 'P5'], ['PS2', sc.pv.ps2, 'P2'], ['PS3', sc.pv.ps3, 'P3']]
      : P === 'cafe' && sc.rf ? [['CR2', sc.rf.cr2, 'CR2v'], ['CR3', sc.rf.cr3, 'CR3v'], ['CR4', sc.rf.cr4, 'CR4v'], ['CR5', sc.rf.cr5, 'CR5v']] : [];
    for (const [m, mv, q] of pairs) {
      if (mv == null || wx[q] === undefined || wx[q] === '') continue;
      const qv = parseFloat(wx[q]);
      if (Math.abs(mv - qv) > 2) add('check', `Measurement and answer disagree: ${m} measured ${mv} points, but your answer to ${q} gives ${qv}. Add a note about why — this is what the test is checking.`);
    }
    if (P === 'home' && sc.pv && !sc.pv.H.known && sc.pv.H.people > 1 && wx.ROOMS) add('note', 'Rooms entered, but not who lives here: add the household to score the room count and the doors.');
    return out;
  }

  function fixes(s, sc) {
    const fx = new Set();
    for (const list of Object.values(sc.pillars)) for (const [code, pts, mx] of list) if (pts <= mx * 0.4) (FIX_TRIGGERS[code] || []).forEach(f => fx.add(f));
    if (sc.lc.adf != null && sc.lc.depthFail) FIX_TRIGGERS.DEPTH.forEach(f => fx.add(f));
    if (sc.P === 'home' && ['W', 'SW'].includes(s.dir)) FIX_TRIGGERS.WEST.forEach(f => fx.add(f));
    const order = { 'Free': 0, 'Under €50': 1, 'Under €500': 2, 'A project': 3 };
    return [...fx].filter(id => FIXES[id]).map(id => { const f = FIXES[id]; return { id, title: f.title, cost: f.cost, pts: f.pts, pillar: f.pillar, approved: f.approved === true, approvedBy: f.approvedBy, approvedOn: f.approvedOn }; })
      .sort((a, b) => (order[a.cost] - order[b.cost]) || (b.pts - a.pts));
  }
  // What a person sees: only fixes a JEAME designer approved. preview = the internal designer review mode on
  // one phone, which also lists the drafts, marked as drafts.
  function visibleFixes(list, opts = {}) {
    const all = Array.isArray(list) ? list : [];
    const shown = all.filter(f => f && (f.approved === true || opts.preview === true));
    return { shown, waiting: all.filter(f => f && f.approved !== true).length };
  }

  // The worked example of Question Bank §9 (expected 54/100, Fair). Used by the self-test.
  function workedExample() {
    return {
      type: 'home', name: 'Worked example (studio)', area: 'Milan', hh: { c: 0, a: 1, g: 0, b: 0, k: 0 }, people: 1,
      room: { type: 'oneroom', depth: 7, width: 4, area: 28, ceil: 2.7, refl: 0.5 },
      windows: [{ w: 1.2, h: 1.5, s: 0.9 }, { w: 1.2, h: 1.5, s: 0.9 }], dir: 'N', obst: 'half',
      layout: 'one', totArea: 28,
      answers: {
        L3: '1', L4: '1', L5: '2', L6: '1', L7: '1',
        WXD: 'dry-closed', Q1: '38', WXN: 'dry-closed', NMODE: 'full', QN1: '33', QN2: '12', Q3: '2', Q4: '2', Q5: '4',
        ODIST: '15', OFLOOR: '3', OSTREET: 'no', OFROST: 'no', P4: '4', P1: '4', P2: '4', P3: '2', P5: '4',
        F2: '1', F3: '2', F4: '2', F5: '2',
        C1: '3', C2: '4', C3: '2', C4: '2', C5: '0',
      },
    };
  }
  function selfTest() {
    const sc = score(workedExample()), r = sc.res;
    const expect = { light: 6, quiet: 11, privacy: 18, flex: 8, conn: 11 };
    const errors = [];
    for (const k of PILLARS) if (r[k] !== expect[k]) errors.push(`${k}: got ${r[k]}, expected ${expect[k]}`);
    if (sc.total !== 54) errors.push(`total: got ${sc.total}, expected 54`);
    if (sc.band !== 'Fair') errors.push(`band: got ${sc.band}`);
    if (sc.sentence !== 'A real place to retreat, but struggles for daylight.') errors.push(`sentence: got "${sc.sentence}"`);
    if (Math.abs(sc.lc.adf - 1.36) > 0.01) errors.push(`ADF: got ${sc.lc.adf}`);
    if (Math.abs(sc.lc.ratio - 12.857) > 0.01) errors.push(`window-to-floor: got ${sc.lc.ratio}`);
    return { ok: errors.length === 0, errors, score: sc };
  }

  root.JEAMEEngine = {
    METHOD_VERSION, Q, FIXES, FIX_TRIGGERS, PILLARS, PILLAR_NAMES, SENT, ATMO, OBST, MILAN_DIRECT, ROOM_MIN, MAX,
    DEFAULT_CEIL, DEFAULT_SILL, bandFromElevation, maxOf, toNum, migrateHousehold, teenRoomsChanged, visibleFixes,
    lightCalc, l1Points, l2Points, household, legalMinimum, f1Points, privacyCalc, refugeCalc, inputPoints,
    score, bandName, sentence, workedExample, selfTest,
  };
})(typeof window !== 'undefined' ? window : globalThis);
