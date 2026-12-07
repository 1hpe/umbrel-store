'use strict';
const app = document.getElementById('app'), avviso = document.getElementById('avviso');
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
  try { await fn(ev); } catch (e) { if (e.message) say(e.message); } finally { if (b) b.disabled = false; }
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

// Each assistant has an icon and a colour. The colours stay between teal and pink, so they look like one family.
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
  _inbox: '<path d="M3 13 6 5h12l3 8v6H3zM3 13h5.500a3.500 3.500 0 0 0 7 0H21"/>',
};
const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
const icon = id => Object.hasOwn(ICONS, id) ? h('span', { className: 'ico', html: svg(ICONS[id]) }) : h('span', { className: 'ico' }, id[0].toUpperCase());
// Known assistants have a fixed place, so a new one does not change the colour of the others.
const hue = id => { const k = Object.keys(ICONS).indexOf(id), n = k < 0 ? [...id].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7) % 97 : k; return '--c:hsl(' + Math.round(172 + (n * .618034 % 1) * 156) + ' 82% 74%)'; };

let showDone = false, timer, goal = '', allLog = false, seen = '', tab = 'lavori', opened = new Set(), drafts = {}, wheel = 0;
const route = () => decodeURIComponent(location.hash.slice(1));
const loop = fn => { clearTimeout(timer); const me = ++wheel; const go = async () => { if (me !== wheel) return; if (!document.hidden || !seen) try { await fn(); } catch (e) { if (e.message) say(e.message); } if (me === wheel) timer = setTimeout(go, 3000); }; return go(); };

