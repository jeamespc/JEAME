/* JEAME Index — phone sensors and open data.
   Everything is measured on the phone. What leaves it, and only after a tap:
   - nearby places: a ~5 km box around the location rounded to ~1 km, to OpenStreetMap (Overpass);
   - the map tool: the Leaflet code from unpkg.com and map tiles for the area you look at, from OpenStreetMap;
   - weather (OFF in the beta, app.js FLAGS.weatherLookup): the location rounded to ~1 km, to Open-Meteo.
   The camera and the microphone are read on the phone; no sound is ever recorded or kept (dev team, Dev report 2).
   Distances are worked out on the phone from the exact position, which is never sent or stored. */
(function (root) {
  'use strict';

  // ---------- Sound meter (A-weighted, LAeq + peaks) ----------
  // Level = 20·log10(RMS) of the raw samples (dBFS), corrected to A-weighting with the
  // spectrum of the same frame, plus a calibration offset (dBFS → dB SPL). The default offset is
  // a typical value for phone microphones; each phone should be calibrated once against a meter.
  const DEFAULT_OFFSET = 100;
  function aWeightPower(f) {
    if (f <= 0) return 0;
    const f2 = f * f;
    const ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
    const a = ra * Math.pow(10, 2.0 / 20);   // +2.00 dB normalises to 0 dB at 1 kHz
    return a * a;
  }

  class SoundMeter {
    constructor(opts) {
      this.offset = (opts && isFinite(opts.offset)) ? opts.offset : DEFAULT_OFFSET;
      this.peakThreshold = 45; this.mergeGap = 3000;
      this.onLevel = null;
      this.reset();
    }
    reset() {
      this.sumEnergy = 0; this.n = 0; this.level = null; this.max = null; this.min = null;
      this.peaks = 0; this.inPeak = false; this.lastPeakEnd = -Infinity; this.startedAt = null;
    }
    static supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext)); }
    async start() {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.an = this.ctx.createAnalyser();
      this.an.fftSize = 8192; this.an.smoothingTimeConstant = 0;
      src.connect(this.an);
      this.time = new Float32Array(this.an.fftSize);
      this.freq = new Float32Array(this.an.frequencyBinCount);
      const binHz = this.ctx.sampleRate / this.an.fftSize;
      this.w = new Float32Array(this.an.frequencyBinCount);
      for (let i = 0; i < this.w.length; i++) this.w[i] = aWeightPower(i * binHz);
      this.reset(); this.startedAt = performance.now();
      this.timer = setInterval(() => this.tick(), 125);
    }
    tick() {
      if (!this.an) return;
      this.an.getFloatTimeDomainData(this.time);
      let ss = 0; for (let i = 0; i < this.time.length; i++) ss += this.time[i] * this.time[i];
      const rms = Math.sqrt(ss / this.time.length);
      this.an.getFloatFrequencyData(this.freq);
      let pAll = 0, pA = 0;
      for (let i = 1; i < this.freq.length; i++) {
        const db = this.freq[i]; if (!isFinite(db)) continue;
        const p = Math.pow(10, db / 10); pAll += p; pA += p * this.w[i];
      }
      if (!(rms > 0) || !(pAll > 0) || !(pA > 0)) return;
      let L = 20 * Math.log10(rms) + 10 * Math.log10(pA / pAll) + this.offset;
      L = Math.max(20, Math.min(130, L));
      this.level = L;
      this.sumEnergy += Math.pow(10, L / 10); this.n++;
      this.max = this.max == null ? L : Math.max(this.max, L);
      this.min = this.min == null ? L : Math.min(this.min, L);
      const now = performance.now();
      if (L > this.peakThreshold) {
        if (!this.inPeak) { if (now - this.lastPeakEnd > this.mergeGap) this.peaks++; this.inPeak = true; }
      } else if (this.inPeak) { this.inPeak = false; this.lastPeakEnd = now; }
      if (this.onLevel) this.onLevel(this);
    }
    get laeq() { return this.n ? 10 * Math.log10(this.sumEnergy / this.n) : null; }
    get elapsed() { return this.startedAt ? (performance.now() - this.startedAt) / 1000 : 0; }
    stop() {
      clearInterval(this.timer); this.timer = null;
      try { this.stream && this.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { this.ctx && this.ctx.close(); } catch (e) {}
      this.an = null; this.stream = null; this.ctx = null;
    }
  }

  // ---------- Device orientation: compass heading and camera tilt ----------
  let orientationGranted = false;
  async function requestOrientation() {
    if (typeof DeviceOrientationEvent === 'undefined') throw new Error('This browser has no motion sensors.');
    if (typeof DeviceOrientationEvent.requestPermission === 'function' && !orientationGranted) {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') throw new Error('Motion and orientation access was not allowed.');
    }
    orientationGranted = true;
  }
  // Calls cb({heading, beta, gamma, alpha, absolute, accuracy}) on every reading. Returns an unsubscribe function.
  // iOS: heading = webkitCompassHeading (Apple: the compass direction, tilt-compensated; accuracy in degrees).
  // Android: heading from an absolute alpha (device top when flat); the skyline tool works out the camera's own
  // heading from alpha, beta and gamma (skyline.js cameraHeading).
  // heading is null when this event carries no compass direction (e.g. Android's relative stream);
  // callers keep the last real heading.
  function watchOrientation(cb) {
    const handler = e => {
      let heading = null;
      if (typeof e.webkitCompassHeading === 'number' && isFinite(e.webkitCompassHeading)) heading = e.webkitCompassHeading;          // iOS
      else if ((e.absolute === true || e.type === 'deviceorientationabsolute') && e.alpha != null) heading = (360 - e.alpha) % 360; // Android
      const absolute = e.absolute === true || e.type === 'deviceorientationabsolute';
      const accuracy = typeof e.webkitCompassAccuracy === 'number' && e.webkitCompassAccuracy >= 0 ? e.webkitCompassAccuracy : null;
      cb({ heading, beta: e.beta, gamma: e.gamma, alpha: e.alpha, absolute, ios: typeof e.webkitCompassHeading === 'number', accuracy });
    };
    window.addEventListener('deviceorientationabsolute', handler);
    window.addEventListener('deviceorientation', handler);
    return () => { window.removeEventListener('deviceorientationabsolute', handler); window.removeEventListener('deviceorientation', handler); };
  }
  const SECTORS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  function sectorOf(deg) { return SECTORS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]; }
  function circularMean(list) {
    let x = 0, y = 0; for (const d of list) { x += Math.cos(d * Math.PI / 180); y += Math.sin(d * Math.PI / 180); }
    return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  }

  // ---------- Camera ----------
  // The back camera, video only (never sound). iOS: the video must be playsinline and muted, and this must run from a tap.
  // A phone without a back camera falls back to any camera, and says so (stop.facing). Returns a stop function that
  // ends every track. Errors carry a friendly message and a code: 'nocam' | 'denied' | 'busy' | 'insecure'.
  const camErr = (code, msg) => Object.assign(new Error(msg), { code });
  async function startCamera(video) {
    if (!root.isSecureContext) throw camErr('insecure', 'The camera only works on a secure (https) page.');
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) throw camErr('nocam', 'This browser can’t use the camera here. Add a photo instead.');
    let stream;
    const tries = [
      { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: true, audio: false },
    ];
    for (let k = 0; k < tries.length && !stream; k++) {
      try { stream = await navigator.mediaDevices.getUserMedia(tries[k]); }
      catch (e) {
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw camErr('denied', 'Camera access is off. Allow it in the browser settings, or add a photo instead.');
        if (e && e.name === 'NotReadableError') throw camErr('busy', 'Another app is using the camera. Close it and try again.');
        if (k === tries.length - 1) throw camErr('nocam', 'No camera found. Add a photo instead.');
      }
    }
    stream.getAudioTracks().forEach(t => t.stop());   // never sound
    video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.muted = true; video.playsInline = true;
    video.srcObject = stream;
    // play() can wait for ever (no first frame, a hidden tab): never let that hold a running camera
    await Promise.race([video.play().catch(() => {}), new Promise(r => setTimeout(r, 3000))]);
    const track = stream.getVideoTracks()[0], st = track && track.getSettings ? track.getSettings() : {};
    const stop = () => { stream.getTracks().forEach(t => t.stop()); if (video.srcObject === stream) video.srcObject = null; };
    stop.facing = st.facingMode || null;   // 'user' means only a front camera was found
    stop.stream = stream;
    return stop;
  }

  // ---------- Location ----------
  function getLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('Location is not available in this browser.'));
      navigator.geolocation.getCurrentPosition(
        p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
        e => reject(new Error(e.code === 1 ? 'Location access was not allowed.' : 'Could not get your location. Try again near a window.')),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    });
  }
  const round2 = v => Math.round(v * 100) / 100;   // ~1 km

  // ---------- Weather (Open-Meteo, no key) ----------
  async function weatherNow(loc) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${round2(loc.lat)}&longitude=${round2(loc.lon)}&current=precipitation,rain,showers,wind_speed_10m&wind_speed_unit=kmh&timezone=auto`;
    const r = await fetch(url); if (!r.ok) throw new Error('Weather service did not answer.');
    const j = await r.json(), c = j.current || {};
    const wet = (c.precipitation || 0) > 0 || (c.rain || 0) > 0 || (c.showers || 0) > 0;
    const wind = c.wind_speed_10m;
    return { wet, wind, windy: wind > 18, time: c.time, kind: wet ? 'rain' : (wind > 18 ? 'wind' : 'dry') };
  }

  // ---------- Nearby places (OpenStreetMap via Overpass) ----------
  // Public Overpass servers, tried in order. The main one can queue a request for 30-45 s; the mirrors
  // sometimes answer at once with an error page instead of data, so every answer is checked before use.
  const OVERPASS = [
    ['https://overpass-api.de/api/interpreter', 50000],
    ['https://overpass.private.coffee/api/interpreter', 25000],
    ['https://overpass.kumi.systems/api/interpreter', 25000],
  ];
  const DETOUR = 1.25, WALK_M_PER_MIN = 80;   // JEAME assumptions: streets add ~25% to the straight line; 4.8 km/h
  const FOOD = 'supermarket|convenience|greengrocer|grocery|bakery|butcher|deli|general|food|health_food|organic|frozen_food|cheese|seafood|pasta|farm|dairy';
  function bbox(lat, lon, dLat, dLon) { return `${(lat - dLat).toFixed(4)},${(lon - dLon).toFixed(4)},${(lat + dLat).toFixed(4)},${(lon + dLon).toFixed(4)}`; }
  async function overpass(query) {
    let lastErr;
    for (const [url, wait] of OVERPASS) {
      // never hang: give each server a time limit, then try the next one
      const ctl = 'AbortController' in window ? new AbortController() : null;
      const timer = ctl && setTimeout(() => ctl.abort(), wait);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl ? ctl.signal : undefined });
        if (!r.ok) { lastErr = new Error(r.status === 429 || r.status >= 500 ? `The map data service is busy (${r.status}). Try again in a minute.` : `The map data service refused the request (${r.status}).`); continue; }
        const text = await r.text();
        let data = null; try { data = JSON.parse(text); } catch (e) {}
        // a server with a broken database answers 200 with an HTML error page, or JSON with a "remark"
        if (data && Array.isArray(data.elements) && !(data.remark && /error/i.test(data.remark) && !data.elements.length)) return data;
        lastErr = new Error('The map data service is having trouble. Try again in a minute.');
      } catch (e) {
        lastErr = e && e.name === 'AbortError' ? new Error('The map data service took too long to answer. Try again in a minute.') : new Error('Could not reach the map data service. Check the connection.');
      } finally { if (timer) clearTimeout(timer); }
    }
    throw lastErr || new Error('The map data service did not answer.');
  }
  function metres(a, b) {   // haversine
    const R = 6371000, toR = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // distance from point p to a closed ring (0 if inside), local flat projection in metres
  function distToRing(p, ring) {
    if (!ring || ring.length < 2) return Infinity;
    const k = Math.cos(p.lat * Math.PI / 180), M = 111320;
    const pts = ring.map(q => [(q.lon - p.lon) * M * k, (q.lat - p.lat) * M]);
    let inside = false, best = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if (((yi > 0) !== (yj > 0)) && (0 < (xj - xi) * (0 - yi) / (yj - yi) + xi)) inside = !inside;
      const dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, -(xi * dx + yi * dy) / L2)) : 0;
      const cx = xi + t * dx, cy = yi + t * dy;
      best = Math.min(best, Math.hypot(cx, cy));
    }
    return inside ? 0 : best;
  }
  function elementRings(el) {
    if (el.geometry) return [el.geometry];
    if (el.members) return el.members.filter(m => m.geometry && (m.role === 'outer' || m.role === '')).map(m => m.geometry);
    return [];
  }
  const minutes = m => m * DETOUR / WALK_M_PER_MIN;

  async function nearby(loc) {
    const lat = round2(loc.lat), lon = round2(loc.lon);
    // Search only as far as the answers need, from the rounded point (up to ~0.005° away from the phone):
    // parks up to a 20-minute walk (~1.3 km straight line), shops, pharmacy and stops up to 10 minutes (~0.7 km).
    const big = bbox(lat, lon, 0.017, 0.022), small = bbox(lat, lon, 0.0115, 0.0142);
    const q = `[out:json][timeout:25];
