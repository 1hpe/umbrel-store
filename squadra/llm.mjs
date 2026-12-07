// Lets Claude Code work with other models, so the same permission hook guards every one of them.
// Claude Code talks to this small server on localhost; it translates to Gemini (OpenAI format) or Ollama.
// Whatever credential Claude Code sends stops here: only the key of the chosen service goes out.
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';

const PATIENCE = 20e3;
class Up extends Error { constructor(code, msg, limite = false) { super(msg); this.code = code; this.limite = limite; } }
const arr = c => typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : [];
const uid = p => p + crypto.randomBytes(12).toString('hex');

// Plain request without fetch's five-minute limit: a local model can take longer to answer.
function post(url, data, headers, signal) {
  return new Promise((ok, ko) => {
    const u = new URL(url), b = Buffer.from(JSON.stringify(data));
    const q = (u.protocol === 'https:' ? https : http).request(u, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'Content-Length': b.length, ...headers } }, r => {
      const parts = []; r.on('data', c => parts.push(c)); r.on('error', ko);
      r.on('end', () => { let o; try { o = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { o = null; } ok({ code: r.statusCode, o: Array.isArray(o) ? o[0] : o }); });
    });
    q.on('error', ko); q.end(b);
  });
}

// Only the parts of JSON Schema that every service accepts.
const KEEP = ['type', 'description', 'enum', 'required', 'minimum', 'maximum'];
export function schema(s) {
  if (!s || typeof s !== 'object') return { type: 'string' };
  const o = {};
  for (const k of KEEP) if (s[k] !== undefined) o[k] = s[k];
  if (s.properties) o.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, schema(v)]));
  if (s.items) o.items = schema(s.items);
  if (s.anyOf) o.anyOf = s.anyOf.map(schema);
  return o;
}

// Anthropic messages -> OpenAI messages. `extra` gives back what Gemini attached to its own tool calls.
export function messages(body, extra = () => undefined) {
  const out = [], sys = arr(body.system).map(b => b.text || '').filter(t => !t.startsWith('x-anthropic-billing-header'));
  if (sys.length) out.push({ role: 'system', content: sys.join('\n\n') });
  const image = b => b.source?.type === 'base64' && { type: 'image_url', image_url: { url: 'data:' + b.source.media_type + ';base64,' + b.source.data } };
  const part = b => b.type === 'text' ? { type: 'text', text: b.text } : b.type === 'image' ? image(b) : b.type === 'document' ? { type: 'text', text: '[PDF non leggibile con questa AI: usa il testo estratto, se c\'è.]' } : null;
  for (const m of body.messages || []) {
    const c = arr(m.content);
    if (m.role === 'assistant') {
      const text = c.filter(b => b.type === 'text').map(b => b.text).join('\n'), calls = c.filter(b => b.type === 'tool_use');
      if (text || calls.length) out.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls.map((b, i) => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) }, ...extra(b.id, i) })) } : {}) });
      continue;
    }
    // Results come first: they have to follow the calls they answer. Their pictures go in the next message.
    const rest = [];
    for (const b of c) if (b.type === 'tool_result') {
      const p = arr(b.content).map(part).filter(Boolean), pics = p.filter(x => x.type === 'image_url');
      out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: (b.is_error ? 'Errore: ' : '') + (p.filter(x => x.type === 'text').map(x => x.text).join('\n') || (pics.length ? 'Immagine qui sotto.' : 'Fatto.')) });
      rest.push(...pics);
    }
    for (const b of c) { const p = b.type !== 'tool_result' && part(b); if (p) rest.push(p); }
    if (rest.length) out.push({ role: m.role === 'system' ? 'system' : 'user', content: rest.every(p => p.type === 'text') ? rest.map(p => p.text).join('\n\n') : rest });
  }
  return out;
}
const tools = body => (body.tools || []).filter(t => t.input_schema && t.name !== 'DeferredToolPlaceholder').map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: schema(t.input_schema) } }));

