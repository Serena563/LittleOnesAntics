/* Avery's Antics – versie 2026-12-09a */
'use strict';
const VERSION = '2026-12-09a';

const PALETTE = [
  ['#FCE3D6', '#7A2C0C'], ['#DDE7FA', '#1E3F8A'], ['#FFF0C2', '#6B4E00'], ['#E3F1E6', '#24552F'],
  ['#F1E1F7', '#5E2477'], ['#FFE0E6', '#8A1F3A'], ['#DCF2F2', '#155656'], ['#ECE7DE', '#4A4234']
];
const DEFAULT_SETTINGS = {
  childName: 'Avery', birthdate: '', people: ['Idonea', 'Jordy'], lastWho: 'Idonea',
  labels: [
    { id: 'grappig', name: 'Grappig', c: 0 }, { id: 'lief', name: 'Lief', c: 1 },
    { id: 'wijsheid', name: 'Wijsheid', c: 2 }, { id: 'verkeerd', name: 'Verkeerd verstaan', c: 3 }
  ]
};
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/* ---------- opslag (IndexedDB, alleen op dit apparaat) ---------- */
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('averys-antics', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('moments', { keyPath: 'id' }); d.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    let out;
    const r = fn(t.objectStore(store));
    if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
  });
}
const getAll = () => tx('moments', 'readonly', s => s.getAll());
const putMoment = m => tx('moments', 'readwrite', s => s.put(m));
const delMoment = id => tx('moments', 'readwrite', s => s.delete(id));
const getKV = k => tx('kv', 'readonly', s => s.get(k));
const setKV = (k, v) => tx('kv', 'readwrite', s => s.put(v, k));
const saveSettings = () => setKV('settings', S.settings);

/* ---------- staat ---------- */
const S = {
  moments: [], settings: null, view: 'timeline', filter: 'all', search: '', searchOpen: false,
  randomFilter: 'all', randomId: null, edit: null, welcome: false,
  book: { mode: 'year', year: null, from: '', to: '', off: [], noLabel: true, photos: true }
};

/* ---------- hulpjes ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function addYears(ds, n) { const [y, m, d] = ds.split('-'); return (Number(y) + n) + '-' + m + '-' + d; }
function fmtDate(ds, withYear) {
  const [y, m, d] = ds.split('-').map(Number);
  const showY = withYear || y !== new Date().getFullYear();
  return d + ' ' + MONTHS[m - 1].slice(0, 3) + (showY ? ' ' + y : '');
}
function monthLabel(k) { const [y, m] = k.split('-').map(Number); const n = MONTHS[m - 1]; return n[0].toUpperCase() + n.slice(1) + ' ' + y; }
function ageParts(date) {
  const birth = S.settings.birthdate;
  if (!birth || !date) return null;
  const [by, bm, bd] = birth.split('-').map(Number);
  const [y, m, d] = date.split('-').map(Number);
  let months = (y - by) * 12 + (m - bm);
  if (d < bd) months--;
  if (months < 0) return null;
  return { y: Math.floor(months / 12), m: months % 12 };
}
function ageLong(a) {
  if (!a) return '';
  const yy = a.y + ' jaar', mm = a.m === 1 ? '1 maand' : a.m + ' maanden';
  if (a.y === 0) return mm;
  if (a.m === 0) return yy;
  return yy + ' en ' + mm;
}
function ageShort(a) { if (!a) return ''; if (a.y === 0) return a.m + ' mnd'; return a.y + ' jr' + (a.m ? ' ' + a.m + ' mnd' : ''); }
const fmtDur = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const labelById = id => S.settings.labels.find(l => l.id === id);
const colors = l => PALETTE[l.c % PALETTE.length];
function tag(l) { const [bg, fg] = colors(l); return `<span class="tag" style="background:${bg};color:${fg}">${esc(l.name)}</span>`; }
function sorted(list) { return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created); }

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

const urls = new Map();
function mediaUrl(m, kind) {
  const b = m[kind];
  if (!b) return '';
  const key = m.id + ':' + kind + ':' + (m.updated || 0);
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(b));
  return urls.get(key);
}
function dropUrls(id) { for (const [k, u] of urls) if (k.startsWith(id + ':')) { URL.revokeObjectURL(u); urls.delete(k); } }

/* ---------- iconen ---------- */
const I = {
  search: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  gear: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  plus: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  list: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  shuffle: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  tag: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="8" cy="8" r="1.5"/></svg>',
  book: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5v14zM20 17v4H6.5"/></svg>',
  camera: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  mic: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
  stop: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  pencil: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>',
  palette: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21c-1.5 0-2-1.5-1-2.5s2.5-1 2.5-2.5"/></svg>',
  trash: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>'
};
const playBtn = (action, id, label) => `<button class="play" data-action="${action}" ${id ? `data-id="${id}"` : ''} aria-label="${label}"><svg class="tri" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg><svg class="pause" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg></button>`;
const WAVE = [8, 16, 24, 12, 20, 6, 28, 14, 22, 10, 18, 8, 24, 12, 6, 20, 14, 8, 16, 6, 12, 6];
const wave = () => `<svg class="wave" aria-hidden="true" viewBox="0 0 176 32" preserveAspectRatio="none" fill="#9DB3E3">${WAVE.map((h, i) => `<rect x="${i * 8}" y="${(32 - h) / 2}" width="4" height="${h}" rx="2"/>`).join('')}</svg>`;

