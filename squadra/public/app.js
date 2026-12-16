'use strict';
const $ = id => document.getElementById(id), app = $('app'), avviso = $('avviso'), menu = $('menu'), capsula = $('capsula');

// Theme: as the system, or the one chosen here. Storage can be closed inside another site's frame.
const THEMES = { auto: 'Tema automatico', light: 'Tema chiaro', dark: 'Tema scuro' }, night = matchMedia('(prefers-color-scheme: dark)');
let theme = 'auto'; try { const t = localStorage.getItem('squadra-tema'); if (Object.hasOwn(THEMES, t)) theme = t; } catch { /* closed */ }
const paint = () => { const t = theme === 'auto' ? night.matches ? 'dark' : 'light' : theme; document.documentElement.dataset.theme = t; document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#191816' : '#f5f3ed'; };
const nextTheme = () => { const k = Object.keys(THEMES); theme = k[(k.indexOf(theme) + 1) % k.length]; try { localStorage.setItem('squadra-tema', theme); } catch { /* closed */ } menuSeen = ''; paint(); };
night.addEventListener('change', paint); paint();

const h = (tag, at = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (k in e && k !== 'list' && k !== 'role') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false));
  return e;
};
let hide;
const say = t => { avviso.textContent = t; avviso.classList.add('su'); clearTimeout(hide); hide = setTimeout(() => avviso.classList.remove('su'), 4500); };
async function api(url, method = 'GET', data) {
  let r;
  try { r = await fetch(url, { method, headers: { 'X-Squadra': '1', ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data && JSON.stringify(data) }); }
  catch { throw new Error('La dashboard non risponde. Controlla la connessione.'); }
  const o = await r.json().catch(() => ({ errore: 'Accesso scaduto: ricarica la pagina.' }));
  if (r.status === 401 && url !== '/api/entra') { login(); throw new Error(''); }
  if (!r.ok || o.errore) throw new Error(o.errore);
  return o;
}
const act = fn => async ev => {
  const b = ev?.currentTarget?.tagName === 'BUTTON' ? ev.currentTarget : ev?.submitter; ev?.preventDefault?.();
  if (b) b.disabled = true;
  try { await fn(ev); } catch (e) { if (e.message) say(e.message); } finally { age = 9; if (b) b.disabled = false; }
};
const when = d => { const t = new Date(d), g = t.toDateString() === new Date().toDateString(); return t.toLocaleString('it-IT', g ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const size = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
const tone = { 'da approvare': 'attesa', 'da scegliere': 'attesa', errore: 'male', 'in corso': 'vivo', applicato: 'bene', nuovo: 'attesa' };
const tag = (s, t = s) => h('span', { className: 'segno ' + (tone[s] || '') }, t);

// Small Markdown renderer. The text is escaped first, so it can never add its own HTML.
function md(src) {
  const esc = s => s.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const inl = s => esc(s).split(/(`[^`]+`)/).map((p, i) => i % 2 ? '<code>' + p.slice(1, -1) + '</code>' : p
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')).join('');
  const L = src.replace(/\r/g, '').split('\n'); let o = '', i = 0;
  const item = /^\s*(?:[-*•]|\d+[.)])\s+/;
  while (i < L.length) {
    const l = L[i];
    if (/^\s*```/.test(l)) { const c = []; i++; while (i < L.length && !/^\s*```/.test(L[i])) c.push(L[i++]); i++; o += '<pre>' + esc(c.join('\n')) + '</pre>'; continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const r = []; while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) r.push(L[i++].trim().slice(1, -1).split('|').map(c => c.trim()));
      const head = r[1]?.every(c => /^:?-+:?$/.test(c));
      o += '<div class="tab"><table>' + r.filter((_, n) => !(head && n === 1)).map((c, n) => '<tr>' + c.map(x => head && !n ? `<th>${inl(x)}</th>` : `<td>${inl(x)}</td>`).join('') + '</tr>').join('') + '</table></div>'; continue;
    }
    if (item.test(l)) {
      const ol = /^\s*\d/.test(l), start = ol ? parseInt(l.trim(), 10) : 1; o += ol ? `<ol start="${start}">` : '<ul>';
      while (i < L.length && item.test(L[i]) && /^\s*\d/.test(L[i]) === ol) { let t = L[i++].replace(item, ''); while (i < L.length && /^\s{2,}\S/.test(L[i]) && !item.test(L[i])) t += ' ' + L[i++].trim(); o += '<li>' + inl(t.replace(/^\[ \]/, '☐').replace(/^\[x\]/i, '☑')) + '</li>'; }
      o += ol ? '</ol>' : '</ul>'; continue;
    }
    const t = /^(#{1,6})\s+(.*)/.exec(l); if (t) { o += `<h3>${inl(t[2])}</h3>`; i++; continue; }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(l) || !l.trim()) { i++; continue; }
    const p = [inl(l.replace(/^>\s?/, ''))]; i++;
    while (i < L.length && L[i].trim() && !item.test(L[i]) && !/^(#|\s*```|\s*\||\s*---)/.test(L[i])) p.push(inl(L[i++].replace(/^>\s?/, '')));
    o += '<p>' + p.join('<br>') + '</p>';
  }
  return o;
}

// Each assistant has an icon and a colour.
const ICONS = {
  coordinatore: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5V12M12 12l-5.5 4.8M12 12l5.5 4.8"/>',
  sistemista: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>',
  casa: '<path d="M3 11.5 12 4l9 7.5M5.5 9.8V20h13V9.8M10 20v-6h4v6"/>',
  salute: '<path d="M12 20s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4C20 15.100 12 20 12 20z"/>',
  commercialista: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  finanze: '<path d="M4 4v16h16M8 15l4-5 3 3 5-7"/>',
  avvocato: '<path d="M12 4v16M8 20h8M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5zM2.500 13a2.500 2.500 0 0 0 5 0M16.500 13a2.500 2.500 0 0 0 5 0"/>',
  carriera: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5h6v3M3 13h18"/>',
  insegnante: '<path d="M12 6.500C10 5 7 4.500 3 4.500v14c4 0 7 .5 9 2 2-1.500 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.500v14"/>',
  consigliere: '<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
  cinema: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14M3 9.700h5M3 14.300h5M16 9.700h5M16 14.300h5"/>',
  hobby: '<path d="M7 8h10a5 5 0 0 1 5 5c0 3-1 5-3 5-2.200 0-2.500-3-4.500-3h-5C7.500 15 7.200 18 5 18c-2 0-3-2-3-5a5 5 0 0 1 5-5zM8 10.500v3M6.500 12h3M15.500 11h.01M17.500 13h.01"/>',
  _home: '<rect x="3.500" y="3.500" width="7" height="9" rx="1.500"/><rect x="13.500" y="3.500" width="7" height="5" rx="1.500"/><rect x="13.500" y="11.500" width="7" height="9" rx="1.500"/><rect x="3.500" y="15.500" width="7" height="5" rx="1.500"/>',
  _team: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.600c2.100.8 3.500 2.700 3.500 5.400"/>',
  _ai: '<path d="M11 4l1.900 5.100L18 11l-5.100 1.900L11 18l-1.900-5.100L4 11l5.100-1.900zM19 16v5M16.500 18.500h5"/>',
  _cestino: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  _altro: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  _piu: '<path d="M12 5v14M5 12h14"/>',
  _chiudi: '<path d="M6 6l12 12M18 6 6 18"/>',
  _fuori: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  _bene: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  _mano: '<path d="M12 3a9 9 0 1 0 9 9M12 7v5l3 2M17 3v5h5"/>',
  _ora: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  _freccia: '<path d="m9 5 7 7-7 7"/>',
  auto: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17a8.500 8.500 0 0 0 0-17z" fill="currentColor"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>',
  dark: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z"/>',
  _guida: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.600 2.200c-.8.4-1.100.9-1.100 1.800M12 16.800h.01"/>',
  _progetti: '<path d="M4 6.500 5.500 8 8.500 5M4 12.500 5.500 14l3-3M4 18.500 5.500 20l3-3M12 6.500h8M12 12.500h8M12 18.500h8"/>',
  _agenda: '<rect x="3.500" y="5" width="17" height="15.500" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  _inbox: '<path d="M3 13 6 5h12l3 8v6H3zM3 13h5.500a3.500 3.500 0 0 0 7 0H21"/>',
};
const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
const icon = id => Object.hasOwn(ICONS, id) ? h('span', { className: 'ico', html: svg(ICONS[id]) }) : h('span', { className: 'ico' }, id[0].toUpperCase());
const draw1 = (id, cls) => { const t = h('template', { html: svg(ICONS[id]) }).content.firstChild; if (cls) t.setAttribute('class', cls); return t; };
const HUES = { coordinatore: 'overview', sistemista: 'info', consigliere: 'neutral', casa: 'kitchen', salute: 'health', insegnante: 'time', cinema: 'people', hobby: 'amber', commercialista: 'money', finanze: 'work', avvocato: 'records', carriera: 'amber', _inbox: 'overview', _progetti: 'work', _agenda: 'time', _home: 'overview', _ai: 'info', _cestino: 'neutral', _mano: 'amber', _guida: 'work', _bene: 'work', _ora: 'time', _team: 'overview' };
const hue = id => '--c:var(--f-' + (Object.hasOwn(HUES, id) ? HUES[id] : ['time', 'work', 'kitchen', 'money', 'people', 'health', 'records'][[...id].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7) % 7]) + ')';
const seal = id => { const i = icon(id); i.style.cssText = hue(id); return i; };
const heading = (id, t, ...more) => h('div', { className: 'testata' }, seal(id), h('h1', {}, t), more);
const count = n => n > 0 && h('span', { className: 'conta' }, n > 99 ? '99+' : n);

let showDone = false, timer, goal = '', allLog = false, seen = '', tab = 'lavori', opened = new Set(), drafts = {}, wheel = 0, age = 9, team, menuSeen = '', compose = false, write = null;
const route = () => decodeURIComponent(location.hash.slice(1));
const loop = fn => { clearTimeout(timer); const me = ++wheel; const go = async () => { if (me !== wheel) return; if (!document.hidden || !seen) try { await fn(); if (me === wheel && route() && ++age > 4) { age = 0; const d = await api('/api/squadra'); if (me === wheel) shell(d); } } catch (e) { if (e.message) say(e.message); } if (me === wheel) timer = setTimeout(go, 3000); }; return go(); };

// ---------- menu ----------
const GROUPS = [['Casa e famiglia', ['casa', 'salute', 'insegnante', 'cinema', 'hobby']], ['Soldi e lavoro', ['commercialista', 'finanze', 'avvocato', 'carriera']], ['Regia', ['coordinatore', 'consigliere', 'sistemista']]];
const grouped = () => [...GROUPS.map(([t, ids]) => [t, ids.map(id => team.assistenti.find(a => a.id === id)).filter(Boolean)]), ['Altri', team.assistenti.filter(a => !GROUPS.some(g => g[1].includes(a.id)))]].filter(g => g[1].length);
const item = (id, t, n, live) => h('a', { className: 'voce', href: '#' + (id === '_home' ? '' : encodeURIComponent(id)), style: hue(id), 'data-m': id, 'aria-current': (route() || '_home') === id && 'page' }, icon(id), h('span', { className: 'testo' }, t), live && h('span', { className: 'vivo-punto', role: 'img', 'aria-label': 'al lavoro' }), count(n));
const people = () => grouped().map(([t, l]) => [h('p', { className: 'sopra-titolo' }, t), l.map(a => item(a.id, a.nome, a.daApprovare + a.errori, a.alLavoro))]);
const tools = () => { const b = h('button', { className: 'voce', style: hue('_cestino'), 'data-m': 'tema', onclick: () => { nextTheme(); b.replaceChildren(icon(theme), h('span', { className: 'testo' }, THEMES[theme])); } }, icon(theme), h('span', { className: 'testo' }, THEMES[theme]));
  return [item('_ai', 'AI'), item('_cestino', 'Cestino'), b, window !== top && h('button', { className: 'voce', style: hue('_cestino'), onclick: () => open(location.href, '_blank', 'noopener') }, icon('_fuori'), h('span', { className: 'testo' }, 'A tutto schermo'))]; };
function sheet(title, ...kids) {
  const d = h('dialog', { 'aria-label': title, onclose: () => d.remove(), onclick: e => { if (e.target === d || e.target.closest('a')) d.close(); } }, h('div', { className: 'capo-foglia' }, h('h2', {}, title), h('button', { className: 'tondo', 'aria-label': 'Chiudi', onclick: () => d.close() }, draw1('_chiudi'))), kids);
  document.body.append(d); d.showModal();
}
// From an assistant's page it goes to the text box, from elsewhere it asks who first.
function newJob() {
  if (write) return write();
  if (!team) return;
  sheet('A chi affidi il lavoro?', h('div', { onclick: e => { if (e.target.closest('a')) compose = true; } }, people()));
}
function shell(d) {
  if (d) team = d; if (!team) return;
  const r = route() || '_home', s = JSON.stringify([r, team.inbox, team.assistenti.map(a => [a.id, a.daApprovare, a.errori, a.alLavoro])]);
  if (s === menuSeen) return; menuSeen = s;
  const at = document.activeElement?.dataset?.m, y = menu.querySelector('.voci')?.scrollTop || 0, wait = team.assistenti.reduce((n, a) => n + a.daApprovare + a.errori, 0);
  menu.replaceChildren(h('div', { className: 'marca' }, h('img', { src: '/icon.svg', alt: '' }), 'Squadra'), h('div', { className: 'voci' }, item('_home', 'Panoramica'), item('_progetti', 'Progetti'), item('_inbox', 'Inbox', team.inbox.tutti), people()), h('div', { className: 'fondo' }, tools()));
  menu.querySelector('.voci').scrollTop = y;
  const here = r[0] !== '_', cap = (id, t, n, on, at1) => h(at1.href ? 'a' : 'button', { ...at1, 'data-m': 'c' + id, 'aria-current': on && 'page' }, draw1(id), t, count(n));
  capsula.replaceChildren(cap('_home', 'Inizio', 0, r === '_home', { href: '#' }), cap('_progetti', 'Progetti', 0, r === '_progetti', { href: '#_progetti' }), cap('_inbox', 'Inbox', team.inbox.tutti, r === '_inbox', { href: '#_inbox' }), cap('_team', 'Squadra', wait, here, { onclick: () => sheet('Squadra', people()) }),
    cap('_altro', 'Altro', 0, r === '_ai' || r === '_cestino', { onclick: () => sheet('Altro', tools()) }), h('button', { className: 'piu', 'data-m': 'piu', 'aria-label': 'Nuovo lavoro', onclick: newJob }, draw1('_piu')));
  if (at) document.querySelector('nav [data-m="' + CSS.escape(at) + '"]')?.focus({ preventScroll: true });
}

const AI = { claude: 'Claude', gemini: 'Gemini', locale: 'AI locale' };
function login() {
  clearTimeout(timer); wheel++; seen = menuSeen = ''; team = write = null; document.body.className = 'fuori'; document.querySelector('dialog')?.close();
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true, 'aria-label': 'Password', placeholder: 'Password' });
  app.replaceChildren(h('div', { className: 'entra' }, h('img', { src: '/icon.svg', alt: '' }), h('h1', {}, 'Squadra'),
    h('p', { className: 'soft' }, 'La password è su Umbrel: apri l\'app Squadra e guarda le credenziali.'),
    h('form', { onsubmit: act(async () => { await api('/api/entra', 'POST', { password: pw.value }); start(); }) }, pw, h('button', { className: 'pieno' }, 'Entra'))));
  pw.focus();
}