// ---------- services ----------
const seal = new Map(); // tool call id -> signature that Gemini wants back
async function gemini(c, body, deep, signal) {
  const head = { Authorization: 'Bearer ' + c.key };
  const known = (id, i) => seal.has(id) ? { extra_content: seal.get(id) } : i === 0 ? { extra_content: { google: { thought_signature: 'skip_thought_signature_validator' } } } : {};
  const t = tools(body);
  const { code, o } = await post(c.url + '/v1beta/openai/chat/completions', { model: body.model, messages: messages(body, known), ...(t.length ? { tools: t } : {}), max_tokens: body.max_tokens, reasoning_effort: deep ? 'high' : 'low' }, head, signal);
  if (code !== 200) throw geminiError(code, o);
  const m = o?.choices?.[0]?.message; if (!m) throw new Up(502, 'Gemini ha dato una risposta vuota.');
  const calls = (m.tool_calls || []).map(x => {
    const id = uid('toolu_'); if (x.extra_content) { seal.set(id, x.extra_content); if (seal.size > 5000) seal.delete(seal.keys().next().value); }
    let input; try { input = JSON.parse(x.function.arguments || '{}'); } catch { input = {}; }
    return { id, name: x.function.name, input };
  });
  return { text: m.content || '', calls, cut: o.choices[0].finish_reason === 'length', in: o.usage?.prompt_tokens || 0, out: o.usage?.completion_tokens || 0 };
}
function geminiError(code, o) {
  const why = String(o?.error?.message || '').slice(0, 300);
  if (code === 429) return new Up(429, 'Gemini: quota finita o troppe richieste. ' + why, true);
  if (code === 401 || code === 403 || /api key/i.test(why)) return new Up(400, 'Gemini: la chiave non è valida. Controlla SQUADRA_GEMINI_KEY nelle impostazioni dell\'app su Umbrel.', true);
  return new Up(code >= 500 ? 503 : 400, 'Gemini: ' + (why || 'errore ' + code), code >= 500);
}
// Claude Code searches the web by asking its model to do it. Here Google Search answers.
async function googleSearch(c, body, signal) {
  const query = arr(body.messages?.at(-1)?.content).map(b => b.text || '').join(' ').replace(/^Perform a web search for the query:\s*/i, '').trim();
  const { code, o } = await post(c.url + '/v1beta/models/' + encodeURIComponent(body.model) + ':generateContent', { contents: [{ role: 'user', parts: [{ text: 'Cerca sul web e riassumi i risultati, con fatti e date: ' + query }] }], tools: [{ google_search: {} }] }, { 'x-goog-api-key': c.key }, signal);
  if (code !== 200) throw geminiError(code, o);
  const a = o?.candidates?.[0], links = [];
  for (const g of (a?.groundingMetadata?.groundingChunks || []).slice(0, 10)) if (g.web?.uri) {
    let url = g.web.uri;
    // Google gives its own redirect addresses: the real ones are needed to open and cite the page.
    if (/^https:\/\/vertexaisearch\.cloud\.google\.com\//.test(url)) url = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(5000) }).then(r => r.headers.get('location'), () => null) || url;
    links.push({ type: 'web_search_result', title: g.web.title || url, url, encrypted_content: '', page_age: null });
  }
  return { query, links, text: (a?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('') || 'Nessun risultato.', calls: [], in: o.usageMetadata?.promptTokenCount || 0, out: o.usageMetadata?.candidatesTokenCount || 0 };
}
export const CTX = 32768;
async function locale(c, body, deep, signal) {
  const msgs = messages(body).map(m => {
    const p = Array.isArray(m.content) ? m.content : null, o = { role: m.role, content: p ? p.filter(x => x.type === 'text').map(x => x.text).join('\n\n') : m.content || '' };
    const pics = p?.filter(x => x.type === 'image_url').map(x => x.image_url.url.split(',')[1]);
    if (pics?.length) { if (c.vede) o.images = pics; else o.content += '\n[Immagine non leggibile con questo modello: dillo.]'; }
    if (m.tool_calls) o.tool_calls = m.tool_calls.map(x => ({ function: { name: x.function.name, arguments: JSON.parse(x.function.arguments) } }));
    return o;
  });
  const t = tools(body), chars = JSON.stringify(t).length + msgs.reduce((n, m) => n + m.content.length + JSON.stringify(m.tool_calls || '').length, 0);
  // Ollama would silently forget the beginning, instructions included.
  if (chars / 3 > CTX - 3000) throw new Up(400, 'Troppo lungo per l\'AI locale. Usa Claude o Gemini, oppure dividi il lavoro.');
  const { code, o } = await post(c.url + '/api/chat', { model: body.model, messages: msgs, ...(t.length ? { tools: t } : {}), stream: false, keep_alive: '10m', ...(c.pensa ? { think: true } : {}), options: { num_ctx: CTX, num_predict: Math.min(body.max_tokens || 6000, 6000) } }, {}, signal);
  if (code !== 200) throw new Up(code >= 500 ? 503 : 400, 'AI locale: ' + String(o?.error || 'errore ' + code).slice(0, 300), true);
  return { text: o.message?.content || '', calls: (o.message?.tool_calls || []).map(x => ({ id: uid('toolu_'), name: x.function.name, input: x.function.arguments || {} })), cut: o.done_reason === 'length', in: o.prompt_eval_count || 0, out: o.eval_count || 0 };
}
export async function ask(motore, c, body, deep, signal) {
  try {
    if ((body.tools || []).some(t => /^web_search/.test(t.type || ''))) { if (motore !== 'gemini') throw new Up(400, 'La ricerca sul web non è disponibile con l\'AI locale.'); return await googleSearch(c, body, signal); }
    return await (motore === 'gemini' ? gemini : locale)(c, body, deep, signal);
  } catch (e) {
    if (e instanceof Up || signal?.aborted) throw e;
    throw new Up(503, motore === 'gemini' ? 'Gemini non risponde.' : 'L\'AI locale non risponde. Controlla che Ollama sia acceso.', true);
  }
}

// ---------- server for Claude Code ----------
function blocks(r) {
  const b = [];
  if (r.links) { const id = uid('srvtoolu_'); b.push({ type: 'server_tool_use', id, name: 'web_search', input: { query: r.query } }, { type: 'web_search_tool_result', tool_use_id: id, content: r.links }); }
  if (r.text || !r.calls.length) b.push({ type: 'text', text: r.text });
  for (const c of r.calls) b.push({ type: 'tool_use', ...c });
  return b;
}
// conf(motore) gives { url, key, ... } at each request, so a changed setting is used at once.
export function gateway(conf) {
  const secret = crypto.randomBytes(24).toString('hex'), state = { errore: null };
  const server = http.createServer(async (req, res) => {
    const [, s, motore, how, ...rest] = req.url.split('?')[0].split('/');
    const fail = (code, msg) => { if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ type: 'error', error: { type: code === 429 ? 'rate_limit_error' : code >= 500 ? 'api_error' : 'invalid_request_error', message: msg } })); };
    if (s !== secret || !['gemini', 'locale'].includes(motore) || rest.join('/') !== 'v1/messages' || req.method !== 'POST') return fail(404, 'not found');
    const stop = new AbortController(); res.on('close', () => { if (!res.writableEnded) stop.abort(); });
    let beat, wait;
    try {
      const parts = []; for await (const c of req) parts.push(c);
      const body = JSON.parse(Buffer.concat(parts).toString('utf8'));
      const ev = (type, o) => res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...o }) + '\n\n');
      const msg = { id: uid('msg_'), type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } };
      let open = false; const start = () => { if (open) return; open = true; res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); ev('message_start', { message: msg }); };
      // A quick refusal keeps its own status. After a while the stream opens and pings keep it alive.
      if (body.stream) wait = setTimeout(() => { start(); beat = setInterval(() => ev('ping', {}), 10e3); }, PATIENCE);
      let r;
      try { r = await ask(motore, conf(motore), body, how === '1', stop.signal); }
      catch (e) { clearTimeout(wait); clearInterval(beat); if (stop.signal.aborted) return; state.errore = { testo: e.message, limite: !!e.limite }; if (open) { ev('error', { error: { type: 'api_error', message: e.message } }); return res.end(); } return fail(e.code || 500, e.message); }
      clearTimeout(wait); clearInterval(beat); state.errore = null;
      const b = blocks(r), stop_reason = r.calls.length ? 'tool_use' : r.cut ? 'max_tokens' : 'end_turn', usage = { input_tokens: r.in, output_tokens: r.out };
      if (!body.stream) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ...msg, content: b, stop_reason, usage })); }
      start();
      for (const [index, x] of b.entries()) {
        const use = 'input' in x;
        ev('content_block_start', { index, content_block: x.type === 'text' ? { type: 'text', text: '' } : use ? { ...x, input: {} } : x });
        if (x.type === 'text') ev('content_block_delta', { index, delta: { type: 'text_delta', text: x.text } });
        if (use) ev('content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(x.input) } });
        ev('content_block_stop', { index });
      }
      ev('message_delta', { delta: { stop_reason, stop_sequence: null }, usage }); ev('message_stop', {}); res.end();
    } catch (e) { clearTimeout(wait); clearInterval(beat); console.error('Traduttore:', e.message); if (res.headersSent) res.destroy(); else fail(500, 'Errore del traduttore.'); }
  });
  server.requestTimeout = 0;
  const ready = new Promise((ok, ko) => { server.on('error', ko); server.listen(0, '127.0.0.1', ok); });
  return { state, close: () => { server.close(); server.closeAllConnections(); }, url: async (motore, deep) => { await ready; return `http://127.0.0.1:${server.address().port}/${secret}/${motore}/${deep ? 1 : 0}`; } };
}