/* ---------- weergave ---------- */
function render() {
  document.body.dataset.view = S.view;
  const views = { timeline: timelineHtml, random: randomHtml, labels: labelsHtml, book: bookHtml, settings: settingsHtml };
  $('#app').innerHTML = views[S.view]() + navHtml();
}
function navHtml() {
  const items = [['timeline', 'Tijdlijn', I.list], ['random', 'Verras me', I.shuffle], ['labels', 'Labels', I.tag], ['book', 'Boekje', I.book]];
  return `<nav class="bottom" aria-label="Hoofdmenu">${items.map(([v, n, ic]) =>
    `<button data-action="nav" data-view="${v}" class="${S.view === v ? 'on' : ''}" ${S.view === v ? 'aria-current="page"' : ''}>${ic}${n}</button>`).join('')}</nav>`;
}

function visibleMoments() {
  const q = S.search.trim().toLowerCase();
  return sorted(S.moments).filter(m =>
    (S.filter === 'all' || m.labels.includes(S.filter)) &&
    (!q || (m.text + ' ' + m.context + ' ' + m.who).toLowerCase().includes(q)));
}
function cardHtml(m) {
  const tags = m.labels.map(labelById).filter(Boolean).map(tag).join('');
  const a = ageShort(ageParts(m.date));
  return `<article class="card" data-action="edit" data-id="${m.id}" tabindex="0" aria-label="Moment bewerken">
    ${m.photo ? `<img class="photo" src="${mediaUrl(m, 'photo')}" alt="">` : ''}
    ${m.audio ? `<div class="audio">${playBtn('play', m.id, 'Opname afspelen')}${wave()}<span class="dur">${fmtDur(m.audioDur || 0)}</span></div>` : ''}
    ${m.text ? `<p class="quote">“${esc(m.text)}”</p>` : ''}
    ${m.context ? `<p class="ctx">${esc(m.context)}</p>` : ''}
    <div class="meta"><span class="m">${esc([fmtDate(m.date), a, m.who ? 'door ' + m.who : ''].filter(Boolean).join(' · '))}</span>${tags ? `<span class="tags">${tags}</span>` : ''}</div>
  </article>`;
}
function listHtml() {
  const list = visibleMoments();
  if (!S.moments.length) return `<p class="empty">Nog geen momenten.<br>Tik op <b>+ Moment</b> om de eerste vast te leggen.</p>`;
  if (!list.length) return `<p class="empty">Niets gevonden.</p>`;
  let out = '', cur = '';
  for (const m of list) {
    const k = m.date.slice(0, 7);
    if (k !== cur) { cur = k; out += `<h2 class="month">${monthLabel(k)}</h2>`; }
    out += cardHtml(m);
  }
  return out;
}
function timelineHtml() {
  const st = S.settings, a = ageLong(ageParts(today()));
  const chips = [`<button class="chip ${S.filter === 'all' ? 'dark' : 'plain'}" data-action="filter" data-id="all">Alles</button>`]
    .concat(st.labels.map(l => {
      const [bg, fg] = colors(l), on = S.filter === l.id;
      return `<button class="chip" data-action="filter" data-id="${l.id}" style="${on ? `background:${fg};border-color:${fg};color:#fff` : `background:${bg};color:${fg}`}">${esc(l.name)}</button>`;
    })).join('');
  return `<div class="wrap">
    <div class="top">
      <div><h1>${esc(st.childName)}'s Antics</h1>
      <p class="sub">${a ? `${esc(st.childName)} is ${a}` : `<button class="linkish" data-action="nav" data-view="settings">Vul de geboortedatum in</button>`}</p></div>
      <div class="btns"><button class="iconbtn" data-action="search-toggle" aria-label="Zoeken">${I.search}</button><button class="iconbtn" data-action="nav" data-view="settings" aria-label="Instellingen">${I.gear}</button></div>
    </div>
    ${S.searchOpen ? `<div class="search"><input type="text" id="searchInput" placeholder="Zoek in uitspraken…" value="${esc(S.search)}" aria-label="Zoeken"></div>` : ''}
    <div class="chips">${chips}</div>
    <div id="list">${listHtml()}</div>
  </div>
  <button class="fab" data-action="new">${I.plus}Moment</button>`;
}

