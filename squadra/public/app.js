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

let timer, seen = '', tab = 'lavori', opened = new Set(), drafts = {}, wheel = 0;
const route = () => decodeURIComponent(location.hash.slice(1));
const loop = fn => { clearTimeout(timer); const me = ++wheel; const go = async () => { if (me !== wheel) return; if (!document.hidden || !seen) try { await fn(); } catch (e) { if (e.message) say(e.message); } if (me === wheel) timer = setTimeout(go, 3000); }; return go(); };

function login() {
  clearTimeout(timer); wheel++; seen = '';
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true, 'aria-label': 'Password', placeholder: 'Password' });
  app.replaceChildren(h('div', { className: 'entra' }, h('img', { src: '/icon.svg', alt: '' }), h('h1', {}, 'Squadra'),
    h('p', { className: 'soft' }, 'La password è su Umbrel: apri l\'app Squadra e guarda le credenziali.'),
    h('form', { onsubmit: act(async () => { await api('/api/entra', 'POST', { password: pw.value }); start(); }) }, pw, h('button', { className: 'pieno' }, 'Entra'))));
  pw.focus();
}

function home() {
  return loop(async () => {
    const d = await api('/api/squadra'), s = JSON.stringify(d);
    if (s === seen) return; seen = s;
    const n = d.assistenti.reduce((a, x) => a + x.daApprovare, 0), focus = document.activeElement?.dataset?.id;
    app.replaceChildren(...[
      h('div', { className: 'testata' }, h('h1', {}, 'Squadra'), h('span', { className: 'spazio' }), n ? tag('da approvare', n === 1 ? '1 proposta da approvare' : n + ' proposte da approvare') : null, h('button', { onclick: () => { location.hash = '_inbox'; } }, d.inbox.tutti ? `Inbox (${d.inbox.tutti})` : 'Inbox'), d.inbox.scegli > 0 && tag('da scegliere', d.inbox.scegli + ' da scegliere'), window !== top && h('button', { onclick: () => open(location.href, '_blank', 'noopener') }, 'Apri a tutto schermo')),
      !d.claude && h('div', { className: 'allerta' }, 'Claude non è ancora collegato. Aggiungi CLAUDE_CODE_OAUTH_TOKEN nelle impostazioni dell\'app su Umbrel.'),
      d.assistenti.length ? h('div', { className: 'griglia' }, d.assistenti.map(a => h('button', { className: 'ass', 'data-id': a.id, onclick: () => { location.hash = a.id; } },
        h('strong', {}, a.nome), h('span', { className: 'ruolo' }, a.ruolo),
        h('span', { className: 'segni' }, a.alLavoro && tag('in corso', a.attivita || 'Al lavoro'), a.daApprovare > 0 && tag('da approvare', a.daApprovare + ' da approvare'), a.coda > 0 && tag('in coda', a.coda + ' in coda'),
          a.errori > 0 && tag('errore', a.errori === 1 ? '1 errore' : a.errori + ' errori'), a.nuovi > 0 && tag('', a.nuovi === 1 ? '1 materiale nuovo' : a.nuovi + ' materiali nuovi'),
          !(a.alLavoro || a.daApprovare || a.coda || a.errori || a.nuovi) && tag('', 'Libero')))))
        : h('p', {}, 'Nessun assistente trovato nella cartella Squadra.')].filter(Boolean));
    if (focus) app.querySelector(`[data-id="${focus}"]`)?.focus();
  });
}

