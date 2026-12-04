// GTA VI Completion Hub: renders the data files, the map, missables and the friends page.
(async function () {
  const P = window.Progress;
  const view = document.getElementById('view');
  const tabsEl = document.getElementById('tabs');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const config = await fetchJSON('data/config.json');
  const categories = await Promise.all(config.dataFiles.map(fetchJSON));
  const missables = await fetchJSON(config.missablesFile);
  const itemIndex = {};
  categories.forEach((cat) => cat.items.forEach((it) => { it._cat = cat; itemIndex[it.id] = it; }));

  const ui = { tab: 'overview', filters: {}, placing: null, focus: null };

  async function fetchJSON(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error('Could not load ' + url);
    return r.json();
  }

  // ---------- progress maths ----------
  // Counter value: either typed in by the player, or worked out from other ticks (auto)
  function countOf(it, prof) {
    const a = it.auto;
    if (!a) return P.count(it.id, prof);
    let n = 0;
    const cats = a.categories || (a.category ? [a.category] : []);
    cats.forEach((cid) => {
      const cat = categories.find((c) => c.category === cid);
      if (cat) cat.items.forEach((x) => { if (x.type !== 'counter' && (!a.type || x.type === a.type) && P.isDone(x.id, prof)) n++; });
    });
    (a.counters || (a.counter ? [a.counter] : [])).forEach((cid) => { if (itemIndex[cid]) n += P.count(cid, prof); });
    return n;
  }
  const goalOf = (it) => it.target || it.total;
  const isComplete = (it, prof) => (it.type === 'counter' ? countOf(it, prof) >= goalOf(it) : P.isDone(it.id, prof));

  // Each entry is worth 1; counters count as the fraction done toward their goal
  function catProgress(cat, prof) {
    let done = 0, frac = 0;
    cat.items.forEach((it) => {
      if (isComplete(it, prof)) done += 1;
      frac += it.type === 'counter' ? Math.min(countOf(it, prof) / goalOf(it), 1) : (P.isDone(it.id, prof) ? 1 : 0);
    });
    const total = cat.items.length;
    return { done, total, pct: total ? Math.floor((frac / total) * 100) : 0 };
  }
  function missProgress(prof) {
    let done = 0, total = 0;
    missables.chapters.forEach((ch) => ch.items.forEach((it) => { total++; if (P.isDone(it.id, prof)) done++; }));
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  const bar = (pct) => `<div class="bar"><span style="width:${pct}%"></span></div>`;

  // ---------- tabs ----------
  function tabs() {
    const list = [['overview', '🏠 Overview']]
      .concat(categories.map((c) => [c.category, `${c.icon || ''} ${c.title}`]))
      .concat([['missables', '⏳ Missables by Chapter'], ['map', '📍 Map'], ['friends', '👥 Friends & Sharing']]);
    tabsEl.innerHTML = list.map(([id, label]) =>
      `<button data-tab="${id}" class="${ui.tab === id ? 'active' : ''}">${esc(label)}</button>`).join('');
  }
  tabsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b) go(b.dataset.tab);
  });
  function go(tab, opts) {
    ui.tab = tab;
    Object.assign(ui, opts || {});
    location.hash = tab;
    render();
    window.scrollTo(0, 0);
  }

  // ---------- profile selector ----------
  const profileSelect = document.getElementById('profileSelect');
  function renderProfiles() {
    profileSelect.innerHTML = P.profiles().map((n) =>
      `<option ${n === P.activeName() ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }
  profileSelect.addEventListener('change', () => P.setActive(profileSelect.value));
  document.getElementById('newProfileBtn').addEventListener('click', () => {
    const name = prompt('Name for the new player (e.g. your gamertag):');
    if (name && !P.addProfile(name)) alert('That name is empty or already used.');
  });

  // ---------- render ----------
  function render() {
    tabs();
    renderProfiles();
    if (ui.tab !== 'map' && mapState.map) { mapState.map.remove(); mapState.map = null; }
    const cat = categories.find((c) => c.category === ui.tab);
    if (ui.tab === 'overview') renderOverview();
    else if (cat) renderCategory(cat);
    else if (ui.tab === 'missables') renderMissables();
    else if (ui.tab === 'map') renderMap();
    else if (ui.tab === 'friends') renderFriends();
    else { ui.tab = 'overview'; renderOverview(); }
  }

  function renderOverview() {
    const m = missProgress();
    view.innerHTML = `
      <section class="hero">
        <h2>Hey ${esc(P.activeName())} 👋</h2>
        <p>Tick things off as you go. Overviews stay spoiler-light; open a guide only when you want the step-by-step.</p>
      </section>
      <section class="grid">
        ${categories.map((c) => {
          const p = catProgress(c);
          return `<button class="tile" data-go="${c.category}">
            <span class="tile-icon">${c.icon || ''}</span>
            <strong>${esc(c.title)}</strong>
            <span class="muted">${p.done} / ${p.total}</span>${bar(p.pct)}
            <small>${esc(c.description)}</small></button>`;
        }).join('')}
        <button class="tile warn" data-go="missables">
          <span class="tile-icon">⏳</span><strong>Missables by Chapter</strong>
          <span class="muted">${m.done} / ${m.total}</span>${bar(m.pct)}
          <small>Things you can only do in a certain chapter. Check before each point of no return.</small></button>
      </section>`;
    view.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  }

  function renderCategory(cat) {
    const f = ui.filters[cat.category] = ui.filters[cat.category] || { q: '', group: '', status: 'all', chapter: '' };
    const groupKey = cat.items.some((i) => i.group) ? 'group' : cat.items.some((i) => i.region) ? 'region' : cat.items.some((i) => i.character) ? 'character' : cat.items.some((i) => i.set) ? 'set' : 'area';
    const groups = [...new Set(cat.items.map((i) => i[groupKey]).filter(Boolean))].sort();
    const chapters = [...new Set(cat.items.map((i) => i.chapter).filter(Boolean))].sort();
    const p = catProgress(cat);
    const items = cat.items.filter((it) => {
      if (f.group && it[groupKey] !== f.group) return false;
      if (f.chapter && String(it.chapter) !== f.chapter) return false;
      const done = isComplete(it);
      if (f.status === 'todo' && done) return false;
      if (f.status === 'done' && !done) return false;
      if (f.q) {
        const hay = [it.name, it.group, it.area, it.region, it.character, it.set, it.overview].join(' ').toLowerCase();
        if (!hay.includes(f.q.toLowerCase())) return false;
      }
      return true;
    });

    view.innerHTML = `
      <section class="cat-head">
        <h2>${cat.icon || ''} ${esc(cat.title)} <span class="muted">${p.done} / ${p.total}</span></h2>
        ${bar(p.pct)}
        <p>${esc(cat.description)}</p>
        <div class="filters">
          <input type="search" id="fq" placeholder="Search…" value="${esc(f.q)}">
          <select id="fg"><option value="">All ${esc(groupKey === 'set' ? 'sets' : (groupKey === 'group' ? (cat.groupLabel || 'group') : groupKey) + 's')}</option>
            ${groups.map((g) => `<option ${g === f.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
          ${chapters.length ? `<select id="fc"><option value="">All chapters</option>
            ${chapters.map((c) => `<option value="${c}" ${String(c) === f.chapter ? 'selected' : ''}>Chapter ${c}</option>`).join('')}</select>` : ''}
          <select id="fs">
            <option value="all" ${f.status === 'all' ? 'selected' : ''}>All</option>
            <option value="todo" ${f.status === 'todo' ? 'selected' : ''}>Not done</option>
            <option value="done" ${f.status === 'done' ? 'selected' : ''}>Done</option>
          </select>
          <span class="muted">${items.length} shown</span>
        </div>
      </section>
      <section class="list">${items.map(itemCard).join('') || '<p class="muted">Nothing matches these filters.</p>'}</section>`;

    const rerender = () => renderCategory(cat);
    view.querySelector('#fq').addEventListener('input', (e) => { f.q = e.target.value; clearTimeout(ui.t); ui.t = setTimeout(() => { rerender(); const el = view.querySelector('#fq'); el.focus(); el.setSelectionRange(f.q.length, f.q.length); }, 200); });
    view.querySelector('#fg').addEventListener('change', (e) => { f.group = e.target.value; rerender(); });
    view.querySelector('#fs').addEventListener('change', (e) => { f.status = e.target.value; rerender(); });
    const fc = view.querySelector('#fc');
    if (fc) fc.addEventListener('change', (e) => { f.chapter = e.target.value; rerender(); });
    bindItemEvents(view);
    if (ui.focus) {
      const el = document.getElementById('item-' + ui.focus);
      if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }
      ui.focus = null;
    }
  }

  function itemCard(it) {
    const isCounter = it.type === 'counter';
    const done = isComplete(it);
    const badges = [];
    if (it.group) badges.push(it.group);
    if (it.region) badges.push(it.region);
    if (it.area) badges.push('📍 ' + it.area);
    if (it.set && it.type !== 'set') badges.push('🃏 ' + it.set);
    if (it.character) badges.push('👤 ' + it.character);
    if (it.chapter) badges.push('Chapter ' + it.chapter + '+');
    if (it.playable) badges.push(it.playable + ' only');
    const miss = it.missable ? `<div class="missable">⚠️ Missable: finish in Chapter ${it.missable.chapter} before <b>${esc(it.missable.before)}</b>${it.missable.note ? '. ' + esc(it.missable.note) : ''}</div>` : '';
    const hasPin = it.map || P.pin(it.id);
    const goalTxt = it.target && it.target !== it.total ? ` <small class="muted">(${it.target.toLocaleString()} for 100%)</small>` : '';
    const control = isCounter && it.auto
      ? `<div class="counter"><b>${countOf(it).toLocaleString()}</b><span>/ ${goalOf(it).toLocaleString()} needed</span> <span class="auto" title="Filled in from what you tick in the other sections">AUTO</span></div>`
      : isCounter
      ? `<div class="counter"><button data-dec="${it.id}">−</button>
           <input type="number" min="0" max="${it.total}" value="${P.count(it.id)}" data-count="${it.id}">
           <span>/ ${it.total.toLocaleString()}${goalTxt}</span>
           <button data-inc="${it.id}">+</button></div>`
      : `<input type="checkbox" class="check" data-toggle="${it.id}" ${done ? 'checked' : ''} aria-label="Mark ${esc(it.name)} done">`;
    return `<article class="item ${done ? 'done' : ''}" id="item-${it.id}">
      <div class="item-main">
        ${isCounter ? '' : control}
        <div class="item-body">
          <h3>${esc(it.name)}</h3>
          <div class="badges">${badges.map((b) => `<span>${esc(b)}</span>`).join('')}</div>
          <p>${esc(it.overview)}</p>
          ${it.start ? `<p class="start"><b>Where it starts:</b> ${esc(it.start)}</p>` : ''}
          ${miss}
          ${isCounter ? control : ''}
          <details class="guide" id="g-${it.id}"><summary>Show step-by-step guide (spoilers)</summary>
            <ol>${(it.guide || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
            ${it.sources ? `<p class="sources">Sources: ${it.sources.map((s) => `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(new URL(s).hostname.replace('www.', ''))}</a>`).join(', ')}</p>` : ''}
          </details>
          <div class="item-actions">
            ${hasPin ? `<button data-showmap="${it.id}">📍 Show on map</button>` : ''}
            ${isCounter ? '' : `<button data-place="${it.id}">${hasPin ? 'Move my pin' : '➕ Add a map pin'}</button>`}
          </div>
        </div>
      </div>
    </article>`;
  }

  function bindItemEvents(root) {
    root.querySelectorAll('[data-toggle]').forEach((el) => el.addEventListener('change', () => P.toggle(el.dataset.toggle)));
    root.querySelectorAll('[data-count]').forEach((el) => el.addEventListener('change', () => P.setCount(el.dataset.count, el.value, itemIndex[el.dataset.count].total)));
    root.querySelectorAll('[data-inc]').forEach((el) => el.addEventListener('click', () => { const id = el.dataset.inc; P.setCount(id, P.count(id) + 1, itemIndex[id].total); }));
    root.querySelectorAll('[data-dec]').forEach((el) => el.addEventListener('click', () => { const id = el.dataset.dec; P.setCount(id, P.count(id) - 1); }));
    root.querySelectorAll('[data-showmap]').forEach((el) => el.addEventListener('click', () => go('map', { mapFocus: el.dataset.showmap })));
    root.querySelectorAll('[data-place]').forEach((el) => el.addEventListener('click', () => go('map', { placing: el.dataset.place })));
  }

  // ---------- missables ----------
  function renderMissables() {
    const extra = {};
    categories.forEach((c) => c.items.forEach((it) => { if (it.missable) (extra[it.missable.chapter] = extra[it.missable.chapter] || []).push(it); }));
    const m = missProgress();
    view.innerHTML = `
      <section class="cat-head">
        <h2>⏳ Missables by Chapter <span class="muted">${m.done} / ${m.total}</span></h2>${bar(m.pct)}
        <p>${esc(missables.note)}</p>
      </section>
      ${missables.chapters.map((ch) => {
        const done = ch.items.filter((i) => P.isDone(i.id)).length;
        const linked = extra[ch.chapter] || [];
        return `<details class="chapter" id="ch-${ch.chapter}" ${done < ch.items.length ? 'open' : ''}>
          <summary><span class="ch-num">${ch.chapter}</span> ${esc(ch.title)}
            <span class="muted">${done} / ${ch.items.length}</span>
            <span class="ponr">Point of no return: <b>${esc(ch.pointOfNoReturn)}</b></span></summary>
          <ul class="miss-list">${ch.items.map((i) => `<li class="${P.isDone(i.id) ? 'done' : ''}">
            <label><input type="checkbox" data-toggle="${i.id}" ${P.isDone(i.id) ? 'checked' : ''}>
            <span><b>${esc(i.name)}</b><br><span class="spoiler" tabindex="0" title="Click to reveal">${esc(i.detail)}</span></span></label></li>`).join('')}</ul>
          ${linked.length ? `<p class="muted">Also flagged as missable in other sections:</p><ul class="linked">${linked.map((it) =>
            `<li><a href="#" data-jump="${it.id}">${esc(it.name)}</a> <span class="muted">(${esc(it._cat.title)})</span> ${P.isDone(it.id) ? '✅' : ''}</li>`).join('')}</ul>` : ''}
        </details>`;
      }).join('')}
      <p class="sources">Sources: ${missables.sources.map((s) => `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(new URL(s).hostname.replace('www.', ''))}</a>`).join(', ')}</p>`;
    bindItemEvents(view);
    view.querySelectorAll('.spoiler').forEach((el) => el.addEventListener('click', (e) => {
      // First click reveals the text without ticking the checkbox it sits in
      if (!el.classList.contains('revealed')) { e.preventDefault(); el.classList.add('revealed'); }
    }));
    view.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const it = itemIndex[a.dataset.jump];
      go(it._cat.category, { focus: it.id });
    }));
  }

  // ---------- map ----------
  const mapState = { map: null, layers: {}, size: null, image: null };
  async function pickImage() {
    if (mapState.image) return;
    const ok = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = config.map.image; });
    if (ok) {
      mapState.image = config.map.image;
      mapState.size = { w: config.map.width || ok.naturalWidth, h: config.map.height || ok.naturalHeight };
      mapState.custom = true;
    } else {
      mapState.image = config.map.fallbackImage;
      mapState.size = { w: 4096, h: 4096 };
      mapState.custom = false;
    }
  }
  const toLatLng = (xy) => [mapState.size.h - xy.y, xy.x];
  const toXY = (ll) => ({ x: Math.round(ll.lng), y: Math.round(mapState.size.h - ll.lat) });

  async function renderMap() {
    await pickImage();
    const visible = ui.mapCats || (ui.mapCats = Object.fromEntries(categories.map((c) => [c.category, true])));
    const placing = ui.placing ? itemIndex[ui.placing] : null;
    view.innerHTML = `
      <section class="map-wrap">
        <aside class="map-side">
          <h2>📍 Map</h2>
          ${mapState.custom ? '' : `<p class="note">You're seeing a placeholder. Put your own map image at <code>${esc(config.map.image)}</code> and set its size in <code>data/config.json</code>. See the README.</p>`}
          ${placing ? `<div class="placing">Click the map to place a pin for <b>${esc(placing.name)}</b>. <button id="cancelPlace">Cancel</button></div>` : ''}
          <h3>Show</h3>
          ${categories.map((c) => `<label class="row"><input type="checkbox" data-mapcat="${c.category}" ${visible[c.category] ? 'checked' : ''}> ${c.icon || ''} ${esc(c.title)}</label>`).join('')}
          <label class="row"><input type="checkbox" id="hideDone" ${ui.hideDone ? 'checked' : ''}> Hide completed</label>
          <p class="muted small">Pins come from the data files (shared with everyone) or from pins you place yourself (saved on this device and in your export). No coordinates ship with the data yet (we don't guess locations), so add pins as you find things and share them.</p>
          <div id="pinCount" class="muted small"></div>
          ${mapState.custom && config.map.attribution ? `<p class="muted small">${esc(config.map.attribution)}</p>` : ''}
        </aside>
        <div id="map"></div>
      </section>`;
    view.querySelectorAll('[data-mapcat]').forEach((el) => el.addEventListener('change', () => { visible[el.dataset.mapcat] = el.checked; drawPins(); }));
    view.querySelector('#hideDone').addEventListener('change', (e) => { ui.hideDone = e.target.checked; drawPins(); });
    const cancel = view.querySelector('#cancelPlace');
    if (cancel) cancel.addEventListener('click', () => { ui.placing = null; renderMap(); });

    const { w, h } = mapState.size;
    const bounds = [[0, 0], [h, w]];
    const map = L.map('map', { crs: L.CRS.Simple, minZoom: -4, maxZoom: 3, zoomSnap: 0.25, attributionControl: true });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    if (mapState.custom && config.map.attribution) map.attributionControl.addAttribution(esc(config.map.attribution));
    L.imageOverlay(mapState.image, bounds).addTo(map);
    map.fitBounds(bounds);
    map.setMaxBounds(L.latLngBounds(bounds).pad(0.2));
    mapState.map = map;
    mapState.pins = L.layerGroup().addTo(map);

    map.on('click', (e) => {
      if (!ui.placing) return;
      const xy = toXY(e.latlng);
      const id = ui.placing;
      P.setPin(id, xy);
      ui.placing = null;
      ui.mapFocus = id;
      const pl = view.querySelector('.placing');
      if (pl) pl.remove();
      showSnippet(itemIndex[id], xy);
    });
    drawPins();
  }

  function drawPins() {
    if (!mapState.map) return;
    mapState.pins.clearLayers();
    let n = 0;
    categories.forEach((c) => {
      if (!ui.mapCats[c.category]) return;
      c.items.forEach((it) => {
        const xy = P.pin(it.id) || it.map;
        if (!xy) return;
        const done = isComplete(it);
        if (ui.hideDone && done) return;
        n++;
        const icon = L.divIcon({ className: 'pin' + (done ? ' pin-done' : '') + (P.pin(it.id) ? ' pin-mine' : ''), html: `<span>${c.icon || '•'}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] });
        const mk = L.marker(toLatLng(xy), { icon }).addTo(mapState.pins);
        mk.bindPopup(`<b>${esc(it.name)}</b><br>${esc(it.overview)}<br>
          <label><input type="checkbox" class="popcheck" data-id="${it.id}" ${P.isDone(it.id) ? 'checked' : ''} ${it.type === 'counter' ? 'disabled' : ''}> Done</label>
          · <a href="#" class="popopen" data-id="${it.id}">Open guide</a>`);
        mk.on('popupopen', (e) => {
          const el = e.popup.getElement();
          const cb = el.querySelector('.popcheck');
          if (cb) cb.addEventListener('change', () => P.toggle(it.id));
          el.querySelector('.popopen').addEventListener('click', (ev) => { ev.preventDefault(); go(c.category, { focus: it.id }); });
        });
        if (ui.mapFocus === it.id) { mapState.map.setView(toLatLng(xy), 1); setTimeout(() => mk.openPopup(), 50); }
      });
    });
    ui.mapFocus = null;
    const pc = document.getElementById('pinCount');
    if (pc) pc.textContent = `${n} pin${n === 1 ? '' : 's'} on the map.`;
  }

  function showSnippet(it, xy) {
    const file = config.dataFiles.find((f) => f.includes(it._cat.category)) || 'the data file';
    dialog(`<h3>Pin saved for ${esc(it.name)}</h3>
      <p>It's saved on this device for your player. To share it with everyone, set this on the entry with id <code>${esc(it.id)}</code> in <code>${esc(file)}</code>:</p>
      <pre>"map": { "x": ${xy.x}, "y": ${xy.y} }</pre>
      <menu><button value="ok">Got it</button></menu>`);
  }

  function dialog(html) {
    const d = document.getElementById('dialog');
    document.getElementById('dialogBody').innerHTML = html;
    d.showModal();
  }

  // ---------- friends & sharing ----------
  async function renderFriends() {
    const friends = P.friends();
    const people = [{ name: P.activeName() + ' (you)', prof: P.active() }]
      .concat(Object.values(friends).map((f) => ({ name: f.name, prof: f, friend: true })));
    view.innerHTML = `
      <section class="cat-head"><h2>👥 Friends & Sharing</h2>
        <p>Progress lives in your browser. Share a code (or link) with friends so they can compare, and export a file to back up or move to another device.</p></section>
      <section class="cards2">
        <div class="panel">
          <h3>Your share code</h3>
          <textarea id="myCode" readonly rows="4">Generating…</textarea>
          <div class="row-btns"><button id="copyCode">Copy code</button><button id="copyLink">Copy share link</button></div>
        </div>
        <div class="panel">
          <h3>Add a friend</h3>
          <textarea id="friendCode" rows="4" placeholder="Paste a friend's code or link"></textarea>
          <div class="row-btns"><button id="addFriend">Add / update friend</button></div>
          <p id="friendMsg" class="muted small"></p>
        </div>
        <div class="panel">
          <h3>Backup</h3>
          <p class="muted small">Exports the current player, including pins you've placed.</p>
          <div class="row-btns"><button id="exportBtn">Export file</button>
          <label class="filebtn">Import file<input type="file" id="importFile" accept="application/json,.json" hidden></label>
          <button id="deleteProfile" class="danger">Delete this player</button></div>
        </div>
      </section>
      <section>
        <h3>Compare</h3>
        <table class="compare"><thead><tr><th>Section</th>${people.map((p) => `<th>${esc(p.name)}${p.friend ? ` <button class="x" data-rmfriend="${esc(p.prof.name)}" title="Remove">×</button>` : ''}</th>`).join('')}</tr></thead>
        <tbody>
          ${categories.map((c) => `<tr><td>${c.icon || ''} ${esc(c.title)}</td>${people.map((p) => { const r = catProgress(c, p.prof); return `<td>${r.done}/${r.total} ${bar(r.pct)}</td>`; }).join('')}</tr>`).join('')}
          <tr><td>⏳ Missables</td>${people.map((p) => { const r = missProgress(p.prof); return `<td>${r.done}/${r.total} ${bar(r.pct)}</td>`; }).join('')}</tr>
        </tbody></table>
        ${people.length > 1 ? `<h3>Things a friend has done that you haven't</h3><ul class="linked">${Object.values(friends).flatMap((f) =>
          Object.keys(f.done).filter((id) => itemIndex[id] && !P.isDone(id)).slice(0, 40).map((id) =>
            `<li><a href="#" data-jump="${id}">${esc(itemIndex[id].name)}</a> <span class="muted">(${esc(f.name)}, ${esc(itemIndex[id]._cat.title)})</span></li>`)).join('') || '<li class="muted">Nothing. You\'re ahead!</li>'}</ul>` : ''}
      </section>`;

    const code = await P.shareCode();
    const link = location.origin + location.pathname + '?share=' + encodeURIComponent(code);
    view.querySelector('#myCode').value = code;
    const copy = (txt, btn) => navigator.clipboard.writeText(txt).then(() => { btn.textContent = 'Copied!'; setTimeout(() => renderFriends(), 1200); });
    view.querySelector('#copyCode').addEventListener('click', (e) => copy(code, e.target));
    view.querySelector('#copyLink').addEventListener('click', (e) => copy(link, e.target));
    view.querySelector('#addFriend').addEventListener('click', async () => {
      const msg = view.querySelector('#friendMsg');
      try {
        const prof = await P.decodeShare(view.querySelector('#friendCode').value);
        P.addFriend(prof);
      } catch (err) { msg.textContent = 'Could not read that code: ' + err.message; }
    });
    view.querySelectorAll('[data-rmfriend]').forEach((b) => b.addEventListener('click', () => P.removeFriend(b.dataset.rmfriend)));
    view.querySelector('#exportBtn').addEventListener('click', () => {
      const blob = new Blob([P.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `gta6-progress-${P.activeName().replace(/[^\w-]+/g, '_')}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
    view.querySelector('#importFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try { P.importJSON(await file.text()); } catch (err) { alert('Import failed: ' + err.message); }
    });
    view.querySelector('#deleteProfile').addEventListener('click', () => {
      if (confirm(`Delete all progress for "${P.activeName()}" on this device?`) && !P.deleteProfile(P.activeName())) alert('You need at least one player.');
    });
    view.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const it = itemIndex[a.dataset.jump];
      go(it._cat.category, { focus: it.id });
    }));
  }

  // ---------- boot ----------
  P.onChange(() => {
    // Keep scroll position and open guides when re-rendering after a tick
    const y = window.scrollY;
    const open = [...view.querySelectorAll('details[open][id]')].map((d) => d.id);
    if (ui.tab === 'map') { renderProfiles(); drawPins(); return; }
    render();
    open.forEach((id) => { const d = document.getElementById(id); if (d) d.open = true; });
    window.scrollTo(0, y);
  });

  const params = new URLSearchParams(location.search);
  if (params.get('share')) {
    try {
      const prof = await P.decodeShare(params.get('share'));
      P.addFriend(prof);
      history.replaceState(null, '', location.pathname + '#friends');
      ui.tab = 'friends';
    } catch (e) { console.warn(e); }
  } else if (location.hash.length > 1) {
    ui.tab = location.hash.slice(1);
  }
  render();
})().catch((err) => {
  document.getElementById('view').innerHTML = `<p class="note">Something went wrong loading the data: ${String(err.message)}. If you opened index.html directly from disk, run a local server instead (see README).</p>`;
  console.error(err);
});