/* Verras me */
function randomPool() {
  const f = S.randomFilter;
  if (f === 'all') return S.moments;
  if (f === 'date') {
    const t = new Date(), y = t.getFullYear();
    return S.moments.filter(m => {
      const my = Number(m.date.slice(0, 4));
      if (my >= y) return false;
      const d = new Date(y, Number(m.date.slice(5, 7)) - 1, Number(m.date.slice(8, 10)));
      return Math.abs(d - t) <= 21 * 864e5;
    });
  }
  return S.moments.filter(m => m.labels.includes(f));
}
function pickRandom(avoid) {
  const pool = randomPool();
  if (!pool.length) { S.randomId = null; return; }
  const opts = pool.length > 1 ? pool.filter(m => m.id !== avoid) : pool;
  S.randomId = opts[Math.floor(Math.random() * opts.length)].id;
}
function randomHtml() {
  const pool = randomPool();
  if (!pool.find(m => m.id === S.randomId)) pickRandom();
  const m = S.moments.find(x => x.id === S.randomId);
  const fchip = (id, name) => `<button class="chip ${S.randomFilter === id ? 'dark' : 'plain'}" data-action="random-filter" data-id="${id}">${esc(name)}</button>`;
  const chips = [fchip('all', 'Uit alles'), fchip('date', 'Rond deze datum')].concat(S.settings.labels.map(l => fchip(l.id, l.name))).join('');
  let body;
  if (!m) {
    body = `<p class="empty">${S.moments.length ? (S.randomFilter === 'date' ? 'Nog niets van rond deze datum in eerdere jaren.' : 'Nog niets met dit label.') : 'Hier komt straks een willekeurig moment.<br>Leg eerst een paar momenten vast.'}</p>`;
  } else {
    const a = ageLong(ageParts(m.date));
    body = `${a ? `<p class="rage">Toen ${esc(S.settings.childName)} ${a} was</p>` : '<div style="height:28px"></div>'}
      <div class="bubble">
        ${m.photo ? `<img class="photo" src="${mediaUrl(m, 'photo')}" alt="">` : ''}
        ${m.audio ? `<div class="audio">${playBtn('play', m.id, 'Opname afspelen')}<span class="dur">${fmtDur(m.audioDur || 0)}</span></div>` : ''}
        ${m.text ? `<p class="quote">“${esc(m.text)}”</p>` : ''}
        ${m.context ? `<p class="ctx" style="font-size:15px;margin-top:12px">${esc(m.context)}</p>` : ''}
      </div>
      <p class="rmeta">${esc(fmtDate(m.date, true))}${m.who ? ' · vastgelegd door ' + esc(m.who) : ''}</p>
      <button class="btn" data-action="random-next">${I.shuffle}Nog eentje</button>`;
  }
  return `<div class="wrap rnd">
    <div class="top center"><div class="spacer"></div><h1>Verras me</h1><div class="spacer"></div></div>
    <div class="chips">${chips}</div>
    ${body}
  </div>`;
}

/* Labels */
function labelsHtml() {
  const rows = S.settings.labels.map(l => {
    const n = S.moments.filter(m => m.labels.includes(l.id)).length;
    return `<div class="row">
      <button class="grow" data-action="label-show" data-id="${l.id}">${tag(l)}<span class="count">${n} ${n === 1 ? 'moment' : 'momenten'}</span></button>
      <button class="iconbtn" data-action="label-color" data-id="${l.id}" aria-label="Andere kleur">${I.palette}</button>
      <button class="iconbtn" data-action="label-rename" data-id="${l.id}" aria-label="Naam wijzigen">${I.pencil}</button>
      <button class="iconbtn" data-action="label-delete" data-id="${l.id}" aria-label="Label verwijderen">${I.trash}</button>
    </div>`;
  }).join('');
  return `<div class="wrap">
    <div class="top"><div><h1>Labels</h1><p class="sub">Tik op een label om die momenten te zien.</p></div></div>
    <div style="margin-top:18px">${rows || '<p class="empty">Nog geen labels.</p>'}</div>
    <button class="btn ghost small" data-action="label-add" style="margin-top:6px">${I.plus}Nieuw label</button>
  </div>`;
}