const AI = { claude: 'Claude', gemini: 'Gemini', locale: 'AI locale' };
function login() {
  clearTimeout(timer); wheel++; seen = '';
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true, 'aria-label': 'Password', placeholder: 'Password' });
  app.replaceChildren(h('div', { className: 'entra' }, h('img', { src: '/icon.svg', alt: '' }), h('h1', {}, 'Squadra'),
    h('p', { className: 'soft' }, 'La password è su Umbrel: apri l\'app Squadra e guarda le credenziali.'),
    h('form', { onsubmit: act(async () => { await api('/api/entra', 'POST', { password: pw.value }); start(); }) }, pw, h('button', { className: 'pieno' }, 'Entra'))));
  pw.focus();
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
  return loop(async () => {
    const d = await api('/api/squadra'), s = JSON.stringify(d);
    if (s === seen || over) return; seen = s;
    const n = d.assistenti.reduce((a, x) => a + x.daApprovare, 0), focus = document.activeElement?.dataset?.id, top0 = box.querySelector('.log ul')?.scrollTop || 0;
    const name = id => d.assistenti.find(a => a.id === id)?.nome || id;
    const log = h('section', { className: 'foglio log' + (allLog ? ' tutto' : ''), 'aria-label': 'Attività' }, h('h2', {}, 'Attività'),
      d.log.length ? h('ul', {}, d.log.map(j => h('li', {}, h('button', { className: j.stato === 'in corso' ? 'ora' : '', style: hue(j.agente), 'data-id': j.id, onclick: () => open1(j.agente, j.id) }, icon(j.agente),
        h('span', { className: 'cosa' }, h('span', { className: 'chi' }, h('strong', {}, name(j.agente)), h('time', {}, when(j.ora))), h('span', { className: 'titolo' }, j.titolo), tag(j.stato, j.stato === 'in corso' ? j.attivita || 'Al lavoro' : j.stato), j.ia && h('span', { className: 'ia' }, j.ia))))))
        : h('p', { className: 'soft' }, 'Ancora nessuna attività.'),
      d.log.length > 3 && h('button', { className: 'altro', 'data-id': 'altro', onclick: e => { allLog = !allLog; e.target.closest('.log').classList.toggle('tutto', allLog); e.target.textContent = allLog ? 'Mostra meno' : 'Mostra tutte'; } }, allLog ? 'Mostra meno' : 'Mostra tutte'));
    box.replaceChildren(...[
      h('div', { className: 'testata' }, h('img', { className: 'logo', src: '/icon.svg', alt: '' }), h('h1', {}, 'Squadra'), h('span', { className: 'spazio' }), n ? tag('da approvare', n === 1 ? '1 proposta da approvare' : n + ' proposte da approvare') : null, d.inbox.scegli > 0 && tag('da scegliere', d.inbox.scegli + ' da scegliere'),
        target(h('button', { className: 'pieno', 'data-id': '_inbox', onclick: () => open1('_inbox') }, d.inbox.tutti ? `Inbox (${d.inbox.tutti})` : 'Inbox'), '/api/inbox', 'Inbox'), h('button', { 'data-id': '_ai', onclick: () => open1('_ai') }, 'AI'), h('button', { 'data-id': '_cestino', onclick: () => open1('_cestino') }, 'Cestino'), window !== top && h('button', { onclick: () => open(location.href, '_blank', 'noopener') }, 'Apri a tutto schermo')),
      d.pausa && h('div', { className: 'allerta' }, 'Claude ha finito i token. Lavorano le AI di riserva, dove ci sono. Riprovo con Claude dopo le ' + when(d.pausa) + '.'),
      !d.claude && h('div', { className: 'allerta' }, 'Claude non è ancora collegato. Aggiungi CLAUDE_CODE_OAUTH_TOKEN nelle impostazioni dell\'app su Umbrel.'),
      h('div', { className: 'piano' }, h('div', {}, d.assistenti.length ? [h('p', { className: 'soft solo-mouse' }, 'Trascina i file su un assistente: finiscono nei suoi materiali.'), h('div', { className: 'griglia' }, d.assistenti.map(card))] : h('p', {}, 'Nessun assistente trovato nella cartella Squadra.')), log)].filter(Boolean));
    const ul = box.querySelector('.log ul'); if (ul) ul.scrollTop = top0;
    if (focus) box.querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true });
  });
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
    box.replaceChildren(h('div', { className: 'foglio' }, h('div', { className: 'riga', style: 'margin:0 0 8px' }, h('span', { className: 'soft' }, 'Ogni riga si cancella per sempre 30 giorni dopo l\'eliminazione.'), h('span', { className: 'spazio' }), p.open(all)),
      all.length ? h('ul', { className: 'file' }, d.righe.map(x => h('li', {}, p.box(x.id, x.nome), h('span', { className: 'nome' }, x.nome.replace(/\.album$/i, ''), h('span', { className: 'soft' }, where(x) + ' · fino al ' + new Date(x.scade).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }))),
        !p.on && h('button', { onclick: back(() => [x.id]) }, 'Ripristina')))) : h('p', { className: 'soft' }, 'Cestino vuoto.')), p.bar(all, h('button', { className: 'pieno', onclick: back(() => [...p.set]) }, 'Ripristina')) || '');
  };
  const refresh = async force => { const x = await api('/api/cestino'), s = JSON.stringify(x); if (s === seen && !force) return; seen = s; d = x; draw(); };
  app.replaceChildren(h('div', { className: 'testata' }, h('button', { onclick: () => { location.hash = ''; } }, '‹ Squadra'), h('h1', {}, 'Cestino')), box);
  return loop(() => refresh(false));
}

