// A short title and one or two sentences for every job, so the pages never show file names or long texts.
export const TITLE = '[[TITOLO]]', SHORT = '[[IN BREVE]]';
export const ASK = `Comincia la risposta con queste due righe, sempre:
${TITLE} di cosa si tratta, in italiano semplice, al massimo 8 parole, mai il nome di un file
${SHORT} una o due frasi brevi per chi non ha letto altro: il risultato, oppure la domanda a cui rispondere con sì o no
Poi lascia una riga vuota e scrivi la risposta completa.`;

const plain = s => s.replace(/`{3}[\s\S]*?(`{3}|$)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();
export function cut(s, max) {
  s = plain(s); if (s.length <= max) return s;
  const a = s.slice(0, max), stop = Math.max(a.lastIndexOf('. '), a.lastIndexOf(', '), a.lastIndexOf(': '));
  return (stop > max / 2 ? a.slice(0, stop) : a.slice(0, a.lastIndexOf(' ') > 0 ? a.lastIndexOf(' ') : max)).trim() + '…';
}
// Takes the two lines out of the answer. Without them the answer stays as it is.
export function split(text) {
  const one = (mark, max) => { let v = ''; text = text.replace(new RegExp('^[ \\t*]*' + mark.replace(/[[\]]/g, '\\$&') + '[*:]*[ \\t]*(.*)$', 'gm'), (_, x) => { v ||= cut(x, max); return ''; }); return v; };
  const titolo = one(TITLE, 90), breve = one(SHORT, 320);
  return { titolo, breve, testo: text.replaceAll(TITLE, '').replaceAll(SHORT, '').replace(/^(\s*\n)+/, '').trim() };
}
const sentence = s => /^(.+?[.!?])(\s|$)/.exec(s)?.[1] || s;
// The first line under a bold heading, as in "**Cosa dice**".
const under = (text, name) => { const m = new RegExp('^\\*\\*' + name + '[^\\n]*\\n+([^\\n]+)', 'mi').exec(text); return m ? sentence(plain(m[1].replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))) : ''; };
const up = s => s && s[0].toUpperCase() + s.slice(1);
const words = t => / /.test(t) ? t : t.replace(/-+/g, ' ').trim();
const fileTitle = n => up(words(n.split('/').pop().replace(/\.(album|[a-z0-9]{2,5})$/i, '').replace(/^\d{4}-\d\d-\d\d\s+/, '').replace(/\s+-\s+r_\w+/, '').replace(/\s*\(\d{4}-\d\d-\d\d\)$/, '').replace(/_/g, ' ').trim()));
const readable = n => / /.test(n) && !/^(new text document|img|vid|screenshot)/i.test(n);
// "Il video mostra un portaoggetti a soffitto." becomes "Portaoggetti a soffitto".
const subject = s => up(s.replace(/[.]$/, '').replace(/^(?:(?:il|questo) video (?:mostra|è)|è)\s+(?:(?:un|una|il|lo|la|i|gli|le)\s+|(?:un|l)['’])/i, ''));
const vague = s => s.length < 22 || /^(?:il video è|non |il video non)/i.test(s) || /^(?:video|post|thread|nota|serie)\b.{0,12}(?:in (?:russo|hindi)|reddit)/i.test(s);
// For the jobs written before the two lines existed, or when an answer does not have them.
export function summary(j) {
  const said = j.messaggi.filter(m => m.da !== 'tu').map(m => m.testo), ans = said.at(-1) || '', first = cut(j.messaggi[0].testo.trim().split('\n')[0], 90);
  let titolo = j.titolo || (j.tipo === 'lavoro' && first);
  if (!titolo) {
    const what = subject(said.map(t => under(t, 'Cosa dice')).find(Boolean) || ''), file = j.materiale ? fileTitle(j.materiale) : '';
    titolo = cut(what && !(vague(what) && readable(file)) ? what : file || first, 90);
  }
  const result = /^\*\*(?:Risultato|Conclusione)[^\n]*/m.exec(ans)?.[0];
  return { titolo: titolo || 'Lavoro', breve: j.breve || up((result ? cut(result.replace(/^\*\*[^:]*:\**\s*(?:[A-D]\.\s*)?/, ''), 320) : '') || (j.tipo === 'lavoro' && ans ? cut(sentence(plain(ans)), 320) : '')) };
}

// Tokens of one run. avvio: what the first message loads (instructions, tools, notes, the request). token: everything after that.
// Rereading text already in the cache is left out. While it runs the output is estimated from the text, because the stream
// only gives a first partial number; the final result has the real one.
export function counter() {
  const seen = {}; let avvio = 0, token = 0;
  const fresh = u => (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  return m => {
    if (m.type === 'result') { if (m.usage) token = Math.max(0, fresh(m.usage) + (m.usage.output_tokens || 0) - avvio) || token; }
    else if (m.message?.id && m.message.usage) {
      const id = m.message.id, first = !Object.keys(seen).length, u = m.message.usage, s = seen[id] ||= { in: first ? 0 : fresh(u), out: 0, chars: 0 };
      if (first) avvio = fresh(u);
      for (const c of m.message.content || []) s.chars += (c.text || c.thinking || (c.input ? JSON.stringify(c.input) : '')).length;
      s.out = Math.max(u.output_tokens || 0, Math.round(s.chars / 3));
      token = Object.values(seen).reduce((a, x) => a + x.in + x.out, 0);
    }
    return { token, avvio };
  };
}
const size = n => n < 1000 ? String(n) : n < 1e6 ? (n < 9950 ? (n / 1000).toFixed(1).replace('.', ',').replace(',0', '') : Math.round(n / 1000)) + ' mila' : (n / 1e6).toFixed(1).replace('.', ',') + ' milioni di';
export const tokens = (token, avvio) => token || avvio ? ` · ${size(token || 0)} token${avvio ? ` (+${size(avvio)} di avvio)` : ''}` : '';