/* Boekje */
function yearOptions() {
  const birth = S.settings.birthdate;
  if (!birth) return [];
  const now = ageParts(today());
  const max = now ? now.y : 0;
  const out = [];
  for (let n = max; n >= 0; n--) {
    const from = addYears(birth, n), to = addYears(birth, n + 1);
    out.push({ n, from, to, label: `${n} tot ${n + 1} jaar`, count: S.moments.filter(m => m.date >= from && m.date < to).length });
  }
  return out;
}
function bookRange() {
  const b = S.book;
  if (b.mode === 'year') {
    const o = yearOptions().find(x => x.n === b.year);
    return o ? { from: o.from, to: o.to, label: o.label, exclusive: true } : null;
  }
  if (!b.from || !b.to) return null;
  return { from: b.from, to: b.to, label: fmtDate(b.from, true) + ' – ' + fmtDate(b.to, true), exclusive: false };
}
function bookMoments() {
  const r = bookRange();
  if (!r) return [];
  const b = S.book;
  return [...S.moments].filter(m => {
    if (m.date < r.from || (r.exclusive ? m.date >= r.to : m.date > r.to)) return false;
    const known = m.labels.filter(labelById);
    if (!known.length) return b.noLabel;
    return known.some(id => !b.off.includes(id));
  }).sort((a, c) => a.date.localeCompare(c.date) || a.created - c.created);
}
function bookHtml() {
  const b = S.book, years = yearOptions();
  if (!S.settings.birthdate) b.mode = 'custom';
  if (b.mode === 'year' && b.year == null && years.length) b.year = years[0].n;
  if (!b.from) b.from = S.moments.length ? sorted(S.moments).at(-1).date : today();
  if (!b.to) b.to = today();
  const list = bookMoments();
  const lchip = (id, name, on, style) => `<button class="chip" data-action="book-label" data-id="${id}" aria-pressed="${on}" style="${style}">${esc(name)}</button>`;
  const chips = S.settings.labels.map(l => {
    const on = !b.off.includes(l.id), [bg, fg] = colors(l);
    return lchip(l.id, l.name, on, on ? `background:${fg};border-color:${fg};color:#fff` : `background:#fff;border-color:${bg};color:${fg}`);
  }).join('') + lchip('_none', 'Zonder label', b.noLabel, b.noLabel ? 'background:#1D2733;border-color:#1D2733;color:#fff' : 'background:#fff;border-color:#E6E0D4;color:#1D2733');
  const pages = Math.max(1, Math.ceil(list.length / 2)) + 1;
  return `<div class="wrap">
    <div class="top"><div><h1>Boekje maken</h1><p class="sub">Maak een PDF van een periode, bijvoorbeeld voor zijn verjaardag.</p></div></div>
    <div class="field"><span class="lbl">Welke periode?</span>
      <div class="seg">
        <button class="${b.mode === 'year' ? 'on' : ''}" data-action="book-mode" data-id="year" ${S.settings.birthdate ? '' : 'disabled'}>Per levensjaar</button>
        <button class="${b.mode === 'custom' ? 'on' : ''}" data-action="book-mode" data-id="custom">Zelf kiezen</button>
      </div>
      ${!S.settings.birthdate ? '<p class="note">Vul bij Instellingen de geboortedatum in om per levensjaar te kiezen.</p>' : ''}
      ${b.mode === 'year'
        ? `<select data-book="year" aria-label="Levensjaar">${years.map(o => `<option value="${o.n}" ${o.n === b.year ? 'selected' : ''}>${o.label} (${o.count})</option>`).join('')}</select>`
        : `<div class="two"><input type="date" data-book="from" value="${b.from}" aria-label="Vanaf"><input type="date" data-book="to" value="${b.to}" aria-label="Tot en met"></div>`}
    </div>
    <div class="field"><span class="lbl">Welke momenten?</span><div class="chips wrapchips">${chips}</div></div>
    <label class="check">Foto's meenemen <input type="checkbox" data-book="photos" ${b.photos ? 'checked' : ''}></label>
    <div class="stack">
      <p class="note" style="text-align:center;margin:0">${list.length} ${list.length === 1 ? 'moment' : 'momenten'} · ongeveer ${pages} pagina's (A5)</p>
      <button class="btn" data-action="make-book" ${list.length ? '' : 'disabled style="opacity:.5"'}>Maak PDF</button>
      <p class="note" style="text-align:center;margin:0">Op je iPhone opent het printscherm. Tik daar op de deelknop en kies <b>Bewaar in Bestanden</b> om een PDF te bewaren.</p>
    </div>
  </div>`;
}