// Temporary: a short reminder of how the app works. To remove it, delete GUIDE, guide() and its call in home().
const GUIDE = [
  ['Da dove parto', 'Guarda «Tocca a te» qui in alto: proposte da approvare, errori e file da assegnare. Se è vuoto, puoi chiudere.'],
  ['Dare un lavoro', 'Apri un assistente e scrivi cosa ti serve. «Cerca sul web» usa internet, «Usa i materiali» legge i file che gli hai dato.'],
  ['Dare un file', 'Sai a chi serve? Mettilo nei suoi Materiali. Non lo sai? Mettilo nell\'Inbox o mandalo al bot Telegram: lo smista il Coordinatore.'],
  ['Guardare i materiali', 'Aprili e premi «Dai indicazioni» per dire cosa farne. «Studia» lascia fare all\'assistente: se è un\'idea da realizzare, ti prepara la scheda del progetto.'],
  ['Decidere i progetti', 'In «Progetti» ci sono quelli di tutti. Per ognuno scegli «Lo faccio», «Più avanti» o «No». Quelli in corso arrivano qui, con i passi da spuntare.'],
  ['Approvare', 'Dopo lo studio può arrivare una proposta. Si applica solo se premi «Approva». Puoi anche chiedere una modifica o scartarla.'],
  ['Ritrovare le cose', 'In ogni assistente: «Progetti» ha i suoi, «Risultati» i file preparati, «Quaderno» quello che si ricorda.'],
  ['Uso di Claude', 'La parte piena è quanto hai già usato. Quella a righe è la stima dopo lo studio di ciò che aspetta nell\'Inbox e nei materiali.'],
  ['Passi in Yuvomi', 'Il calendario accanto a un passo lo mette in Yuvomi, con una data se vuoi. Lo spunti una volta sola, qui o lì.'],
  ['Avvisi', 'Il bot Telegram ti scrive quando c\'è qualcosa da decidere o un errore. Si spengono in fondo alla pagina Inbox.'],
  ['Servizi collegati', 'Coordinatore, Casa e Salute leggono Yuvomi e ci aggiungono attività se lo chiedi. Il Sistemista legge i server. Lo stato è nella pagina AI.'],
  ['Eliminare', 'Premi «Seleziona», scegli le righe ed elimina. Restano nel Cestino per 30 giorni e si possono ripristinare.'],
];
const guide = () => h('section', { className: 'foglio guida', 'aria-label': 'Come si usa' }, h('h2', { className: 'titolo-scheda' }, seal('_guida'), 'Come si usa'), h('dl', {}, GUIDE.map(([t, x]) => h('div', {}, h('dt', {}, t), h('dd', {}, x)))));

