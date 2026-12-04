// Progress storage, profiles and share codes. No server: everything lives in localStorage.
(function () {
  const KEY = 'gta6hub.v1';

  function blank(name) {
    return { name, done: {}, counters: {}, pins: {} };
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.profiles && Object.keys(raw.profiles).length) return raw;
    } catch (e) { /* fall through */ }
    return { active: 'Player 1', profiles: { 'Player 1': blank('Player 1') }, friends: {} };
  }

  let state = load();
  state.friends = state.friends || {};
  const listeners = [];

  function save() {
    localStorage.setItem(KEY, JSON.stringify(state));
    listeners.forEach((fn) => fn());
  }

  const P = {
    onChange(fn) { listeners.push(fn); },
    profiles() { return Object.keys(state.profiles); },
    activeName() { return state.active; },
    active() { return state.profiles[state.active]; },
    setActive(name) { if (state.profiles[name]) { state.active = name; save(); } },
    addProfile(name) {
      name = (name || '').trim();
      if (!name || state.profiles[name]) return false;
      state.profiles[name] = blank(name);
      state.active = name;
      save();
      return true;
    },
    deleteProfile(name) {
      if (Object.keys(state.profiles).length < 2) return false;
      delete state.profiles[name];
      if (state.active === name) state.active = Object.keys(state.profiles)[0];
      save();
      return true;
    },
    isDone(id, prof) { return !!(prof || P.active()).done[id]; },
    toggle(id) {
      const p = P.active();
      if (p.done[id]) delete p.done[id]; else p.done[id] = Date.now();
      save();
    },
    count(id, prof) { return (prof || P.active()).counters[id] || 0; },
    setCount(id, n, max) {
      n = Math.max(0, Math.floor(Number(n) || 0));
      if (max) n = Math.min(n, max);
      const p = P.active();
      if (n) p.counters[id] = n; else delete p.counters[id];
      save();
    },
    // Pins a player placed themselves (stored per device, shared via export)
    pin(id) { return P.active().pins[id] || null; },
    setPin(id, xy) {
      const p = P.active();
      if (xy) p.pins[id] = xy; else delete p.pins[id];
      save();
    },

    // ---------- export / import ----------
    exportJSON() {
      return JSON.stringify({ format: 'gta6hub-progress', version: 1, profile: P.active() }, null, 2);
    },
    importJSON(text) {
      const obj = JSON.parse(text);
      const prof = obj.profile || obj;
      if (!prof || !prof.name || typeof prof.done !== 'object') throw new Error('Not a progress file');
      let name = prof.name;
      if (state.profiles[name] && !confirm(`Overwrite the existing player "${name}"?`)) {
        name = prompt('Import under a new name:', name + ' (imported)');
        if (!name) return null;
      }
      state.profiles[name] = { name, done: prof.done || {}, counters: prof.counters || {}, pins: prof.pins || {} };
      state.active = name;
      save();
      return name;
    },

    // ---------- share codes (compressed, URL-safe) ----------
    async shareCode() {
      const p = P.active();
      const payload = JSON.stringify({ n: p.name, d: Object.keys(p.done), c: p.counters });
      return 'G6' + (await compress(payload));
    },
    async decodeShare(code) {
      code = code.trim();
      if (code.includes('share=')) code = decodeURIComponent(code.split('share=')[1].split('&')[0]);
      if (!code.startsWith('G6')) throw new Error('That does not look like a share code');
      const obj = JSON.parse(await decompress(code.slice(2)));
      const done = {};
      (obj.d || []).forEach((id) => { done[id] = 1; });
      return { name: obj.n || 'Friend', done, counters: obj.c || {}, pins: {} };
    },
    friends() { return state.friends; },
    addFriend(prof) { state.friends[prof.name] = Object.assign(prof, { updated: Date.now() }); save(); },
    removeFriend(name) { delete state.friends[name]; save(); },
  };

  function b64url(bytes) {
    let s = '';
    bytes.forEach((b) => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
  }
  async function compress(text) {
    const bytes = new TextEncoder().encode(text);
    if (!window.CompressionStream) return 'u' + b64url(bytes);
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return 'z' + b64url(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  async function decompress(code) {
    const mode = code[0];
    const bytes = unb64url(code.slice(1));
    if (mode === 'u') return new TextDecoder().decode(bytes);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }

  window.Progress = P;
})();