/* Instellingen */
function settingsHtml() {
  const st = S.settings;
  const people = st.people.map(p => `<button class="chip plain" data-action="person-remove" data-id="${esc(p)}" aria-label="${esc(p)} verwijderen">${esc(p)} ×</button>`).join('');
  return `<div class="wrap">
    <div class="top center"><button class="iconbtn" data-action="nav" data-view="timeline" aria-label="Terug">${I.back}</button><h1>Instellingen</h1><div class="spacer"></div></div>
    ${S.welcome ? `<div class="banner">Welkom! Vul eerst de geboortedatum in, dan rekent de app bij elk moment uit hoe oud hij toen was.</div>` : ''}
    <div class="field"><label for="setName">Naam</label><input type="text" id="setName" data-setting="childName" value="${esc(st.childName)}"></div>
    <div class="field"><label for="setBirth">Geboortedatum</label><input type="date" id="setBirth" data-setting="birthdate" value="${esc(st.birthdate)}"></div>
    <div class="field"><span class="lbl">Wie leggen momenten vast?</span>
      <div class="chips wrapchips">${people}<button class="chip add" data-action="person-add">+ Iemand toevoegen</button></div>
      <p class="note">Tik op een naam om die te verwijderen.</p>
    </div>
    <div class="field"><span class="lbl">Back-up</span>
      <p class="note" style="margin-top:0">Alles staat nu alleen op dit apparaat. Maak af en toe een back-up (bijvoorbeeld naar Dropbox) tot de Dropbox-koppeling er is.</p>
      <div class="stack" style="margin-top:6px">
        <button class="btn ghost small" data-action="export">Maak een back-up</button>
        <button class="btn ghost small" data-action="import">Zet een back-up terug</button>
      </div>
    </div>
    <p class="version">Avery's Antics · versie ${VERSION}</p>
  </div>`;
}