function inbox() {
  const U = '/api/inbox', bodyEl = h('div'), list = h('div'), tele = h('div'); let busy = false, d; const p = picker(() => draw());
  const t = h('textarea', { placeholder: 'Incolla un link o un testo', 'aria-label': 'Link o testo', value: drafts.inbox || '', oninput: e => { drafts.inbox = e.target.value; } });
  const upload = async files => { if (busy || !files.length) return; busy = true; await sendFiles(U, files, bodyEl); busy = false; await refresh(true).catch(() => {}); };
  bodyEl.append(dropZone(upload), h('form', { className: 'foglio', onsubmit: act(async () => { await api(U + '/nota', 'POST', { testo: t.value }); t.value = drafts.inbox = ''; say('Salvato nell\'inbox.'); await refresh(true); }) }, t, h('div', { className: 'riga' }, h('span', { className: 'spazio' }), h('button', {}, 'Salva'))), list, tele);
  app.replaceChildren(h('div', { className: 'testata' }, h('button', { onclick: () => { location.hash = ''; } }, '‹ Squadra'), icon('_inbox'), h('h1', {}, 'Inbox')), bodyEl);
  const name = id => d.assistenti.find(a => a.id === id)?.nome || id;
  const move = (f, assistente, progetto) => act(async () => { await api(U + '/sposta', 'POST', { nome: f.nome, assistente, progetto }); say('Spostato: ' + name(assistente) + '.'); await refresh(true); });
  const url = f => x => U + '/file?p=' + encodeURIComponent(f.nome + x);
  const row = f => h('li', {}, p.box(f.nome, f.nome, f.stato === 'in corso'), cover(f, url(f)),
    h('span', { className: 'nome' }, fileName(f, url(f)), h('span', { className: 'soft' }, size(f.peso) + ' · ' + when(f.data))), tag(f.stato),
    !p.on && f.stato !== 'in corso' && f.proposta && h('button', { className: 'pieno', onclick: move(f, f.proposta.assistente, f.proposta.progetto) }, name(f.proposta.assistente) + (f.proposta.progetto ? ' · ' + f.proposta.progetto : '')),
    !p.on && f.stato !== 'in corso' && h('select', { 'aria-label': 'Manda a', onchange: e => e.target.value && move(f, e.target.value)() }, h('option', { value: '' }, 'Manda a…'), d.assistenti.map(a => h('option', { value: a.id }, a.nome))));
  const refresh = async force => {
    const x = await api(U), s = JSON.stringify(x);
    if ((s === seen && !force) || (!force && document.activeElement?.tagName === 'SELECT')) return; seen = s; d = x; draw();
  };
  const draw = () => {
    const b = d.telegram, all = d.file.filter(f => f.stato !== 'in corso').map(f => f.nome), can = d.file.some(f => f.pronto && f.stato !== 'in corso');
    list.replaceChildren(h('div', { className: 'foglio' }, h('div', { className: 'riga', style: 'margin:0 0 8px' }, h('span', { className: 'soft' }, `Il Coordinatore smista ogni ${d.ogni} minuti.`), h('span', { className: 'spazio' }), p.open(all),
      !p.on && can && h('button', { className: 'pieno', onclick: act(async () => { const r = await api(U + '/smista', 'POST', {}); say(r.avviati ? 'Smistamento avviato.' : 'Niente da smistare ora.'); await refresh(true); }) }, 'Smista ora')),
      d.file.length ? h('ul', { className: 'file' }, d.file.map(row)) : h('p', { className: 'soft' }, 'Inbox vuota. Puoi copiare i file anche in Z:\\Squadra\\_inbox.')), p.bar(all, trashButton(p, { cosa: 'inbox' }, () => refresh(true))) || '');
    tele.replaceChildren(h('div', { className: 'foglio' }, h('h2', {}, 'Telegram'), !b ? h('p', { className: 'soft' }, 'Non collegato. Crea un bot con @BotFather e aggiungi SQUADRA_TELEGRAM_TOKEN nelle impostazioni dell\'app su Umbrel.')
      : b.errore ? h('p', { className: 'segno male', style: 'white-space:normal;border-radius:8px;padding:8px 12px' }, b.errore)
      : b.collegato ? h('p', { className: 'soft' }, `Collegato: inoltra quello che vuoi a @${b.bot}. File fino a 20 MB.`)
      : b.link ? [h('p', {}, 'Apri il bot dal tuo telefono e premi Avvia. Da quel momento ascolta solo te.'), h('button', { className: 'pieno', onclick: () => open(b.link, '_blank', 'noopener') }, 'Collega Telegram')] : h('p', { className: 'soft' }, 'Mi collego a Telegram…')));
  };
  return loop(() => refresh(false));
}

function models() {
  const U = '/api/ai', box = h('div'); let busy = false;
  app.replaceChildren(h('div', { className: 'testata' }, h('button', { onclick: () => { location.hash = ''; } }, '‹ Squadra'), h('h1', {}, 'AI')), box);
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
      h('div', { className: 'foglio' }, h('h2', {}, 'Chi usa cosa'), h('p', { className: 'soft' }, 'La riserva lavora quando la prima AI ha finito i token o non risponde. Non applica mai le proposte approvate.'),
        h('div', { className: 'riga', style: 'margin:0 0 10px' }, h('span', {}, 'Riserva per tutti:'), ['nessuna', 'gemini', 'locale'].filter(v => v === 'nessuna' || d[v].pronto).map(v => h('button', { onclick: put('/assistente', { id: '*', riserva: v }) }, v === 'nessuna' ? 'Nessuna' : AI[v]))),
        h('ul', { className: 'file scelte' }, d.assistenti.map(a => h('li', { style: hue(a.id) }, icon(a.id), h('strong', { className: 'nome' }, a.nome), h('label', {}, h('span', { className: 'soft' }, 'AI'), pick(a, 'ai', Object.keys(AI))), h('label', {}, h('span', { className: 'soft' }, 'Riserva'), pick(a, 'riserva', ['nessuna', ...Object.keys(AI)])))))));
  };
  return loop(() => refresh(false));
}