async function sendFiles(url, files, host) {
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
  box.remove(); if (done) say(done === 1 ? 'File caricato.' : done + ' file caricati.');
}
function dropZone(upload) {
  const pick = h('input', { type: 'file', multiple: true, hidden: true, onchange: e => upload([...e.target.files]) });
  const zone = h('div', { className: 'zona' }, h('p', {}, 'Trascina qui foto, video, audio, PDF, Word o testi'), h('div', { className: 'riga' }, h('button', { onclick: () => pick.click() }, 'Scegli file'), pick));
  for (const [e, on] of [['dragover', 1], ['dragleave', 0], ['drop', 0]]) zone.addEventListener(e, ev => { ev.preventDefault(); zone.classList.toggle('sopra', !!on); if (e === 'drop') upload([...ev.dataTransfer.files]); });
  return zone;
}
const thumb = (m, url) => m.tipo === 'foto' && !/hei[cf]$/i.test(m.nome) && m.peso < 15e6 ? h('img', { className: 'mini', loading: 'lazy', alt: '', src: url }) : h('span', { className: 'mini' }, m.tipo);

// An album is shown as one line, with its files underneath.
const fileName = (m, url) => m.file ? [m.nome.replace(/\.album$/i, ''), h('span', { className: 'soft' }, m.file.length + ' file: ', m.file.map((f, i) => [i ? ' · ' : '', h('a', { href: url('/' + f.nome), target: '_blank', rel: 'noopener' }, f.nome)]))] : h('a', { href: url(''), target: '_blank', rel: 'noopener' }, m.nome);
const cover = (m, url) => { const f = m.file?.find(f => f.tipo === 'foto' && !/hei[cf]$/i.test(f.nome)); return f ? h('img', { className: 'mini', loading: 'lazy', alt: '', src: url('/' + f.nome) }) : thumb(m, url('')); };

function inbox() {
  const U = '/api/inbox', bodyEl = h('div'), list = h('div'), tele = h('div'); let busy = false, d;
  const t = h('textarea', { placeholder: 'Incolla un link o un testo', 'aria-label': 'Link o testo', value: drafts.inbox || '', oninput: e => { drafts.inbox = e.target.value; } });
  const upload = async files => { if (busy || !files.length) return; busy = true; await sendFiles(U, files, bodyEl); busy = false; await refresh(true).catch(() => {}); };
  bodyEl.append(dropZone(upload), h('form', { className: 'foglio', onsubmit: act(async () => { await api(U + '/nota', 'POST', { testo: t.value }); t.value = drafts.inbox = ''; say('Salvato nell\'inbox.'); await refresh(true); }) }, t, h('div', { className: 'riga' }, h('span', { className: 'spazio' }), h('button', {}, 'Salva'))), list, tele);
  app.replaceChildren(h('div', { className: 'testata' }, h('button', { onclick: () => { location.hash = ''; } }, '‹ Squadra'), h('h1', {}, 'Inbox')), bodyEl);
  const name = id => d.assistenti.find(a => a.id === id)?.nome || id;
  const move = (f, assistente, progetto) => act(async () => { await api(U + '/sposta', 'POST', { nome: f.nome, assistente, progetto }); say('Spostato: ' + name(assistente) + '.'); await refresh(true); });
  const url = f => x => U + '/file?p=' + encodeURIComponent(f.nome + x);
  const row = f => h('li', {}, cover(f, url(f)),
    h('span', { className: 'nome' }, fileName(f, url(f)), h('span', { className: 'soft' }, size(f.peso) + ' · ' + when(f.data))), tag(f.stato),
    f.stato !== 'in corso' && f.proposta && h('button', { className: 'pieno', onclick: move(f, f.proposta.assistente, f.proposta.progetto) }, name(f.proposta.assistente) + (f.proposta.progetto ? ' · ' + f.proposta.progetto : '')),
    f.stato !== 'in corso' && h('select', { 'aria-label': 'Manda a', onchange: e => e.target.value && move(f, e.target.value)() }, h('option', { value: '' }, 'Manda a…'), d.assistenti.map(a => h('option', { value: a.id }, a.nome))));
  const refresh = async force => {
    const x = await api(U), s = JSON.stringify(x);
    if ((s === seen && !force) || (!force && document.activeElement?.tagName === 'SELECT')) return; seen = s; d = x;
    const b = d.telegram, can = d.file.some(f => f.pronto && f.stato !== 'in corso');
    list.replaceChildren(h('div', { className: 'foglio' }, h('div', { className: 'riga', style: 'margin:0 0 8px' }, h('span', { className: 'soft' }, `Il Coordinatore smista ogni ${d.ogni} minuti.`), h('span', { className: 'spazio' }),
      can && h('button', { className: 'pieno', onclick: act(async () => { const r = await api(U + '/smista', 'POST', {}); say(r.avviati ? 'Smistamento avviato.' : 'Niente da smistare ora.'); await refresh(true); }) }, 'Smista ora')),
      d.file.length ? h('ul', { className: 'file' }, d.file.map(row)) : h('p', { className: 'soft' }, 'Inbox vuota. Puoi copiare i file anche in Z:\\Squadra\\_inbox.')));
    tele.replaceChildren(h('div', { className: 'foglio' }, h('h2', {}, 'Telegram'), !b ? h('p', { className: 'soft' }, 'Non collegato. Crea un bot con @BotFather e aggiungi SQUADRA_TELEGRAM_TOKEN nelle impostazioni dell\'app su Umbrel.')
      : b.errore ? h('p', { className: 'segno male', style: 'white-space:normal;border-radius:8px;padding:8px 12px' }, b.errore)
      : b.collegato ? h('p', { className: 'soft' }, `Collegato: inoltra quello che vuoi a @${b.bot}. File fino a 20 MB.`)
      : b.link ? [h('p', {}, 'Apri il bot dal tuo telefono e premi Avvia. Da quel momento ascolta solo te.'), h('button', { className: 'pieno', onclick: () => open(b.link, '_blank', 'noopener') }, 'Collega Telegram')] : h('p', { className: 'soft' }, 'Mi collego a Telegram…')));
  };
  return loop(() => refresh(false));
}