/* ---------- moment bewerken ---------- */
function openEdit(m) {
  S.edit = m
    ? { id: m.id, isNew: false, date: m.date, text: m.text, context: m.context, labels: new Set(m.labels), who: m.who, photo: m.photo, audio: m.audio, audioDur: m.audioDur || 0, created: m.created }
    : { isNew: true, date: today(), text: '', context: '', labels: new Set(), who: S.settings.lastWho || S.settings.people[0] || '', photo: null, audio: null, audioDur: 0 };
  renderSheet();
  $('#sheet').scrollTop = 0;
}
function closeEdit() {
  if (rec) { rec.discard = true; rec.mr.stop(); }
  stopPlaying();
  if (S.edit?.photoUrl) URL.revokeObjectURL(S.edit.photoUrl);
  if (S.edit?.audioUrl) URL.revokeObjectURL(S.edit.audioUrl);
  S.edit = null;
  $('#sheet').innerHTML = '';
}
function ageLine() {
  const e = S.edit, a = ageLong(ageParts(e.date));
  if (!a) return S.settings.birthdate ? '' : 'Vul bij Instellingen de geboortedatum in, dan komt zijn leeftijd erbij.';
  return `${S.settings.childName} ${e.date === today() ? 'is' : 'was toen'} ${a}`;
}
function renderSheet() {
  const e = S.edit;
  if (!e) return;
  if (e.photo && !e.photoUrl) e.photoUrl = URL.createObjectURL(e.photo);
  if (e.audio && !e.audioUrl) e.audioUrl = URL.createObjectURL(e.audio);
  const labels = S.settings.labels.map(l => {
    const on = e.labels.has(l.id), [bg, fg] = colors(l);
    return `<button class="chip" data-action="toggle-label" data-id="${l.id}" aria-pressed="${on}" style="${on ? `background:${fg};border-color:${fg};color:#fff` : `background:${bg};border-color:${bg};color:${fg}`}">${esc(l.name)}</button>`;
  }).join('') + `<button class="chip add" data-action="label-add-sheet">+ Nieuw label</button>`;
  const people = S.settings.people.map(p => `<button class="chip ${e.who === p ? 'dark' : 'plain'}" data-action="pick-who" data-id="${esc(p)}" aria-pressed="${e.who === p}">${esc(p)}</button>`).join('')
    + `<button class="chip add" data-action="person-add-sheet">+ Iemand</button>`;
  const recBtn = rec
    ? `<button class="mbtn rec" data-action="rec-stop">${I.stop}<span>Stop <span id="recTime">${fmtDur(Math.round((Date.now() - rec.start) / 1000))}</span></span></button>`
    : `<button class="mbtn blue" data-action="rec-start">${I.mic}${e.audio ? 'Opnieuw' : 'Inspreken'}</button>`;
  const al = ageLine();
  $('#sheet').innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${e.isNew ? 'Nieuw moment' : 'Moment bewerken'}"><div class="wrap">
    <div class="top center"><button class="iconbtn" data-action="close-sheet" aria-label="Sluiten">${I.close}</button><h1>${e.isNew ? 'Nieuw moment' : 'Moment bewerken'}</h1><div class="spacer"></div></div>
    <div class="field"><label for="eDate">Wanneer</label><input type="date" id="eDate" data-field="date" value="${e.date}" max="${today()}"></div>
    <div class="banner" id="ageLine" ${al ? '' : 'hidden'}>${esc(al)}</div>
    <div class="field"><label for="eText">Wat zei of deed hij?</label><textarea id="eText" class="big" rows="3" data-field="text" placeholder="Precies zoals hij het zei…">${esc(e.text)}</textarea></div>
    <div class="field"><label for="eCtx">Wat gebeurde er? <span class="opt">(mag leeg)</span></label><textarea id="eCtx" rows="2" data-field="context" placeholder="Bijvoorbeeld: in de auto naar judo">${esc(e.context)}</textarea></div>
    ${e.photo ? `<div class="prev"><img src="${e.photoUrl}" alt="Gekozen foto"><button class="iconbtn x" data-action="remove-photo" aria-label="Foto weghalen">${I.close}</button></div>` : ''}
    ${e.audio && !rec ? `<div class="aprev">${playBtn('play-edit', '', 'Opname afspelen')}${wave()}<span class="dur" style="font-size:13px;color:#5B6472">${fmtDur(e.audioDur || 0)}</span><button class="iconbtn" data-action="remove-audio" aria-label="Opname weghalen">${I.trash}</button></div>` : ''}
    <div class="media">
      <button class="mbtn" data-action="pick-photo">${I.camera}${e.photo ? 'Andere foto' : 'Foto'}</button>
      ${recBtn}
    </div>
    <div class="field"><span class="lbl">Labels</span><div class="chips wrapchips">${labels}</div></div>
    <div class="field"><span class="lbl">Vastgelegd door</span><div class="chips wrapchips">${people}</div></div>
    <div class="stack">
      <button class="btn" data-action="save">Bewaren</button>
      ${e.isNew ? '' : `<button class="btn danger small" data-action="delete">Moment verwijderen</button>`}
    </div>
  </div></div>`;
}
function keepSheetScroll(fn) { const sh = $('#sheet .sheet'); const y = sh ? sh.scrollTop : 0; fn(); const n = $('#sheet .sheet'); if (n) n.scrollTop = y; }

async function saveEdit() {
  const e = S.edit;
  if (rec) { toast('Stop eerst de opname.'); return; }
  if (!e.text.trim() && !e.photo && !e.audio) { toast('Vul in wat hij zei, of voeg een foto of opname toe.'); return; }
  const m = {
    id: e.id || uid(), date: e.date || today(), text: e.text.trim(), context: e.context.trim(),
    labels: [...e.labels], who: e.who || '', photo: e.photo || null, audio: e.audio || null,
    audioDur: e.audio ? (e.audioDur || 0) : 0, created: e.created || Date.now(), updated: Date.now()
  };
  try { await putMoment(m); } catch (err) { toast('Bewaren lukte niet. Probeer het opnieuw.'); return; }
  dropUrls(m.id);
  const i = S.moments.findIndex(x => x.id === m.id);
  if (i >= 0) S.moments[i] = m; else S.moments.push(m);
  if (m.who) { S.settings.lastWho = m.who; saveSettings(); }
  const wasNew = e.isNew;
  closeEdit();
  if (wasNew) { S.view = 'timeline'; S.filter = 'all'; S.search = ''; }
  render();
  toast('Bewaard');
}

/* foto */
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function resizeImage(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImg(src);
    const max = 1600, w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(src); }
}

/* opnemen */
let rec = null;
async function startRec() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Opnemen werkt niet in deze browser.'); return; }
  try {
    stopPlaying();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    const r = { mr, start: Date.now(), discard: false };
    mr.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    mr.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      clearInterval(r.timer);
      rec = null;
      if (r.discard || !S.edit) return;
      if (S.edit.audioUrl) { URL.revokeObjectURL(S.edit.audioUrl); S.edit.audioUrl = null; }
      S.edit.audio = new Blob(chunks, { type: mr.mimeType || type || 'audio/mp4' });
      S.edit.audioDur = Math.max(1, Math.round((Date.now() - r.start) / 1000));
      keepSheetScroll(renderSheet);
    };
    r.timer = setInterval(() => { const t = $('#recTime'); if (t) t.textContent = fmtDur(Math.round((Date.now() - r.start) / 1000)); }, 500);
    rec = r;
    mr.start();
    keepSheetScroll(renderSheet);
  } catch (err) {
    rec = null;
    toast('Opnemen lukt niet. Geef de app toegang tot de microfoon.');
  }
}

/* afspelen */
let playing = null;
function stopPlaying() { if (playing) { playing.a.pause(); playing.btn?.classList.remove('is-playing'); playing = null; } }
function play(url, btn) {
  if (!url) return;
  const same = playing && playing.url === url;
  stopPlaying();
  if (same) return;
  const a = new Audio(url);
  a.onended = () => { btn.classList.remove('is-playing'); playing = null; };
  a.play().catch(() => toast('Afspelen lukt niet.'));
  btn.classList.add('is-playing');
  playing = { a, url, btn };
}

/* ---------- back-up ---------- */
const blobToDataURL = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
const dataURLToBlob = async u => (await fetch(u)).blob();
async function exportBackup() {
  toast('Back-up maken…');
  const moments = [];
  for (const m of S.moments) moments.push({ ...m, photo: m.photo ? await blobToDataURL(m.photo) : null, audio: m.audio ? await blobToDataURL(m.audio) : null });
  const data = JSON.stringify({ app: 'averys-antics', version: VERSION, exported: new Date().toISOString(), settings: S.settings, moments });
  const name = `averys-antics-backup-${today()}.json`;
  const file = new File([data], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function importBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('Dit bestand kan ik niet lezen.'); return; }
  if (data.app !== 'averys-antics' || !Array.isArray(data.moments)) { toast('Dit is geen back-up van Avery\'s Antics.'); return; }
  let n = 0;
  for (const raw of data.moments) {
    const m = { ...raw, photo: raw.photo ? await dataURLToBlob(raw.photo) : null, audio: raw.audio ? await dataURLToBlob(raw.audio) : null };
    await putMoment(m);
    dropUrls(m.id);
    const i = S.moments.findIndex(x => x.id === m.id);
    if (i >= 0) S.moments[i] = m; else S.moments.push(m);
    n++;
  }
  const st = S.settings, inc = data.settings || {};
  for (const l of inc.labels || []) if (!st.labels.find(x => x.id === l.id)) st.labels.push(l);
  for (const p of inc.people || []) if (!st.people.includes(p)) st.people.push(p);
  if (!st.birthdate && inc.birthdate) st.birthdate = inc.birthdate;
  await saveSettings();
  render();
  toast(`${n} ${n === 1 ? 'moment' : 'momenten'} teruggezet`);
}

/* ---------- boekje printen ---------- */
async function makeBook() {
  const list = bookMoments(), r = bookRange();
  if (!list.length) { toast('Geen momenten in deze periode.'); return; }
  const name = esc(S.settings.childName);
  const p = $('#print');
  p.innerHTML = `<section class="p-cover"><h1>${name}'s Antics</h1><p>${esc(r.label)}</p></section>` + list.map(m => {
    const a = ageLong(ageParts(m.date));
    return `<section class="p-m">
      ${a ? `<div class="p-age">${a}</div>` : ''}
      ${m.text ? `<p class="p-q">“${esc(m.text)}”</p>` : ''}
      ${m.context ? `<p class="p-c">${esc(m.context)}</p>` : ''}
      ${S.book.photos && m.photo ? `<img src="${mediaUrl(m, 'photo')}" alt="">` : ''}
      <div class="p-d">${esc(fmtDate(m.date, true))}${m.who ? ' · ' + esc(m.who) : ''}</div>
    </section>`;
  }).join('');
  await Promise.all([...p.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  window.print();
}

/* ---------- labels ---------- */
function newLabel(name) {
  const st = S.settings;
  const used = st.labels.map(l => l.c);
  let c = 0; while (used.includes(c) && c < PALETTE.length - 1) c++;
  if (used.includes(c)) c = st.labels.length % PALETTE.length;
  const l = { id: uid(), name, c };
  st.labels.push(l);
  saveSettings();
  return l;
}

/* ---------- klikken ---------- */
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action, id = el.dataset.id, st = S.settings;
  switch (a) {
    case 'nav': stopPlaying(); S.view = el.dataset.view; S.welcome = false; render(); window.scrollTo(0, 0); break;
    case 'new': openEdit(null); break;
    case 'edit': { const m = S.moments.find(x => x.id === id); if (m) { stopPlaying(); openEdit(m); } break; }
    case 'close-sheet': closeEdit(); break;
    case 'save': saveEdit(); break;
    case 'delete': {
      if (!confirm('Dit moment verwijderen?')) return;
      const delId = S.edit.id;
      await delMoment(delId); dropUrls(delId);
      S.moments = S.moments.filter(x => x.id !== delId);
      closeEdit(); render(); toast('Verwijderd');
      break;
    }
    case 'toggle-label': keepSheetScroll(() => { S.edit.labels.has(id) ? S.edit.labels.delete(id) : S.edit.labels.add(id); renderSheet(); }); break;
    case 'label-add-sheet': {
      const n = (prompt('Naam van het nieuwe label') || '').trim();
      if (!n) return;
      const l = newLabel(n); S.edit.labels.add(l.id);
      keepSheetScroll(renderSheet); break;
    }
    case 'pick-who': keepSheetScroll(() => { S.edit.who = id; renderSheet(); }); break;
    case 'person-add-sheet': case 'person-add': {
      const n = (prompt('Naam') || '').trim();
      if (!n) return;
      if (!st.people.includes(n)) { st.people.push(n); saveSettings(); }
      if (a === 'person-add-sheet') keepSheetScroll(() => { S.edit.who = n; renderSheet(); }); else render();
      break;
    }
    case 'person-remove':
      if (!confirm(`${id} weghalen uit de lijst? Momenten die ${id} heeft vastgelegd blijven bewaard.`)) return;
      st.people = st.people.filter(p => p !== id); saveSettings(); render(); break;
    case 'pick-photo': $('#photoInput').value = ''; $('#photoInput').click(); break;
    case 'remove-photo': keepSheetScroll(() => { if (S.edit.photoUrl) URL.revokeObjectURL(S.edit.photoUrl); S.edit.photo = null; S.edit.photoUrl = null; renderSheet(); }); break;
    case 'rec-start': startRec(); break;
    case 'rec-stop': if (rec) rec.mr.stop(); break;
    case 'remove-audio': stopPlaying(); keepSheetScroll(() => { if (S.edit.audioUrl) URL.revokeObjectURL(S.edit.audioUrl); S.edit.audio = null; S.edit.audioUrl = null; S.edit.audioDur = 0; renderSheet(); }); break;
    case 'play': { const m = S.moments.find(x => x.id === id); if (m) play(mediaUrl(m, 'audio'), el); break; }
    case 'play-edit': play(S.edit.audioUrl, el); break;
    case 'filter': S.filter = id; render(); break;
    case 'search-toggle':
      S.searchOpen = !S.searchOpen; if (!S.searchOpen) S.search = '';
      render(); if (S.searchOpen) $('#searchInput')?.focus(); break;
    case 'random-filter': S.randomFilter = id; S.randomId = null; stopPlaying(); render(); break;
    case 'random-next': stopPlaying(); pickRandom(S.randomId); render(); break;
    case 'label-show': S.filter = id; S.view = 'timeline'; render(); window.scrollTo(0, 0); break;
    case 'label-color': { const l = labelById(id); l.c = (l.c + 1) % PALETTE.length; saveSettings(); render(); break; }
    case 'label-rename': {
      const l = labelById(id); const n = (prompt('Nieuwe naam', l.name) || '').trim();
      if (!n) return; l.name = n; saveSettings(); render(); break;
    }
    case 'label-delete': {
      const l = labelById(id);
      if (!confirm(`Label "${l.name}" verwijderen? De momenten zelf blijven bewaard.`)) return;
      st.labels = st.labels.filter(x => x.id !== id);
      for (const m of S.moments.filter(x => x.labels.includes(id))) { m.labels = m.labels.filter(x => x !== id); await putMoment(m); }
      if (S.filter === id) S.filter = 'all';
      saveSettings(); render(); break;
    }
    case 'label-add': { const n = (prompt('Naam van het nieuwe label') || '').trim(); if (n) { newLabel(n); render(); } break; }
    case 'book-mode': S.book.mode = id; render(); break;
    case 'book-label':
      if (id === '_none') S.book.noLabel = !S.book.noLabel;
      else S.book.off = S.book.off.includes(id) ? S.book.off.filter(x => x !== id) : [...S.book.off, id];
      render(); break;
    case 'make-book': makeBook(); break;
    case 'export': exportBackup(); break;
    case 'import': $('#importInput').value = ''; $('#importInput').click(); break;
  }
});
document.addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('article.card[data-action]')) { ev.preventDefault(); ev.target.click(); }
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.dataset.field && S.edit) {
    S.edit[t.dataset.field] = t.value;
    if (t.dataset.field === 'date') { const al = ageLine(), box = $('#ageLine'); box.textContent = al; box.hidden = !al; }
  } else if (t.id === 'searchInput') {
    S.search = t.value; $('#list').innerHTML = listHtml();
  } else if (t.dataset.setting === 'childName') {
    S.settings.childName = t.value.trim() || 'Avery'; saveSettings();
  }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (t.id === 'photoInput' && t.files[0] && S.edit) {
    try {
      const blob = await resizeImage(t.files[0]);
      if (S.edit.photoUrl) URL.revokeObjectURL(S.edit.photoUrl);
      S.edit.photo = blob; S.edit.photoUrl = null;
      keepSheetScroll(renderSheet);
    } catch { toast('Deze foto kan ik niet openen.'); }
  } else if (t.id === 'importInput' && t.files[0]) {
    importBackup(t.files[0]);
  } else if (t.dataset.setting === 'birthdate') {
    S.settings.birthdate = t.value; S.book.year = null; saveSettings();
  } else if (t.dataset.book) {
    const k = t.dataset.book;
    if (k === 'year') S.book.year = Number(t.value);
    else if (k === 'photos') S.book.photos = t.checked;
    else S.book[k] = t.value;
    render();
  }
});

/* ---------- start ---------- */
(async function init() {
  try {
    S.settings = Object.assign(structuredClone(DEFAULT_SETTINGS), await getKV('settings') || {});
    S.moments = await getAll() || [];
  } catch (err) {
    S.settings = structuredClone(DEFAULT_SETTINGS);
    S.moments = [];
    setTimeout(() => toast('Opslag werkt niet in deze browser (privémodus?).'), 300);
  }
  if (!S.settings.birthdate && !S.moments.length) { S.view = 'settings'; S.welcome = true; }
  render();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