// ---------- projects ----------
// The user says what to do with something saved, and it becomes a job.
function direct(title, who, send) {
  const x = h('textarea', { 'aria-label': 'Indicazioni', placeholder: 'Cosa devo farne? Per esempio: "confronta i prezzi", "spiegamelo in breve", "prepara i passi per farlo"', required: true });
  sheet('Dai indicazioni', h('p', { className: 'soft', style: 'margin-top:0' }, title), h('form', { onsubmit: act(async () => { await send(x.value); x.closest('dialog').close(); say('Affidato a ' + who + '. Lo trovi nei Lavori.'); }) }, x, h('div', { className: 'riga' }, h('span', { className: 'spazio' }), h('button', { className: 'pieno' }, 'Affida')))); x.focus();
}
const nameOf = id => id[0].toUpperCase() + id.slice(1).replace(/-/g, ' ');
const projectKey = i => 'idea:' + i.agente + '/' + i.nome;
// A card that comes from a study is still a job: deciding saves it among the projects.
const changeProject = (i, b, done, refresh) => act(async () => {
  try {
    if (i.lavoro) await api('/api/lavori/' + i.lavoro + (b.stato === 'archiviata' ? '/scarta' : '/approva'), 'POST', b);
    else await api('/api/a/' + encodeURIComponent(i.agente) + '/idea', 'POST', { nome: i.nome, versione: i.versione, ...b });
    if (done) say(done);
  } finally { await refresh(true); }
});
const dayName = (d, o = { day: 'numeric', month: 'short' }) => new Date(d + 'T12:00').toLocaleDateString('it-IT', o);
// A step can also be a task in Yuvomi: ticking it in one place is enough.
function toYuvomi(i, s, refresh) {
  const d = h('input', { type: 'date', 'aria-label': 'Data' });
  sheet('Metti in Yuvomi', h('p', { className: 'soft', style: 'margin-top:0' }, s.testo), h('form', { onsubmit: act(async () => { try { await api('/api/a/' + encodeURIComponent(i.agente) + '/idea', 'POST', { nome: i.nome, versione: i.versione, yuvomi: true, riga: s.riga, data: d.value || undefined }); say('Aggiunto in Yuvomi.'); } finally { d.closest('dialog').close(); await refresh(true); } }) },
    h('label', { className: 'data' }, 'Entro il (facoltativo)', d), h('p', { className: 'soft' }, 'La vede anche la famiglia. Se la spunti qui o in Yuvomi, si spunta in tutti e due.'), h('div', { className: 'riga' }, h('span', { className: 'spazio' }), h('button', { className: 'pieno' }, 'Aggiungi'))));
}
const step = (i, s, was, yuvomi, refresh) => h('div', { className: 'passo' + (was ? ' fatto' : '') }, h('label', {}, h('input', { type: 'checkbox', checked: was, disabled: !!i.lavoro, 'data-id': projectKey(i) + s.riga, onchange: changeProject(i, { riga: s.riga, fatto: !was }, '', refresh) }), h('span', { html: md(s.testo).replace(/^<p>|<\/p>$/g, '') })),
  !was && (s.yuvomi ? tag('', s.scade ? 'entro ' + dayName(s.scade) : 'in Yuvomi') : yuvomi && !i.lavoro && ['corso', 'decidere', 'avanti'].includes(i.fase) && h('button', { className: 'tondo mini-tondo', title: 'Metti in Yuvomi', 'aria-label': 'Metti in Yuvomi: ' + s.testo, 'data-id': 'y' + projectKey(i) + s.riga, onclick: () => toYuvomi(i, s, refresh) }, draw1('_agenda'))));
