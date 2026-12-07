import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { gateway, messages, schema } from './llm.mjs';

const seen = []; let reply = {}, code = 200;
const up = http.createServer(async (q, r) => { let b = ''; for await (const c of q) b += c; seen.push({ url: q.url, head: q.headers, body: JSON.parse(b) }); r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(reply)); });
await new Promise(ok => up.listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + up.address().port, g = gateway(() => ({ url, key: 'chiave-gemini', vede: true, pensa: true }));
test.after(() => { g.close(); up.close(); up.closeAllConnections(); });
const call = async (motore, body, deep) => { const r = await fetch(await g.url(motore, deep) + '/v1/messages?beta=true', { method: 'POST', headers: { Authorization: 'Bearer chiave-claude', 'x-api-key': 'chiave-claude' }, body: JSON.stringify({ model: 'm', max_tokens: 100, ...body }) }); return { code: r.status, text: await r.text() }; };
const tool = { name: 'Read', description: 'd', input_schema: { $schema: 'x', type: 'object', additionalProperties: false, properties: { file_path: { type: 'string', format: 'uri' } }, required: ['file_path'] } };
const ask = [{ role: 'user', content: 'ciao' }];

test('the Claude credential never leaves', async () => {
  reply = { choices: [{ message: { content: 'ok' } }] }; await call('gemini', { messages: ask });
  reply = { message: { content: 'ok' } }; await call('locale', { messages: ask });
  for (const s of seen.slice(-2)) assert(!JSON.stringify(s).includes('chiave-claude'));
  assert.equal(seen.at(-2).head.authorization, 'Bearer chiave-gemini'); assert.equal(seen.at(-1).head.authorization, undefined);
});
test('only the secret address answers', async () => {
  const u = new URL(await g.url('gemini')); const r = await fetch(u.origin + '/x/gemini/0/v1/messages', { method: 'POST', body: '{}' }); assert.equal(r.status, 404);
});
test('tool call and its signature go back and forth', async () => {
  const sig = { google: { thought_signature: 'FIRMA' } };
  reply = { choices: [{ message: { content: null, tool_calls: [{ id: 'a', function: { name: 'Read', arguments: '{"file_path":"x"}' }, extra_content: sig }] } }] };
  const r = JSON.parse((await call('gemini', { messages: ask, tools: [tool] })).text), use = r.content[0];
  assert.equal(r.stop_reason, 'tool_use'); assert.deepEqual(use.input, { file_path: 'x' }); assert.match(use.id, /^toolu_\w+$/);
  assert.deepEqual(seen.at(-1).body.tools[0].function.parameters, { type: 'object', required: ['file_path'], properties: { file_path: { type: 'string' } } });
  await call('gemini', { messages: [...ask, { role: 'assistant', content: [{ type: 'thinking', thinking: 'segreto' }, use] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: use.id, content: [{ type: 'text', text: 'contenuto' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }] }] }] }, true);
  const m = seen.at(-1).body; assert.deepEqual(m.messages[1].tool_calls[0].extra_content, sig); assert.deepEqual(m.messages.map(x => x.role), ['user', 'assistant', 'tool', 'user']);
  assert.equal(m.messages[3].content[0].image_url.url, 'data:image/png;base64,AAAA'); assert.equal(m.reasoning_effort, 'high'); assert(!JSON.stringify(m).includes('segreto'));
});
test('stream has the whole sequence of events', async () => {
  reply = { message: { content: 'Ecco', tool_calls: [{ function: { name: 'Read', arguments: { file_path: 'y' } } }] }, prompt_eval_count: 5, eval_count: 2 };
  const { text } = await call('locale', { messages: ask, tools: [tool], stream: true });
  assert.deepEqual([...text.matchAll(/^event: (\w+)/gm)].map(x => x[1]), ['message_start', 'content_block_start', 'content_block_delta', 'content_block_stop', 'content_block_start', 'content_block_delta', 'content_block_stop', 'message_delta', 'message_stop']);
  assert.equal(seen.at(-1).body.options.num_ctx, 32768); assert.equal(seen.at(-1).body.think, true);
});
test('too long for the local model is refused, not cut', async () => {
  const n = seen.length, r = await call('locale', { messages: [{ role: 'user', content: 'parola '.repeat(20000) }] }); assert.equal(r.code, 400); assert.equal(seen.length, n);
});
test('a finished quota is recognised', async () => {
  code = 429; reply = { error: { message: 'quota' } }; const r = await call('gemini', { messages: ask, stream: true }); code = 200;
  assert.equal(r.code, 429); assert.equal(g.state.errore.limite, true);
});
test('web search becomes Google Search', async () => {
  reply = { candidates: [{ content: { parts: [{ text: 'Risposta' }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://esempio.it/a', title: 'Esempio' } }] } }] };
  const b = { messages: [{ role: 'user', content: 'Perform a web search for the query: meteo' }], tools: [{ type: 'web_search_20250305', name: 'web_search' }] };
  const r = JSON.parse((await call('gemini', b)).text); assert.deepEqual(r.content.map(x => x.type), ['server_tool_use', 'web_search_tool_result', 'text']); assert.equal(r.content[1].content[0].url, 'https://esempio.it/a');
  assert.equal((await call('locale', b)).code, 400);
});
test('small pieces', () => {
  assert.deepEqual(messages({ system: [{ type: 'text', text: 'x-anthropic-billing-header: a' }, { type: 'text', text: 'S' }], messages: ask }), [{ role: 'system', content: 'S' }, { role: 'user', content: 'ciao' }]);
  assert.deepEqual(schema({ anyOf: [{ type: 'string', pattern: 'x' }] }), { anyOf: [{ type: 'string' }] });
});