function person(id) {
  const U = '/api/a/' + encodeURIComponent(id); let d, busy = false, note;
  const nome = id[0].toUpperCase() + id.slice(1).replace(/-/g, ' ');
  const bodyEl = h('div'), bar = h('div', { className: 'schede', role: 'tablist' });
  app.replaceChildren(h('div', { className: 'testata' }, h('button', { onclick: () => { location.hash = ''; } }, '‹ Squadra'), h('h1', {}, nome)), bar, bodyEl);
  const tabs = () => bar.replaceChildren(...[['lavori', 'Lavori'], ['materiali', 'Materiali'], ['risultati', 'Risultati'], ['quaderno', 'Quaderno']].map(([k, t]) => {
    const n = k === 'lavori' ? d.lavori.filter(j => j.stato === 'da approvare').length : k === 'materiali' ? d.materiali.filter(m => m.stato === 'nuovo').length : 0;
    return h('button', { role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; note = null; tabs(); draw(); } }, n ? `${t} (${n})` : t);
  }));
  const refresh = async force => {
    const x = await api(U), s = JSON.stringify(x);
    if (s === seen && !force) return; seen = s; d = x; tabs();
    if (tab !== 'quaderno' || !note) draw();
  };
  const fileUrl = p => U + '/file?p=' + encodeURIComponent(p);
  const draft = (k, at) => h('textarea', { ...at, value: drafts[k] || '', 'data-k': k, oninput: e => { drafts[k] = e.target.value; } });
  const radio = (name, opts) => h('span', { className: 'scelta', role: 'radiogroup' }, opts.map(([v, t], i) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: (drafts[name] || opts[0][0]) === v, onchange: () => { drafts[name] = v; } }), t)));

  function jobs() {
    const t = draft(id + ':nuovo', { placeholder: 'Scrivi un lavoro da fare. Di\' anche quando è finito: "fatto quando…"', 'aria-label': 'Nuovo lavoro' });
    return [h('form', { className: 'foglio', onsubmit: act(async () => {
      const j = await api(U + '/lavori', 'POST', { testo: t.value, modo: drafts.modo || 'web', modello: drafts.modello || 'veloce' }); drafts[id + ':nuovo'] = ''; opened.add(j.id); await refresh(true);
    }) }, t, h('div', { className: 'riga' }, radio('modo', [['web', 'Cerca sul web'], ['materiali', 'Usa i materiali']]), radio('modello', [['veloce', 'Veloce'], ['approfondito', 'Approfondito']]), h('span', { className: 'spazio' }), h('button', { className: 'pieno' }, 'Affida il lavoro'))),
      d.lavori.length ? d.lavori.map(job) : h('p', { className: 'soft' }, 'Nessun lavoro per ora.')];
  }
  function job(j) {
    const act1 = a => act(async () => { await api(`/api/lavori/${j.id}/${a}`, 'POST', {}); await refresh(true); });
    const live = j.stato === 'in corso' || j.stato === 'in coda', k = 'r:' + j.id, box = !live && draft(k, { placeholder: j.stato === 'da approvare' ? 'Oppure chiedi una modifica' : 'Rispondi o chiedi altro', 'aria-label': 'Risposta' });
    return h('details', { className: 'lavoro', open: opened.has(j.id), ontoggle: e => { e.target.open ? opened.add(j.id) : opened.delete(j.id); } },
      h('summary', {}, h('span', { className: 'titolo' }, j.messaggi[0].testo), tag(j.stato, j.stato === 'in corso' ? j.attivita || 'Al lavoro' : j.stato)),
      h('div', { className: 'dentro' }, j.messaggi.slice(0).map((m, i) => m.da === 'tu' ? (i || m.testo.length > 70) && h('div', { className: 'msg tu' }, m.testo) : h('div', { className: 'msg', html: md(m.testo) })),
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
    const fresh = d.materiali.filter(m => m.stato === 'nuovo' && m.tipo !== 'altro').length;
    return [dropZone(upload), h('form', { className: 'foglio', onsubmit: act(async () => { await api(U + '/nota', 'POST', { testo: t.value }); drafts[id + ':nota'] = ''; say('Salvato nei materiali.'); await refresh(true); }) }, t, h('div', { className: 'riga' }, h('span', { className: 'soft' }, 'Dei link salvo il testo della pagina.'), h('span', { className: 'spazio' }), h('button', {}, 'Salva'))),
      h('div', { className: 'foglio' }, h('div', { className: 'riga', style: 'margin:0 0 8px' }, h('span', { className: 'soft' }, 'I nuovi vengono studiati ogni notte.'), h('span', { className: 'spazio' }), fresh > 0 && h('button', { className: 'pieno', onclick: act(async () => { const r = await api(U + '/studia', 'POST', {}); say(r.avviati === 1 ? '1 materiale in coda.' : r.avviati + ' materiali in coda.'); await refresh(true); }) }, `Studia ora (${fresh})`)),
        d.materiali.length ? h('ul', { className: 'file' }, d.materiali.map(m => h('li', {},
          cover(m, x => fileUrl('materiali/' + m.nome + x)),
          h('span', { className: 'nome' }, fileName(m, x => fileUrl('materiali/' + m.nome + x)), h('span', { className: 'soft' }, size(m.peso) + ' · ' + when(m.data))), tag(m.stato),
          m.lavoro && h('button', { onclick: () => { opened.add(m.lavoro); tab = 'lavori'; tabs(); draw(); [...bodyEl.querySelectorAll('details.lavoro')][d.lavori.findIndex(j => j.id === m.lavoro)]?.scrollIntoView({ block: 'center' }); } }, 'Vedi'),
          ['nuovo', 'errore', 'fermato'].includes(m.stato) && m.tipo !== 'altro' && h('button', { onclick: act(async () => { await api(U + '/studia', 'POST', { nome: m.nome }); await refresh(true); }) }, 'Studia')))) : h('p', { className: 'soft' }, 'Ancora nessun materiale. Puoi metterli anche in Z:\\Squadra\\' + id + '\\materiali.'))];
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
function start() { seen = ''; const r = route(); scrollTo(0, 0); return r === '_inbox' ? inbox() : r ? person(r) : home(); }
addEventListener('hashchange', () => { tab = 'lavori'; start(); });
start();