function projectText(i, yuvomi, refresh) {
  const out = []; let buf = []; const flush = () => { if (buf.join('').trim()) out.push(h('div', { className: 'msg', html: md(buf.join('\n')) })); buf = []; };
  i.testo.replace(/\r/g, '').split('\n').forEach((x, n) => {
    const s = /^\s*[-*] \[([ xX])\] (.*)$/.exec(x); if (!s) { if (!/^(# |\*\*Stato:\*\* )/.test(x)) buf.push(x.replace(/^_(.+)_$/, '*$1*')); return; }
    flush(); out.push(step(i, i.elenco.find(x => x.riga === n) || { riga: n, testo: s[2] }, s[1] !== ' ', yuvomi, refresh));
  });
  flush(); return out;
}
function projectButtons(i, refresh) {
  const go = (stato, label, msg, full) => h('button', { className: full ? 'pieno' : '', onclick: changeProject(i, { stato }, msg, refresh) }, label), f = i.fase;
  const tell = h('button', { onclick: () => direct(i.titolo, nameOf(i.agente), async x => { if (i.lavoro) await api('/api/lavori/' + i.lavoro + '/rispondi', 'POST', { testo: x }); else await api('/api/a/' + encodeURIComponent(i.agente) + '/lavori', 'POST', { testo: x + '\n\nRiguarda il progetto «' + i.titolo + '»: documenti/idee/' + i.nome, modo: 'web' }); await refresh(true); }) }, 'Dai indicazioni');
  const yes = go('iniziata', 'Lo faccio', 'In corso: ' + i.titolo, true), later = go('rimandata', 'Più avanti', 'Messo in Più avanti.'), no = go('archiviata', 'No', i.lavoro ? 'Scartato.' : 'Messo tra gli scartati.');
  return h('div', { className: 'riga' }, f === 'decidere' ? [yes, later, no, tell] : f === 'avanti' ? [yes, no, tell]
    : f === 'corso' ? [h('button', { className: 'pieno', onclick: tell.click.bind(tell) }, 'Dai indicazioni'), go('finita', 'Finito', 'Finito: ' + i.titolo), later, no]
    : i.stato && [go('', 'Riprendi', 'Rimesso tra quelli da decidere.')]);
}
// Rows in five phases, for one assistant or for all of them.
function projectList(l, o) {
  const row = i => h('details', { className: 'lavoro progetto', style: hue(i.agente), 'data-g': projectKey(i), open: opened.has(projectKey(i)), ontoggle: e => { e.target.open ? opened.add(projectKey(i)) : opened.delete(projectKey(i)); } },
    h('summary', {}, o.all && icon(i.agente), h('span', { className: 'nome' }, h('span', { className: 'titolo' }, i.titolo), h('span', { className: 'soft' }, [o.all && [i.agente, ...(i.anche || [])].map(nameOf).join(', '), i.fase === 'corso' && i.prossimo ? 'Prossimo: ' + i.prossimo : i.passi ? i.fatti + ' di ' + i.passi + ' passi' : 'Senza passi'].filter(Boolean).join(' · '))), i.lavoro ? tag('nuovo') : i.fase === 'corso' && i.passi > 0 && tag('', i.fatti + ' di ' + i.passi), draw1('_freccia', 'freccia')),
    h('div', { className: 'dentro' }, i.da && h('p', { className: 'soft' }, 'Da: ' + i.da), projectText(i, o.yuvomi, o.refresh), projectButtons(i, o.refresh)));
  const of = f => l.filter(i => i.fase === f), group = (t, l) => l.length > 0 && [h('div', { className: 'gruppo' }, h('h2', {}, t + ' · ' + l.length)), h('div', { className: 'lista' }, l.map(row))], ended = [...of('finito'), ...of('no')];
  return [of('corso').length ? group('In corso', of('corso')) : h('p', { className: 'soft' }, 'Nessun progetto in corso. Scegline uno o due, non di più.'), group('Da decidere', of('decidere').sort((a, b) => !!b.lavoro - !!a.lavoro)), group('Più avanti', of('avanti')),
    ended.length > 0 && [h('button', { className: 'apri', 'aria-expanded': String(showDone), onclick: () => { showDone = !showDone; o.draw(); } }, draw1('_freccia', 'freccia'), 'Finiti e scartati · ' + ended.length), showDone && h('div', { className: 'lista' }, ended.map(row))]];
}
function projects() {
  const box = h('div'); let d, who = '';
  app.replaceChildren(heading('_progetti', 'Progetti'), box);
  const draw = () => {
    const l = d.progetti.filter(i => !who || i.agente === who || i.anche?.includes(who)), have = d.assistenti.filter(a => d.progetti.some(i => i.agente === a.id || i.anche?.includes(a.id)));
    box.replaceChildren(...[have.length > 1 && h('div', { className: 'riga sopra-lista' }, h('select', { 'aria-label': 'Di chi', onchange: e => { who = e.target.value; draw(); } }, h('option', { value: '' }, 'Di tutti'), have.map(a => h('option', { value: a.id, selected: a.id === who }, a.nome)))),
      d.progetti.length ? projectList(l, { all: true, yuvomi: d.yuvomi, refresh, draw }) : h('p', { className: 'soft' }, 'Ancora nessun progetto. Manda un\'idea nell\'Inbox: dopo lo studio trovi qui la sua scheda.')].flat(9).filter(Boolean));
    if (goal) { box.querySelector('[data-g="' + CSS.escape(goal) + '"]')?.scrollIntoView({ block: 'start' }); goal = ''; }
  };
  const refresh = async force => { const x = await api('/api/progetti'), s = JSON.stringify(x); if ((s === seen && !force) || (!force && document.activeElement?.tagName === 'SELECT')) return; seen = s; d = x; if (route() === '_progetti') draw(); };
  return loop(() => refresh(false));
}

// How much of Claude is used, and how much it would be after studying what waits.
function usage(u, refresh) {
  const pc = x => Math.round(x * 100), read = h('button', { className: 'piccolo', 'data-id': 'uso', onclick: act(async e => { const b = e.currentTarget; b.textContent = 'Leggo…'; try { await api('/api/uso', 'POST', {}); } finally { b.textContent = 'Aggiorna'; } await refresh(); }) }, u.ora ? 'Aggiorna' : 'Leggi ora');
  const bar = w => { const a = pc(w.usato), z = pc(w.dopo), full = z >= 100;
    return h('div', { className: 'finestra' }, h('div', { className: 'capo' }, h('span', {}, w.nome), h('strong', {}, a + '%'), u.risorse > 0 && h('span', { className: full ? 'troppo' : 'soft' }, full ? 'non basta per tutto' : z > a ? 'dopo: circa ' + z + '%' : 'dopo: quasi uguale'), h('span', { className: 'spazio' }), h('span', { className: 'soft' }, w.finita ? 'azzerata, da rileggere' : 'si azzera ' + when(w.fino))),
      h('div', { className: 'metro', role: 'img', 'aria-label': w.nome + ': usato ' + a + '%' + (u.risorse ? ', stima dopo lo studio ' + z + '%' : '') }, h('span', { className: 'usato', style: 'width:' + Math.min(100, w.usato * 100) + '%' }), u.risorse > 0 && h('span', { className: 'poi', style: 'width:' + Math.min(100 - Math.min(100, w.usato * 100), (w.dopo - w.usato) * 100) + '%' }))); };
  return h('section', { className: 'foglio uso', 'aria-label': 'Uso di Claude' }, h('h2', { className: 'titolo-scheda' }, seal('_ai'), 'Uso di Claude', h('span', { className: 'spazio' }), read), u.finestre.map(bar),
    h('p', { className: 'soft' }, (u.risorse ? (u.risorse === 1 ? '1 risorsa' : u.risorse + ' risorse') + ' da studiare: la parte a righe è una stima.' : 'Niente da studiare in attesa.') + (u.ora ? ' Letto ' + when(u.ora) + '.' : ' Uso non ancora letto.')));
}

function home() {
  const up = h('div'), box = h('div'); let over = 0;
  app.replaceChildren(up, box);
  const open1 = (id, job) => { if (job) { opened.add(job); goal = job; } location.hash = id; };
  // Files can be dropped straight on an assistant, or on the inbox.
  const target = (el, url, where) => onDrop(el, files => sendFiles(url, files, up, where), on => { over = on; });
  const card = a => target(h('button', { className: 'ass', style: hue(a.id), 'data-id': a.id, onclick: () => open1(a.id) },
    h('span', { className: 'capo' }, icon(a.id), h('strong', {}, a.nome), a.ai !== 'claude' && h('span', { className: 'ia' }, AI[a.ai])), h('span', { className: 'ruolo' }, a.ruolo),
    h('span', { className: 'segni' }, a.alLavoro && tag('in corso', a.attivita || 'Al lavoro'), a.daApprovare > 0 && tag('da approvare', a.daApprovare + ' da approvare'), a.coda > 0 && tag('in coda', a.coda + ' in coda'),
      a.errori > 0 && tag('errore', a.errori === 1 ? '1 errore' : a.errori + ' errori'), a.nuovi > 0 && tag('', a.nuovi === 1 ? '1 materiale nuovo' : a.nuovi + ' materiali nuovi'),
      !(a.alLavoro || a.daApprovare || a.coda || a.errori || a.nuovi) && tag('', 'Libero'))), '/api/a/' + encodeURIComponent(a.id) + '/materiali', a.nome);
  // What waits for the user comes first.
  const todo = d => {
    const some = (n, one, many) => n > 0 && (n === 1 ? '1 ' + one : n + ' ' + many), line = (id, t, what) => h('li', {}, h('button', { 'data-id': 'eroe-' + id, onclick: () => open1(id) }, seal(id), h('span', { className: 'cosa' }, h('strong', {}, t), h('span', { className: 'soft' }, what.filter(Boolean).join(' · '))), draw1('_freccia', 'freccia')));
    const l = [...d.assistenti.filter(a => a.daApprovare || a.errori).map(a => line(a.id, a.nome, [some(a.daApprovare, 'proposta da approvare', 'proposte da approvare'), some(a.errori, 'errore', 'errori')])), ...(d.inbox.scegli > 0 ? [line('_inbox', 'Inbox', [some(d.inbox.scegli, 'file da assegnare', 'file da assegnare')])] : [])];
    const live = d.assistenti.filter(a => a.alLavoro).map(a => a.nome);
    return h('section', { className: 'eroe' }, h('h2', { className: 'titolo-scheda' }, seal(l.length ? '_mano' : '_bene'), l.length ? 'Tocca a te' : 'Niente ti aspetta'), l.length ? h('ul', { className: 'righe' }, l) : h('p', { className: 'soft' }, live.length ? 'Al lavoro: ' + live.join(', ') + '.' : 'La squadra è libera.'));
  };
  // Today and the next days, from Yuvomi. Only to read.
  const days = a => {
    const now = a.righe.filter(x => x.giorno === a.oggi), next = a.righe.filter(x => x.giorno > a.oggi).slice(0, 5), more = a.righe.length - now.length - next.length;
    const row = (x, day) => h('li', {}, h('span', { className: 'quando' }, day && h('span', {}, dayName(x.giorno, { weekday: 'short', day: 'numeric' })), x.ora || (!day && (x.tardi ? 'tardi' : x.tipo === 'evento' ? 'giorno' : 'oggi'))), h('span', { className: 'cosa' }, h('span', {}, x.titolo), h('span', { className: 'soft' }, x.tipo === 'evento' ? x.dove || 'appuntamento' : x.tardi ? 'attività, era per il ' + dayName(x.tardi) : 'attività')));
    return h('section', { className: 'foglio agenda', 'aria-label': 'Oggi' }, h('h2', { className: 'titolo-scheda' }, seal('_agenda'), 'Oggi'), a.errore && h('p', { className: 'guasto' }, a.errore + (a.letto ? ' Questi sono gli ultimi dati letti.' : '')),
      now.length ? h('ul', {}, now.map(x => row(x))) : a.letto && h('p', { className: 'soft' }, 'Niente in calendario e nessuna attività per oggi.'),
      next.length > 0 && [h('h3', {}, 'Prossimi giorni'), h('ul', {}, next.map(x => row(x, true)))], h('p', { className: 'soft' }, ['Da Yuvomi', more > 0 && 'altri ' + more + ' in settimana', a.senzaData > 0 && (a.senzaData === 1 ? '1 attività senza data' : a.senzaData + ' attività senza data')].filter(Boolean).join(' · ')));
  };
  // Open projects, each with its next steps.
  const going = (p, yuvomi) => [h('div', { className: 'capitolo' }, h('h2', {}, 'Progetti in corso' + (p.corso.length ? ' · ' + p.corso.length : '')), h('a', { href: '#_progetti', className: 'soft' }, p.decidere ? p.decidere + ' da decidere' : 'Tutti i progetti')),
    p.corso.length ? h('div', { className: 'griglia larga' }, p.corso.map(i => h('section', { className: 'foglio aperto', style: hue(i.agente), 'aria-label': i.titolo }, h('button', { className: 'capo', 'data-id': projectKey(i), onclick: () => { opened.add(projectKey(i)); goal = projectKey(i); location.hash = '_progetti'; } }, icon(i.agente), h('span', { className: 'cosa' }, h('strong', {}, i.titolo), h('span', { className: 'soft' }, nameOf(i.agente) + (i.passi ? ' · ' + i.fatti + ' di ' + i.passi : ''))), draw1('_freccia', 'freccia')),
      i.aperti.map(x => step(i, x, false, yuvomi, refresh)), i.passi - i.fatti > i.aperti.length && h('p', { className: 'soft' }, 'e altri ' + (i.passi - i.fatti - i.aperti.length)), !i.passi && h('p', { className: 'soft' }, 'Senza passi: dai indicazioni per prepararli.'))))
      : h('div', { className: 'foglio vuoto' }, h('span', { className: 'soft' }, p.decidere ? 'Scegli uno o due progetti da portare avanti: li trovi qui, con i passi da spuntare.' : 'Nessun progetto in corso.'), p.decidere > 0 && h('button', { 'data-id': 'scegli', onclick: () => open1('_progetti') }, 'Scegli'))];
  const refresh = async () => {
    const d = await api('/api/squadra'), t = new Date(), s = JSON.stringify([d, t.toDateString(), t.getHours()]); if (route()) return;
    shell(d); if (s === seen || over) return; seen = s;
    const focus = document.activeElement?.dataset?.id, top0 = box.querySelector('.log ul')?.scrollTop || 0, hour = t.getHours();
    const name = id => d.assistenti.find(a => a.id === id)?.nome || id;
    const log = h('section', { className: 'foglio log' + (allLog ? ' tutto' : ''), 'aria-label': 'Attività' }, h('h2', { className: 'titolo-scheda' }, seal('_ora'), 'Attività'),
      d.log.length ? h('ul', { className: 'righe' }, d.log.map(j => h('li', {}, h('button', { className: j.stato === 'in corso' ? 'ora' : '', style: hue(j.agente), 'data-id': j.id, onclick: () => open1(j.agente, j.id) }, icon(j.agente),
        h('span', { className: 'cosa' }, h('span', { className: 'chi' }, h('strong', {}, name(j.agente)), h('time', {}, when(j.ora))), h('span', { className: 'titolo' }, j.titolo), tag(j.stato, j.stato === 'in corso' ? j.attivita || 'Al lavoro' : j.stato), j.ia && h('span', { className: 'ia' }, j.ia))))))
        : h('p', { className: 'soft' }, 'Ancora nessuna attività.'),
      d.log.length > 3 && h('button', { className: 'altro', 'data-id': 'altro', onclick: e => { allLog = !allLog; e.target.closest('.log').classList.toggle('tutto', allLog); e.target.textContent = allLog ? 'Mostra meno' : 'Mostra tutte'; } }, allLog ? 'Mostra meno' : 'Mostra tutte'));
    box.replaceChildren(...[
      h('div', { className: 'saluto' }, h('div', {}, h('p', { className: 'sopra-titolo' }, t.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })), h('h1', {}, (hour < 5 || hour > 17 ? 'Buonasera' : hour < 13 ? 'Buongiorno' : 'Buon pomeriggio') + (d.nome ? ', ' + d.nome : ''))),
        target(h('button', { className: 'solo-largo', 'data-id': '_inbox', onclick: () => open1('_inbox') }, draw1('_inbox'), 'Inbox'), '/api/inbox', 'Inbox'), h('button', { className: 'pieno solo-largo', 'data-id': '_nuovo', onclick: newJob }, draw1('_piu'), 'Nuovo lavoro')),
      d.pausa && h('div', { className: 'allerta' }, 'Claude ha finito i token. Lavorano le AI di riserva, dove ci sono. Riprovo con Claude dopo le ' + when(d.pausa) + '.'),
      !d.claude && h('div', { className: 'allerta' }, 'Claude non è ancora collegato. Aggiungi CLAUDE_CODE_OAUTH_TOKEN nelle impostazioni dell\'app su Umbrel.'),
      h('div', { className: 'alto' }, todo(d), usage(d.uso, refresh)), h('div', { className: 'alto' + (d.agenda ? ' con-agenda' : ' solo') }, h('div', {}, going(d.progetti, d.yuvomi)), d.agenda && days(d.agenda)), h('div', { className: 'piano' }, d.assistenti.length ? [h('div', { className: 'capitolo' }, h('h2', {}, 'Assistenti'), h('span', { className: 'soft solo-mouse' }, 'Trascina i file su un assistente: finiscono nei suoi materiali.')), h('div', { className: 'griglia' }, grouped().flatMap(g => g[1]).map(card))] : h('p', {}, 'Nessun assistente trovato nella cartella Squadra.'), log), guide()].filter(Boolean));
    const ul = box.querySelector('.log ul'); if (ul) ul.scrollTop = top0;
    if (focus) box.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  };
  return loop(refresh);
}

// Calls upload with the dropped files. Folders cannot be sent by the browser as they are.
function onDrop(el, upload, mark = () => {}) {
  const on = v => { el.classList.toggle('sopra', v); mark(v); };
  el.addEventListener('dragover', e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; on(true); });
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) on(false); });
  el.addEventListener('drop', e => {
    e.preventDefault(); on(false);
    const items = [...e.dataTransfer.items].filter(i => i.kind === 'file'), files = items.filter(i => !i.webkitGetAsEntry?.()?.isDirectory).map(i => i.getAsFile()).filter(Boolean);
    if (files.length < items.length) say('Le cartelle non si possono trascinare: apri la cartella e trascina i file.');
    if (files.length) upload(files);
  });
  return el;
}
// A file dropped beside the target would replace the page.
for (const e of ['dragover', 'drop']) addEventListener(e, ev => { if (ev.dataTransfer?.types.includes('Files') && !ev.defaultPrevented) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'none'; } });