function person(id) {
  const U = '/api/a/' + encodeURIComponent(id); let d, busy = false, note; const p = picker(() => draw());
  const nome = id[0].toUpperCase() + id.slice(1).replace(/-/g, ' ');
  const bodyEl = h('div'), bar = h('div', { className: 'schede', role: 'tablist' });
  app.replaceChildren(h('div', { className: 'testata', style: hue(id) }, h('button', { onclick: () => { location.hash = ''; } }, '‹ Squadra'), icon(id), h('h1', {}, nome)), bar, bodyEl);
  const tabs = () => bar.replaceChildren(...[['lavori', 'Lavori'], ['materiali', 'Materiali'], ['risultati', 'Risultati'], ['quaderno', 'Quaderno']].map(([k, t]) => {
    const n = k === 'lavori' ? d.lavori.filter(j => j.stato === 'da approvare').length : k === 'materiali' ? d.materiali.filter(m => m.stato === 'nuovo').length : 0;
    return h('button', { role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; note = null; p.stop(); tabs(); draw(); } }, n ? `${t} (${n})` : t);
  }));
  const refresh = async force => {
    const x = await api(U), s = JSON.stringify(x);
    if (s === seen && !force) return; seen = s; d = x; tabs();
    if (tab !== 'quaderno' || !note) draw();
    if (goal) { bodyEl.querySelectorAll('details.lavoro')[d.lavori.findIndex(j => j.id === goal)]?.scrollIntoView({ block: 'start' }); goal = ''; }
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
      free.length > 0 && !p.on && h('div', { className: 'riga', style: 'margin:0 0 10px' }, h('span', { className: 'spazio' }), p.open(free)),
      d.lavori.length ? d.lavori.map(p.on ? j => h('label', { className: 'lavoro scegli' }, p.box(j.id, j.messaggi[0].testo.slice(0, 80), busyJob(j)), h('span', { className: 'titolo' }, j.messaggi[0].testo), tag(j.stato)) : job) : h('p', { className: 'soft' }, 'Nessun lavoro per ora.'),
      p.bar(free, trashButton(p, { cosa: 'lavori', agente: id }, () => refresh(true)))];
  }
  function job(j) {
    const act1 = a => act(async () => { await api(`/api/lavori/${j.id}/${a}`, 'POST', {}); await refresh(true); });
    const live = j.stato === 'in corso' || j.stato === 'in coda', k = 'r:' + j.id, box = !live && draft(k, { placeholder: j.stato === 'da approvare' ? 'Oppure chiedi una modifica' : 'Rispondi o chiedi altro', 'aria-label': 'Risposta' });
    return h('details', { className: 'lavoro', open: opened.has(j.id), ontoggle: e => { e.target.open ? opened.add(j.id) : opened.delete(j.id); } },
      h('summary', {}, h('span', { className: 'titolo' }, j.messaggi[0].testo), tag(j.stato, j.stato === 'in corso' ? j.attivita || 'Al lavoro' : j.stato)),
      h('div', { className: 'dentro' }, j.messaggi.slice(0).map((m, i) => m.da === 'tu' ? (i || m.testo.length > 70) && h('div', { className: 'msg tu' }, m.testo) : [m.ia && h('p', { className: 'soft', style: 'margin:0 0 2px' }, 'Risposta di ' + m.ia + ': controllala con più attenzione.'), h('div', { className: 'msg', html: md(m.testo) })]),
        j.errore && h('p', { className: 'segno male', style: 'white-space:normal;border-radius:8px;padding:8px 12px' }, j.errore),
        j.stato === 'da approvare' && h('div', { className: 'approva' }, h('p', {}, 'Vuoi che applichi questa proposta?'), h('div', { className: 'riga' }, h('button', { className: 'pieno', onclick: act1('approva') }, 'Approva'), h('button', { onclick: act1('scarta') }, 'Scarta'))),
        live ? h('button', { onclick: act1('ferma') }, 'Ferma') : h('form', { onsubmit: act(async () => { await api(`/api/lavori/${j.id}/rispondi`, 'POST', { testo: box.value }); drafts[k] = ''; await refresh(true); }) }, box, h('div', { className: 'riga' }, h('span', { className: 'soft' }, 'Aggiornato ' + when(j.aggiornato)), h('span', { className: 'spazio' }), h('button', {}, 'Invia')))));
  }
  const upload = async files => {
    if (busy || !files.length) return; busy = true;
    await sendFiles(U + '/materiali', files, bodyEl); busy = false; await refresh(true).catch(() => {});
  };
  function mats() {
    const t = draft(id + ':nota', { placeholder: 'Incolla un link o un testo', 'aria-label': 'Link o testo' });
    const fresh = d.materiali.filter(m => m.stato === 'nuovo' && m.tipo !== 'altro').length, busyMat = m => busyJob(m);
    // Three groups, by whose turn it is. They follow the state, nobody has to move anything.
    const yours = d.materiali.filter(m => ['da approvare', 'errore', 'fermato'].includes(m.stato)), todo = d.materiali.filter(m => m.stato === 'nuovo' || busyMat(m)), done = d.materiali.filter(m => !yours.includes(m) && !todo.includes(m));
    const all = [...yours, ...todo, ...(showDone ? done : [])].filter(m => !busyMat(m)).map(m => m.nome);
    const study = (nomi, label) => h('button', { onclick: act(async () => { const l = nomi(), r = await api(U + '/studia', 'POST', { nomi: l }); p.stop(); say(r.avviati === 1 ? '1 materiale in coda.' : r.avviati + ' materiali in coda.'); await refresh(true); }) }, label);
    const markAs = (nomi, stato, label) => h('button', { onclick: act(async () => { const r = await api(U + '/segna', 'POST', { nomi: nomi(), stato }); p.stop(); say((r.fatti === 1 ? '1 materiale spostato' : r.fatti + ' materiali spostati') + (stato === 'nuovo' ? ' in Da studiare.' : ' nei Fatti.')); await refresh(true); }) }, label);
    const see = m => m.lavoro && d.lavori.some(j => j.id === m.lavoro) && h('button', { className: m.stato === 'da approvare' ? 'pieno' : '', onclick: () => { opened.add(m.lavoro); tab = 'lavori'; tabs(); draw(); [...bodyEl.querySelectorAll('details.lavoro')][d.lavori.findIndex(j => j.id === m.lavoro)]?.scrollIntoView({ block: 'center' }); } }, 'Vedi');
    const row = m => h('li', {}, p.box(m.nome, m.nome, busyMat(m)), cover(m, x => fileUrl('materiali/' + m.nome + x)),
      h('span', { className: 'nome' }, fileName(m, x => fileUrl('materiali/' + m.nome + x)), h('span', { className: 'soft' }, size(m.peso) + ' · ' + when(m.data))), m.stato === 'nuovo' ? m.tipo === 'altro' && tag('', 'non leggibile') : tag(m.stato),
      !p.on && [see(m), !busyMat(m) && m.stato !== 'da approvare' && m.tipo !== 'altro' && study(() => [m.nome], done.includes(m) ? 'Studia di nuovo' : 'Studia'), ['nuovo', 'errore', 'fermato'].includes(m.stato) && markAs(() => [m.nome], 'non serve', 'Non serve')]);
    const chosen = l => [...p.set].filter(n => l.some(m => m.nome === n)), open = l => l.filter(m => m.stato !== 'da approvare');
    const buttons = () => [chosen(open([...yours, ...todo])).length > 0 && [study(() => chosen(open([...yours, ...todo])), 'Studia'), markAs(() => chosen(open([...yours, ...todo])), 'non serve', 'Non serve')],
      chosen(done).length > 0 && markAs(() => chosen(done), 'nuovo', 'Da studiare'), trashButton(p, { cosa: 'materiali', agente: id }, () => refresh(true))];
    const bar = p.bar(all); // drops what is no longer there before the buttons are made
    return [dropZone(upload), h('form', { className: 'foglio', onsubmit: act(async () => { await api(U + '/nota', 'POST', { testo: t.value }); drafts[id + ':nota'] = ''; say('Salvato nei materiali.'); await refresh(true); }) }, t, h('div', { className: 'riga' }, h('span', { className: 'soft' }, 'Dei link salvo il testo della pagina.'), h('span', { className: 'spazio' }), h('button', {}, 'Salva'))),
      all.length > 0 && !p.on && h('div', { className: 'riga', style: 'margin:0 0 10px' }, h('span', { className: 'spazio' }), p.open(all)),
      yours.length > 0 && h('section', { className: 'foglio' }, h('h2', {}, 'Tocca a te (' + yours.length + ')'), h('ul', { className: 'file' }, yours.map(row))),
      h('section', { className: 'foglio' }, h('div', { className: 'riga', style: 'margin:0 0 8px' }, h('h2', { style: 'margin:0' }, 'Da studiare (' + todo.length + ')'), h('span', { className: 'spazio' }), fresh > 0 && !p.on && h('button', { className: 'pieno', onclick: act(async () => { const r = await api(U + '/studia', 'POST', {}); say(r.avviati === 1 ? '1 materiale in coda.' : r.avviati + ' materiali in coda.'); await refresh(true); }) }, 'Studia tutti ora')),
        todo.length ? [h('p', { className: 'soft' }, 'Altrimenti li studia di notte, un po\' alla volta.'), h('ul', { className: 'file' }, todo.map(row))] : h('p', { className: 'soft' }, 'Niente da studiare. Puoi mettere i file anche in Z:\\Squadra\\' + id + '\\materiali.')),
      done.length > 0 && h('section', { className: 'foglio' }, h('button', { className: 'apri', 'aria-expanded': String(showDone), onclick: () => { showDone = !showDone; draw(); } }, 'Fatti (' + done.length + ')', h('span', { 'aria-hidden': 'true' }, showDone ? '▾' : '▸')), showDone && h('ul', { className: 'file' }, done.map(row))),
      bar && p.bar(all, buttons())];
  }
  const results = () => h('div', { className: 'foglio' }, d.risultati.length ? h('ul', { className: 'file' }, d.risultati.map(r => h('li', {}, h('span', { className: 'nome' }, h('a', { href: fileUrl('risultati/' + r.nome), target: '_blank', rel: 'noopener' }, r.nome), h('span', { className: 'soft' }, when(r.data)))))) : h('p', { className: 'soft' }, 'Qui trovi i file preparati da ' + nome + '.'));
  function notebook() {
    if (note) { const t = h('textarea', { className: 'quaderno', value: note.testo, 'aria-label': 'Quaderno', oninput: e => { note.testo = e.target.value; } });
      return [t, h('div', { className: 'riga' }, h('button', { className: 'pieno', onclick: act(async () => { await api(U + '/stato', 'PUT', note); note = null; say('Quaderno salvato.'); await refresh(true); }) }, 'Salva'), h('button', { onclick: () => { note = null; draw(); } }, 'Annulla'))]; }
    return h('div', { className: 'foglio' }, h('button', { onclick: () => { note = { testo: d.stato, versione: d.versione }; draw(); } }, 'Modifica'), h('div', { className: 'msg', style: 'margin-top:12px', html: md(d.stato || 'Quaderno vuoto.') }));
  }
  function draw() {
    if (busy) return;
    const a = document.activeElement, k = a?.dataset?.k, pos = k && [a.selectionStart, a.selectionEnd];
    bodyEl.replaceChildren(...[{ lavori: jobs, materiali: mats, risultati: results, quaderno: notebook }[tab]()].flat(9).filter(Boolean));
    if (k) { const n = bodyEl.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); n.setSelectionRange(...pos); } }
  }
  return loop(() => refresh(false));
}
function start() { seen = ''; const r = route(); scrollTo(0, 0); return r === '_inbox' ? inbox() : r === '_ai' ? models() : r === '_cestino' ? trash() : r ? person(r) : home(); }
addEventListener('hashchange', () => { tab = 'lavori'; showDone = false; start(); });
start();