(
  way["leisure"="park"](${big}); relation["leisure"="park"](${big});
  way["leisure"="garden"]["access"~"^(yes|permissive|public)$"](${big});
  relation["leisure"="garden"]["access"~"^(yes|permissive|public)$"](${big});
)->.parks;
.parks out geom;
(
  node["shop"~"^(${FOOD})$"](${small}); way["shop"~"^(${FOOD})$"](${small});
  node["amenity"~"^(pharmacy|marketplace)$"](${small}); way["amenity"~"^(pharmacy|marketplace)$"](${small});
  node["highway"="bus_stop"](${small});
  node["railway"~"^(tram_stop|station|halt|subway_entrance)$"](${small});
  node["public_transport"~"^(stop_position|platform)$"](${small});
)->.pois;
.pois out center tags;`;
    const data = await overpass(q);
    const here = { lat: loc.lat, lon: loc.lon };
    let park = null;
    const cats = { food: null, pharmacy: null, transport: null };
    for (const el of data.elements || []) {
      const t = el.tags || {};
      if (t.leisure === 'park' || t.leisure === 'garden') {
        let d = Infinity; for (const ring of elementRings(el)) d = Math.min(d, distToRing(here, ring));
        if (isFinite(d) && (!park || d < park.d)) park = { d, name: t.name || (t.leisure === 'park' ? 'Unnamed park' : 'Public garden') };   // d rounded below
        continue;
      }
      const c = el.center || (el.lat != null ? { lat: el.lat, lon: el.lon } : null); if (!c) continue;
      const d = metres(here, c);
      let cat = null;
      if (t.amenity === 'pharmacy') cat = 'pharmacy';
      else if (t.shop || t.amenity === 'marketplace') cat = 'food';
      else if (t.highway === 'bus_stop' || t.railway || t.public_transport) cat = 'transport';
      if (!cat) continue;
      if (!cats[cat] || d < cats[cat].d) {
        const kind = t.railway === 'subway_entrance' || t.station === 'subway' ? 'Metro' : t.railway === 'tram_stop' ? 'Tram stop' : t.railway ? 'Station' : cat === 'transport' ? 'Stop' : '';
        cats[cat] = { d, name: t.name || (cat === 'food' ? (t.shop ? t.shop.replace(/_/g, ' ') : 'Market') : cat === 'pharmacy' ? 'Pharmacy' : kind) };
      }
    }
    // Only rounded numbers are kept with the scan (legal R49): distances to 50 m, walking times to the minute.
    const keep = x => x ? { name: x.name, d: Math.round(x.d / 50) * 50, min: Math.max(1, Math.round(minutes(x.d))) } : null;
    const out = { park: keep(park) };
    for (const k of Object.keys(cats)) out[k] = keep(cats[k]);
    out.count = (data.elements || []).length;
    return out;
  }

  // ---------- Screen wake lock (for a full-night reading) ----------
  async function keepAwake() {
    try { if ('wakeLock' in navigator) { const l = await navigator.wakeLock.request('screen'); return () => l.release().catch(() => {}); } } catch (e) {}
    return () => {};
  }

  // ---------- Leaflet (map tool), loaded only when used ----------
  let leafletPromise = null;
  function loadLeaflet() {
    if (root.L) return Promise.resolve(root.L);
    if (leafletPromise) return leafletPromise;
    leafletPromise = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='; css.crossOrigin = '';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      js.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='; js.crossOrigin = '';
      js.onload = () => resolve(root.L); js.onerror = () => { leafletPromise = null; reject(new Error('The map could not load. Check the connection.')); };
      document.head.appendChild(js);
    });
    return leafletPromise;
  }

  root.JEAMESensors = {
    DEFAULT_OFFSET, SoundMeter, aWeightPower,
    requestOrientation, watchOrientation, sectorOf, circularMean, SECTORS,
    startCamera, getLocation, weatherNow, nearby, metres, distToRing, minutes, DETOUR, WALK_M_PER_MIN,
    keepAwake, loadLeaflet,
  };
})(typeof window !== 'undefined' ? window : globalThis);