async function sendFiles(url, files, host, where) {
  const bar = h('progress', { max: 1, value: 0 }), lab = h('p', { className: 'soft' }), box = h('div', { className: 'foglio' }, lab, bar); host.prepend(box);
  let done = 0;
  for (const [i, f] of files.entries()) {
    lab.textContent = `Carico ${f.name} (${i + 1} di ${files.length})`;
    try {
      await new Promise((ok, ko) => {
        const x = new XMLHttpRequest(); x.open('PUT', url + '?nome=' + encodeURIComponent(f.name)); x.setRequestHeader('X-Squadra', '1'); x.setRequestHeader('Content-Type', 'application/octet-stream');
        x.upload.onprogress = e => { if (e.lengthComputable) bar.value = e.loaded / e.total; };
        x.onload = () => { let o = {}; try { o = JSON.parse(x.responseText); } catch { /* not ours */ } x.status === 200 ? ok() : ko(new Error(o.errore || `Errore ${x.status}`)); };
        x.onerror = () => ko(new Error('connessione interrotta')); x.send(f);
      }); done++;
    } catch (e) { say(`${f.name}: ${e.message}`); }
  }
  box.remove(); if (done) say((where ? where + ': ' : '') + (done === 1 ? '1 file caricato.' : done + ' file caricati.'));
}
function dropZone(upload) {
  const pick = h('input', { type: 'file', multiple: true, hidden: true, onchange: e => upload([...e.target.files]) });
  const zone = h('div', { className: 'zona' }, h('p', {}, 'Trascina qui foto, video, audio, PDF, Word o testi'), h('div', { className: 'riga' }, h('button', { onclick: () => pick.click() }, 'Scegli file'), pick));
  return onDrop(zone, upload);
}
const thumb = (m, url) => m.tipo === 'foto' && !/hei[cf]$/i.test(m.nome) && m.peso < 15e6 ? h('img', { className: 'mini', loading: 'lazy', alt: '', src: url }) : h('span', { className: 'mini' }, m.tipo);

// An album is shown as one line, with its files underneath.
const fileName = (m, url) => m.file ? [m.nome.replace(/\.album$/i, ''), h('span', { className: 'soft' }, m.file.length + ' file: ', m.file.map((f, i) => [i ? ' · ' : '', h('a', { href: url('/' + f.nome), target: '_blank', rel: 'noopener' }, f.nome)]))] : h('a', { href: url(''), target: '_blank', rel: 'noopener' }, m.nome);
const cover = (m, url) => { const f = m.file?.find(f => f.tipo === 'foto' && !/hei[cf]$/i.test(f.nome)); return f ? h('img', { className: 'mini', loading: 'lazy', alt: '', src: url('/' + f.nome) }) : thumb(m, url('')); };

// Rows that can be ticked. all: the keys that can be ticked now; a key that goes away is dropped.
function picker(redraw) {
  const p = { on: false, set: new Set(), stop() { p.on = false; p.set.clear(); } };
  p.open = all => all.length > 0 && !p.on && h('button', { onclick: () => { p.on = true; redraw(); } }, 'Seleziona');
  p.box = (key, label, off) => p.on && h('input', { type: 'checkbox', className: 'spunta', 'data-p': key, 'aria-label': 'Seleziona ' + label, checked: p.set.has(key), disabled: !!off, onchange: e => { e.target.checked ? p.set.add(key) : p.set.delete(key); redraw(); app.querySelector(`[data-p="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }); } });
  p.bar = (all, ...buttons) => {
    for (const k of p.set) if (!all.includes(k)) p.set.delete(k);
    if (!p.on) return null;
    const n = p.set.size, full = n > 0 && n === all.length;
    return h('div', { className: 'barra', role: 'toolbar', 'aria-label': 'Righe selezionate' }, h('strong', { 'aria-live': 'polite' }, n === 1 ? '1 selezionata' : n + ' selezionate'),
      h('button', { onclick: () => { if (full) p.set.clear(); else for (const k of all) p.set.add(k); redraw(); } }, full ? 'Nessuna' : 'Tutte'), h('button', { onclick: () => { p.stop(); redraw(); } }, 'Annulla'), h('span', { className: 'spazio' }), n > 0 && buttons);
  };
  return p;
}
const rows = n => n === 1 ? '1 riga' : n + ' righe';
// Deleted rows can be taken back from the trash, so there is no question first.
const trashButton = (p, what, after) => h('button', { className: 'via', onclick: act(async () => {
  const r = await api('/api/elimina', 'POST', { ...what, nomi: [...p.set] }); p.stop();
  say(rows(r.fatti) + ' nel Cestino.' + (r.saltati ? ' ' + rows(r.saltati) + ' no: al lavoro o già spostate.' : '')); await after();
}) }, 'Elimina');

function trash() {
  const box = h('div'); let d; const p = picker(() => draw());
  const where = x => x.cosa === 'inbox' ? 'Inbox' : x.agente[0].toUpperCase() + x.agente.slice(1).replace(/-/g, ' ') + (x.cosa === 'lavori' ? ' · lavoro' : ' · materiale');
  const back = ids => act(async () => { const r = await api('/api/cestino/ripristina', 'POST', { nomi: ids() }); p.stop(); say(r.fatti === 1 ? 'Ripristinata 1 riga.' : 'Ripristinate ' + r.fatti + ' righe.'); await refresh(true); });
  const draw = () => {
    const all = d.righe.map(x => x.id);
    box.replaceChildren(h('div', { className: 'foglio' }, h('div', { className: 'riga sopra-lista' }, h('span', { className: 'soft' }, 'Ogni riga si cancella per sempre 30 giorni dopo l\'eliminazione.'), h('span', { className: 'spazio' }), p.open(all)),
      all.length ? h('ul', { className: 'file' }, d.righe.map(x => h('li', {}, p.box(x.id, x.nome), h('span', { className: 'nome' }, x.nome.replace(/\.album$/i, ''), h('span', { className: 'soft' }, where(x) + ' · fino al ' + new Date(x.scade).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }))),
        !p.on && h('button', { onclick: back(() => [x.id]) }, 'Ripristina')))) : h('p', { className: 'soft' }, 'Cestino vuoto.')), p.bar(all, h('button', { className: 'pieno', onclick: back(() => [...p.set]) }, 'Ripristina')) || '');
  };
  const refresh = async force => { const x = await api('/api/cestino'), s = JSON.stringify(x); if (s === seen && !force) return; seen = s; d = x; draw(); };
  app.replaceChildren(heading('_cestino', 'Cestino'), box);
  return loop(() => refresh(false));
}

function inbox() {
  const U = '/api/inbox', bodyEl = h('div'), list = h('div'), tele = h('div'); let busy = false, d; const p = picker(() => draw());
  const t = h('textarea', { placeholder: 'Incolla un link o un testo', 'aria-label': 'Link o testo', value: drafts.inbox || '', oninput: e => { drafts.inbox = e.target.value; } });
  const upload = async files => { if (busy || !files.length) return; busy = true; await sendFiles(U, files, bodyEl); busy = false; await refresh(true).catch(() => {}); };
  bodyEl.append(dropZone(upload), h('form', { className: 'foglio', onsubmit: act(async () => { await api(U + '/nota', 'POST', { testo: t.value }); t.value = drafts.inbox = ''; say('Salvato nell\'inbox.'); await refresh(true); }) }, t, h('div', { className: 'riga' }, h('span', { className: 'spazio' }), h('button', {}, 'Salva'))), list, tele);
  app.replaceChildren(heading('_inbox', 'Inbox'), bodyEl);
  const name = id => d.assistenti.find(a => a.id === id)?.nome || id;
  const move = (f, assistente, progetto) => act(async () => { await api(U + '/sposta', 'POST', { nome: f.nome, assistente, progetto }); say('Spostato: ' + name(assistente) + '.'); await refresh(true); });
  const url = f => x => U + '/file?p=' + encodeURIComponent(f.nome + x);
  const row = f => h('li', {}, p.box(f.nome, f.nome, f.stato === 'in corso'), cover(f, url(f)),
    h('span', { className: 'nome' }, fileName(f, url(f)), h('span', { className: 'soft' }, size(f.peso) + ' · ' + when(f.data))), f.scarica ? tag('in corso', 'scarica il video') : f.doppione ? tag('', 'già in ' + f.doppione) : tag(f.stato),
    !p.on && f.stato !== 'in corso' && f.proposta && h('button', { className: 'pieno', onclick: move(f, f.proposta.assistente, f.proposta.progetto) }, name(f.proposta.assistente) + (f.proposta.progetto ? ' · ' + f.proposta.progetto : '')),
    !p.on && f.stato !== 'in corso' && !f.scarica && h('select', { 'aria-label': 'Manda a', onchange: e => e.target.value && move(f, e.target.value)() }, h('option', { value: '' }, 'Manda a…'), d.assistenti.map(a => h('option', { value: a.id }, a.nome))));
  const refresh = async force => {
    const x = await api(U), s = JSON.stringify(x);
    if ((s === seen && !force) || (!force && document.activeElement?.tagName === 'SELECT')) return; seen = s; d = x; draw();
  };
  const draw = () => {
    const b = d.telegram, all = d.file.filter(f => f.stato !== 'in corso').map(f => f.nome), can = d.file.some(f => f.pronto && f.stato !== 'in corso');
    list.replaceChildren(h('div', { className: 'foglio' }, h('div', { className: 'riga sopra-lista' }, h('span', { className: 'soft' }, `Il Coordinatore smista ogni ${d.ogni} minuti.`), h('span', { className: 'spazio' }), p.open(all),
      !p.on && can && h('button', { className: 'pieno', onclick: act(async () => { const r = await api(U + '/smista', 'POST', {}); say(r.avviati ? 'Smistamento avviato.' : 'Niente da smistare ora.'); await refresh(true); }) }, 'Smista ora')),
      d.file.length ? h('ul', { className: 'file' }, d.file.map(row)) : h('p', { className: 'soft' }, 'Inbox vuota. Puoi copiare i file anche in Z:\\Squadra\\_inbox.')), p.bar(all, trashButton(p, { cosa: 'inbox' }, () => refresh(true))) || '');
    tele.replaceChildren(h('div', { className: 'foglio' }, h('h2', {}, 'Telegram'), !b ? h('p', { className: 'soft' }, 'Non collegato. Crea un bot con @BotFather e aggiungi SQUADRA_TELEGRAM_TOKEN nelle impostazioni dell\'app su Umbrel.')
      : b.errore ? h('p', { className: 'guasto' }, b.errore)
      : b.collegato ? [h('p', { className: 'soft' }, `Collegato: inoltra quello che vuoi a @${b.bot}. File fino a 20 MB.`), h('label', { className: 'passo' }, h('input', { type: 'checkbox', checked: b.avvisi, onchange: act(async e => { const on = e.target.checked; try { await api(U + '/avvisi', 'POST', { attivi: on }); say(on ? 'Avvisi accesi.' : 'Avvisi spenti.'); } finally { await refresh(true); } }) }), h('span', {}, 'Avvisami quando tocca a me. Dalle 22 alle 7 senza suono.'))]
      : b.link ? [h('p', {}, 'Apri il bot dal tuo telefono e premi Avvia. Da quel momento ascolta solo te.'), h('button', { className: 'pieno', onclick: () => open(b.link, '_blank', 'noopener') }, 'Collega Telegram')] : h('p', { className: 'soft' }, 'Mi collego a Telegram…')));
  };
  return loop(() => refresh(false));
}

function models() {
  const U = '/api/ai', box = h('div'); let busy = false;
  app.replaceChildren(heading('_ai', 'AI'), box);
  const refresh = async force => {
    if (busy && !force) return;
    const d = await api(U), s = JSON.stringify(d);
    if ((s === seen && !force) || (!force && ['SELECT', 'INPUT'].includes(document.activeElement?.tagName))) return; seen = s;
    const put = (url, b, msg) => act(async () => { try { await api(U + url, 'PUT', typeof b === 'function' ? b() : b); say(msg || 'Salvato.'); } finally { await refresh(true); } });
    const test = ai => h('button', { onclick: act(async e => { const b = e.currentTarget; busy = true; b.textContent = 'Aspetto la risposta…'; try { const r = await api(U + '/prova', 'POST', { ai }); b.after(h('p', { className: 'soft', style: 'flex-basis:100%;margin:0' }, r.secondi + ' secondi: ' + r.testo)); } finally { busy = false; b.textContent = 'Prova'; } }) }, 'Prova');
    const on = x => tag(x ? 'applicato' : '', x ? 'collegata' : 'da collegare');
    const url = h('input', { type: 'url', value: d.locale.url, placeholder: 'http://192.168.1.10:11434', 'aria-label': 'Indirizzo di Ollama' });
    const pick = (a, k, opts) => h('select', { 'aria-label': (k === 'ai' ? 'AI di ' : 'Riserva di ') + a.nome, onchange: e => put('/assistente', { id: a.id, [k]: e.target.value }, a.nome + ': salvato.')(e) }, opts.map(v => h('option', { value: v, selected: a[k] === v, disabled: v !== 'nessuna' && !d[v].pronto && a[k] !== v }, v === 'nessuna' ? 'Nessuna' : AI[v])));
    box.replaceChildren(h('div', { className: 'motori' },
      h('div', { className: 'foglio' }, h('h2', {}, 'Claude ', on(d.claude.pronto)), h('p', { className: 'soft' }, d.claude.pausa ? d.claude.pausa.testo + ' Riprovo dopo le ' + when(d.claude.pausa.fino) + '.' : 'La più capace. Usa il tuo abbonamento.')),
      h('div', { className: 'foglio' }, h('h2', {}, 'Gemini ', on(d.gemini.pronto)), h('p', { className: 'soft' }, d.gemini.pronto ? 'Modello ' + d.gemini.modello + '. I file che legge vanno a Google.' : 'Crea una chiave su aistudio.google.com e aggiungi SQUADRA_GEMINI_KEY nelle impostazioni dell\'app su Umbrel, servizio web.'), d.gemini.pronto && h('div', { className: 'riga' }, test('gemini'))),
      h('div', { className: 'foglio' }, h('h2', {}, 'AI locale ', on(d.locale.pronto)), h('p', { className: 'soft' }, 'Ollama in casa: niente esce dalla rete. Più lenta, meno precisa, senza ricerca sul web.'),
        h('form', { className: 'riga', onsubmit: put('/locale', () => ({ url: url.value })) }, url, h('button', {}, 'Collega')),
        d.locale.url && d.locale.modelli === null && h('p', { className: 'soft', style: 'margin-top:8px' }, 'Ora non risponde.'),
        d.locale.modelli?.length > 0 && h('div', { className: 'riga' }, h('select', { 'aria-label': 'Modello locale', onchange: e => put('/locale', { url: d.locale.url, modello: e.target.value })(e) }, d.locale.modelli.map(m => h('option', { value: m.nome, selected: m.nome === d.locale.modello }, m.nome + ' · ' + size(m.peso) + (m.vede ? ' · vede le foto' : '')))), test('locale')))),
      h('div', { className: 'foglio' }, h('h2', {}, 'Servizi collegati'), h('p', { className: 'soft' }, 'Li usa solo Claude. Le variabili si aggiungono nelle impostazioni dell\'app su Umbrel, servizio web.'),
        h('ul', { className: 'file servizi' }, d.collegamenti.map(l => h('li', {}, h('span', { className: 'nome' }, l.nome, h('span', { className: 'soft' }, !l.pronto ? 'Mancano: ' + l.servono.join(', ') : l.errore || l.chi.map(id => d.assistenti.find(a => a.id === id)?.nome || id).join(', '))), tag(l.errore ? 'errore' : l.pronto ? 'applicato' : '', l.errore ? 'da controllare' : l.pronto ? 'collegato' : 'da collegare'))))),
      h('div', { className: 'foglio' }, h('h2', {}, 'Chi usa cosa'), h('p', { className: 'soft' }, 'La riserva lavora quando la prima AI ha finito i token o non risponde. Non applica mai le proposte approvate.'),
        h('div', { className: 'riga', style: 'margin:0 0 10px' }, h('span', {}, 'Riserva per tutti:'), ['nessuna', 'gemini', 'locale'].filter(v => v === 'nessuna' || d[v].pronto).map(v => h('button', { onclick: put('/assistente', { id: '*', riserva: v }) }, v === 'nessuna' ? 'Nessuna' : AI[v]))),
        h('ul', { className: 'file scelte' }, d.assistenti.map(a => h('li', { style: hue(a.id) }, icon(a.id), h('strong', { className: 'nome' }, a.nome), h('label', {}, h('span', { className: 'soft' }, 'AI'), pick(a, 'ai', Object.keys(AI))), h('label', {}, h('span', { className: 'soft' }, 'Riserva'), pick(a, 'riserva', ['nessuna', ...Object.keys(AI)])))))));
  };
  return loop(() => refresh(false));
}

function person(id) {
  const U = '/api/a/' + encodeURIComponent(id); let d, busy = false, note; const p = picker(() => draw());
  const nome = id[0].toUpperCase() + id.slice(1).replace(/-/g, ' ');
  const bodyEl = h('div'), bar = h('div', { role: 'tablist' });
  app.replaceChildren(heading(id, nome), h('div', { className: 'schede' }, bar), bodyEl);
  write = () => { if (!d) return; tab = 'lavori'; note = null; p.stop(); tabs(); draw(); const t = bodyEl.querySelector('textarea'); t?.focus({ preventScroll: true }); scrollTo({ top: 0 }); };
  const tabs = () => bar.replaceChildren(...[['lavori', 'Lavori'], ['materiali', 'Materiali'], ...(d.idee.length ? [['idee', 'Progetti']] : []), ['risultati', 'Risultati'], ['quaderno', 'Quaderno']].map(([k, t]) => {
    const n = k === 'lavori' ? d.lavori.filter(j => j.stato === 'da approvare').length : k === 'materiali' ? d.materiali.filter(m => m.stato === 'nuovo').length : 0;
    return h('button', { role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; note = null; p.stop(); tabs(); draw(); } }, t, count(n));
  }));
  const refresh = async force => {
    const x = await api(U), s = JSON.stringify(x);
    if (s === seen && !force) return; seen = s; d = x; tabs();
    if (tab !== 'quaderno' || !note) draw();
    if (goal) { bodyEl.querySelectorAll('details.lavoro')[d.lavori.findIndex(j => j.id === goal)]?.scrollIntoView({ block: 'start' }); goal = ''; }
    if (compose) { compose = false; write(); }
  };
  const fileUrl = p => U + '/file?p=' + encodeURIComponent(p);
  const draft = (k, at) => h('textarea', { ...at, value: drafts[k] || '', 'data-k': k, oninput: e => { drafts[k] = e.target.value; } });
  const radio = (name, opts) => h('span', { className: 'scelta', role: 'radiogroup' }, opts.map(([v, t], i) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: (drafts[name] || opts[0][0]) === v, onchange: () => { drafts[name] = v; } }), t)));

  const busyJob = j => j.stato === 'in corso' || j.stato === 'in coda';
  function jobs() {
    const free = d.lavori.filter(j => !busyJob(j)).map(j => j.id);
    const t = draft(id + ':nuovo', { placeholder: 'Scrivi un lavoro da fare. Di\' anche quando è finito: "fatto quando…"', 'aria-label': 'Nuovo lavoro' });
    return [h('form', { className: 'foglio', onsubmit: act(async () => {
      const j = await api(U + '/lavori', 'POST', { testo: t.value, modo: drafts.modo || 'web', modello: drafts.modello || 'veloce', ia: drafts[id + ':ia'] || undefined }); drafts[id + ':nuovo'] = ''; opened.add(j.id); await refresh(true);
    }) }, t, h('div', { className: 'riga' }, radio('modo', [['web', 'Cerca sul web'], ['materiali', 'Usa i materiali']]), radio('modello', [['veloce', 'Veloce'], ['approfondito', 'Approfondito']]),
      d.ai.pronte.length > 1 && h('select', { 'aria-label': 'AI per questo lavoro', onchange: e => { drafts[id + ':ia'] = e.target.value; } }, [['', 'AI: ' + AI[d.ai.ai]], ...d.ai.pronte.filter(x => x !== d.ai.ai).map(x => [x, 'Solo stavolta: ' + AI[x]])].map(([v, t]) => h('option', { value: v, selected: (drafts[id + ':ia'] || '') === v }, t))), h('span', { className: 'spazio' }), h('button', { className: 'pieno' }, 'Affida il lavoro'))),
      d.lavori.length > 0 && h('div', { className: 'gruppo' }, h('h2', {}, 'Lavori · ' + d.lavori.length), h('span', { className: 'spazio' }), p.open(free)),
      d.lavori.length ? h('div', { className: 'lista' }, d.lavori.map(p.on ? j => h('label', { className: 'lavoro scegli' }, p.box(j.id, j.messaggi[0].testo.slice(0, 80), busyJob(j)), h('span', { className: 'nome' }, h('span', { className: 'titolo' }, j.messaggi[0].testo), h('span', { className: 'soft' }, when(j.aggiornato))), tag(j.stato)) : job)) : h('p', { className: 'soft' }, 'Nessun lavoro per ora.'),
      p.bar(free, trashButton(p, { cosa: 'lavori', agente: id }, () => refresh(true)))];
  }
  const card = j => { const i = d.idee.find(i => i.lavoro === j.id); return i && [h('h3', {}, i.titolo), projectText(i, false, refresh), projectButtons(i, refresh)]; };
  function job(j) {
    const act1 = a => act(async () => { await api(`/api/lavori/${j.id}/${a}`, 'POST', {}); await refresh(true); });
    const live = j.stato === 'in corso' || j.stato === 'in coda', k = 'r:' + j.id, box = !live && draft(k, { placeholder: j.stato === 'da approvare' ? 'Oppure chiedi una modifica' : 'Rispondi o chiedi altro', 'aria-label': 'Risposta' });
    return h('details', { className: 'lavoro', open: opened.has(j.id), ontoggle: e => { e.target.open ? opened.add(j.id) : opened.delete(j.id); } },
      h('summary', {}, h('span', { className: 'nome' }, h('span', { className: 'titolo' }, j.messaggi[0].testo), h('span', { className: 'soft' }, when(j.aggiornato))), tag(j.stato, j.stato === 'in corso' ? j.attivita || 'Al lavoro' : j.stato), draw1('_freccia', 'freccia')),
      h('div', { className: 'dentro' }, j.messaggi.slice(0).map((m, i) => m.da === 'tu' ? (i || m.testo.length > 70) && h('div', { className: 'msg tu' }, m.testo) : [m.ia && h('p', { className: 'soft', style: 'margin:0 0 2px' }, 'Risposta di ' + m.ia + ': controllala con più attenzione.'), h('div', { className: 'msg', html: md(m.testo) })]),
        j.errore && h('p', { className: 'guasto' }, j.errore),
        j.stato === 'da approvare' && j.scheda ? h('div', { className: 'approva scheda' }, card(j)) : j.stato === 'da approvare' && h('div', { className: 'approva' }, h('p', {}, 'Vuoi che applichi questa proposta?'), h('div', { className: 'riga' }, h('button', { className: 'pieno', onclick: act1('approva') }, 'Approva'), h('button', { onclick: act1('scarta') }, 'Scarta'))),
        live ? h('button', { onclick: act1('ferma') }, 'Ferma') : h('form', { onsubmit: act(async () => { await api(`/api/lavori/${j.id}/rispondi`, 'POST', { testo: box.value }); drafts[k] = ''; await refresh(true); }) }, box, h('div', { className: 'riga' }, h('span', { className: 'spazio' }), h('button', {}, 'Invia')))));
  }
  const upload = async files => {
    if (busy || !files.length) return; busy = true;
    await sendFiles(U + '/materiali', files, bodyEl); busy = false; await refresh(true).catch(() => {});
  };
  function mats() {
    const t = draft(id + ':nota', { placeholder: 'Incolla un link o un testo', 'aria-label': 'Link o testo' });
    const fresh = d.materiali.filter(m => m.stato === 'nuovo' && m.tipo !== 'altro' && !m.di && !m.scarica).length, busyMat = m => busyJob(m);
    // Three groups, by whose turn it is. They follow the state, nobody has to move anything.
    const yours = d.materiali.filter(m => ['da approvare', 'errore', 'fermato'].includes(m.stato)), todo = d.materiali.filter(m => m.stato === 'nuovo' || busyMat(m)), done = d.materiali.filter(m => !yours.includes(m) && !todo.includes(m));
    const all = [...yours, ...todo, ...(showDone ? done : [])].filter(m => !busyMat(m)).map(m => m.nome);
    const study = (nomi, label) => h('button', { onclick: act(async () => { const l = nomi(), r = await api(U + '/studia', 'POST', { nomi: l }); p.stop(); say(r.avviati === 1 ? '1 materiale in coda.' : r.avviati + ' materiali in coda.'); await refresh(true); }) }, label);
    const markAs = (nomi, stato, label) => h('button', { onclick: act(async () => { const r = await api(U + '/segna', 'POST', { nomi: nomi(), stato }); p.stop(); say((r.fatti === 1 ? '1 materiale spostato' : r.fatti + ' materiali spostati') + (stato === 'nuovo' ? ' in Da guardare.' : ' nei Fatti.')); await refresh(true); }) }, label);
    const see = m => m.lavoro && d.lavori.some(j => j.id === m.lavoro) && h('button', { className: m.stato === 'da approvare' ? 'pieno' : '', onclick: () => { opened.add(m.lavoro); tab = 'lavori'; tabs(); draw(); [...bodyEl.querySelectorAll('details.lavoro')][d.lavori.findIndex(j => j.id === m.lavoro)]?.scrollIntoView({ block: 'center' }); } }, 'Vedi');
    // A copy opens what it copies: the idea in the Progetti tab, or the file. Older marks have no path, there the name is the same.
    const copy = (m, text) => {
      const i = d.idee.find(i => !i.lavoro && i.nome === (m.doc ? m.doc.replace('idee/', '') : m.nome.split('/').at(-1)));
      if (i) return h('button', { className: 'segno', title: 'Apri «' + i.titolo + '»', 'aria-label': text + ': apri «' + i.titolo + '»', onclick: () => { opened.add(projectKey(i)); if (['finito', 'no'].includes(i.fase)) showDone = true; tab = 'idee'; tabs(); draw(); bodyEl.querySelector('[data-g="' + CSS.escape(projectKey(i)) + '"]')?.scrollIntoView({ block: 'center' }); } }, text + ' ›');
      return m.doc ? h('a', { className: 'segno', href: fileUrl('documenti/' + m.doc), target: '_blank', rel: 'noopener', title: 'Apri ' + m.doc }, text + ' ›') : tag('', text);
    };
    const row = m => h('li', {}, p.box(m.nome, m.nome, busyMat(m)), cover(m, x => fileUrl('materiali/' + m.nome + x)),
      h('span', { className: 'nome' }, fileName(m, x => fileUrl('materiali/' + m.nome + x)), h('span', { className: 'soft' }, size(m.peso) + ' · ' + when(m.data)), m.anteprima && ['nuovo', 'errore', 'fermato'].includes(m.stato) && h('span', { className: 'soft anteprima' }, m.anteprima)), m.scarica ? tag('in corso', 'scarica il video') : m.stato === 'nuovo' ? m.tipo === 'altro' ? tag('', 'non leggibile') : m.di && (m.di === 'documenti' ? copy(m, 'già nei documenti') : tag('', 'copia di un altro')) : m.stato === 'deciso' ? copy(m, 'deciso') : tag(m.stato),
      !p.on && !m.scarica && [see(m), !busyMat(m) && m.stato !== 'da approvare' && m.tipo !== 'altro' && h('button', { className: todo.includes(m) ? 'pieno' : '', onclick: () => direct(m.nome.split('/').at(-1), nome, async t => { await api(U + '/studia', 'POST', { nomi: [m.nome], indicazioni: t }); await refresh(true); }) }, 'Dai indicazioni'), !busyMat(m) && m.stato !== 'da approvare' && m.tipo !== 'altro' && study(() => [m.nome], done.includes(m) ? 'Studia di nuovo' : 'Studia'), ['nuovo', 'errore', 'fermato'].includes(m.stato) && markAs(() => [m.nome], 'non serve', 'Non serve')]);
    const chosen = l => [...p.set].filter(n => l.some(m => m.nome === n)), open = l => l.filter(m => m.stato !== 'da approvare');
    const buttons = () => [chosen(open([...yours, ...todo])).length > 0 && [study(() => chosen(open([...yours, ...todo])), 'Studia'), markAs(() => chosen(open([...yours, ...todo])), 'non serve', 'Non serve')],
      chosen(done).length > 0 && markAs(() => chosen(done), 'nuovo', 'Da guardare'), trashButton(p, { cosa: 'materiali', agente: id }, () => refresh(true))];
    const bar = p.bar(all); // drops what is no longer there before the buttons are made
    return [dropZone(upload), h('form', { className: 'foglio', onsubmit: act(async () => { await api(U + '/nota', 'POST', { testo: t.value }); drafts[id + ':nota'] = ''; say('Salvato nei materiali.'); await refresh(true); }) }, t, h('div', { className: 'riga' }, h('span', { className: 'soft' }, 'Dei link salvo il testo della pagina, o il video.'), h('span', { className: 'spazio' }), h('button', {}, 'Salva'))),
      yours.length > 0 && [h('div', { className: 'gruppo' }, h('h2', {}, 'Tocca a te · ' + yours.length), h('span', { className: 'spazio' }), p.open(all)), h('section', { className: 'foglio' }, h('ul', { className: 'file' }, yours.map(row)))],
      h('div', { className: 'gruppo' }, h('h2', {}, 'Da guardare · ' + todo.length), h('span', { className: 'spazio' }), !yours.length && p.open(all), fresh > 0 && !p.on && h('button', { className: 'pieno', onclick: act(async () => { const r = await api(U + '/studia', 'POST', {}); say(r.avviati === 1 ? '1 materiale in coda.' : r.avviati + ' materiali in coda.'); await refresh(true); }) }, 'Studia tutti ora')),
      h('section', { className: 'foglio' }, todo.length ? [h('p', { className: 'soft' }, d.auto === 'notte' ? 'Aprili e di\' cosa farne. Quelli che non guardi li studia di notte, un po\' alla volta. I file che ha già aspettano te.' : d.auto === 'anteprima' ? 'Per ogni file nuovo scrive un\'anteprima breve, che costa poco. Lo studio completo parte solo quando premi «Studia».' : 'Lo studio parte solo quando premi «Studia».'), h('ul', { className: 'file' }, todo.map(row))] : h('p', { className: 'soft', style: 'margin:0' }, 'Niente da guardare. Puoi mettere i file anche in Z:\\Squadra\\' + id + '\\materiali.')),
      done.length > 0 && [h('button', { className: 'apri', 'aria-expanded': String(showDone), onclick: () => { showDone = !showDone; draw(); } }, draw1('_freccia', 'freccia'), 'Fatti · ' + done.length), showDone && h('section', { className: 'foglio' }, h('ul', { className: 'file' }, done.map(row)))],
      bar && p.bar(all, buttons())];
  }
  const ideas = () => projectList(d.idee, { yuvomi: d.yuvomi, refresh, draw });
  const results = () => h('div', { className: 'foglio' }, d.risultati.length ? h('ul', { className: 'file' }, d.risultati.map(r => h('li', {}, h('span', { className: 'nome' }, h('a', { href: fileUrl('risultati/' + r.nome), target: '_blank', rel: 'noopener' }, r.nome), h('span', { className: 'soft' }, when(r.data)))))) : h('p', { className: 'soft' }, 'Qui trovi i file preparati da ' + nome + '.'));
  function notebook() {
    if (note) { const t = h('textarea', { className: 'quaderno', value: note.testo, 'aria-label': 'Quaderno', oninput: e => { note.testo = e.target.value; } });
      return [t, h('div', { className: 'riga' }, h('button', { className: 'pieno', onclick: act(async () => { await api(U + '/stato', 'PUT', note); note = null; say('Quaderno salvato.'); await refresh(true); }) }, 'Salva'), h('button', { onclick: () => { note = null; draw(); } }, 'Annulla'))]; }
    return h('div', { className: 'foglio' }, h('button', { onclick: () => { note = { testo: d.stato, versione: d.versione }; draw(); } }, 'Modifica'), h('div', { className: 'msg', style: 'margin-top:12px', html: md(d.stato || 'Quaderno vuoto.') }));
  }
  function draw() {
    if (busy) return;
    const a = document.activeElement, k = a?.dataset?.k, pos = k && [a.selectionStart, a.selectionEnd];
    bodyEl.replaceChildren(...[{ lavori: jobs, materiali: mats, idee: ideas, risultati: results, quaderno: notebook }[tab]()].flat(9).filter(Boolean));
    if (k) { const n = bodyEl.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); n.setSelectionRange(...pos); } }
  }
  return loop(() => refresh(false));
}
function start() { seen = ''; write = null; document.body.className = ''; shell(); const r = route(); scrollTo(0, 0); return r === '_inbox' ? inbox() : r === '_progetti' ? projects() : r === '_ai' ? models() : r === '_cestino' ? trash() : r ? person(r) : home(); }
addEventListener('hashchange', () => { tab = 'lavori'; showDone = false; start(); });
start();
