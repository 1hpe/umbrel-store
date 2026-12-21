import test from 'node:test';
import assert from 'node:assert/strict';
import { split, summary, cut, counter, tokens } from './breve.mjs';

const job = (tipo, primo, risposta, extra = {}) => ({ tipo, messaggi: [{ da: 'tu', testo: primo }, ...(risposta ? [{ da: 'assistente', testo: risposta }] : [])], ...extra });

test('the two lines leave the answer', () => {
  assert.deepEqual(split('[[TITOLO]] Portaoggetti a soffitto\n[[IN BREVE]] Lo salvo tra le idee?\n\n**Cosa dice**\n- testo'), { titolo: 'Portaoggetti a soffitto', breve: 'Lo salvo tra le idee?', testo: '**Cosa dice**\n- testo' });
  assert.deepEqual(split('**[[TITOLO]]** Uno\n\n[[IN BREVE]]: Due\nTre'), { titolo: 'Uno', breve: 'Due', testo: 'Tre' });
});
test('an answer without them stays whole', () => assert.deepEqual(split('Ciao\nmondo'), { titolo: '', breve: '', testo: 'Ciao\nmondo' }));
test('only the first one counts, the others are still removed', () => { const r = split('[[TITOLO]] A\nx\n[[TITOLO]] B'); assert.equal(r.titolo, 'A'); assert.equal(r.testo, 'x'); });
test('a long text is cut at a word', () => { const t = cut('parola '.repeat(40), 50); assert.ok(t.length <= 51 && t.endsWith('parola…')); assert.equal(cut('a'.repeat(60), 50), 'a'.repeat(50) + '…'); });
test('an old study takes its title from the answer, never from the file', () => {
  assert.equal(summary(job('studio', 'Studia: idee/AQN6Rkd.mp4', '**Cosa dice**\n- È una scrivania a muro che si chiude. Altro.', { materiale: 'idee/AQN6Rkd.mp4' })).titolo, 'Scrivania a muro che si chiude');
  assert.equal(summary(job('studio', 'Studia: x/2026-12-12 Home_screen.txt', '', { materiale: 'x/2026-12-12 Home_screen.txt' })).titolo, 'Home screen');
});
test('a direct job keeps the words of the user', () => { const s = summary(job('lavoro', 'Confronta due conti\ncon calma', 'Il primo costa meno. Ecco perché.')); assert.equal(s.titolo, 'Confronta due conti'); assert.equal(s.breve, 'Il primo costa meno.'); });
test('the result is the short text of an old study', () => assert.equal(summary(job('studio', 'Studia: a.mp4', '**Risultato:** non serve un progetto.\n\n**Cosa dice**\n- B.', { materiale: 'a.mp4' })).breve, 'Non serve un progetto.'));
test('empty jobs do not break the page', () => assert.equal(summary(job('lavoro', '', '')).titolo, 'Lavoro'));

const said = (id, text, usage) => ({ type: 'assistant', message: { id, content: [{ type: 'text', text }], usage } });
test('the start is counted apart from the work', () => {
  const count = counter(), u = { input_tokens: 2, cache_creation_input_tokens: 16000, cache_read_input_tokens: 3000, output_tokens: 6 };
  assert.deepEqual(count(said('a', 'x'.repeat(300), u)), { token: 100, avvio: 16002 });
  assert.deepEqual(count(said('a', 'x'.repeat(300), u)), { token: 200, avvio: 16002 }); // same message, next block
  assert.deepEqual(count(said('b', '', { input_tokens: 500, output_tokens: 10 })), { token: 710, avvio: 16002 });
  assert.deepEqual(count({ type: 'result', usage: { input_tokens: 502, cache_creation_input_tokens: 16000, output_tokens: 700 } }), { token: 1200, avvio: 16002 });
  assert.deepEqual(count({ type: 'result' }), { token: 1200, avvio: 16002 });
});
test('the tokens in the diary', () => {
  assert.equal(tokens(1200, 16002), ' · 1,2 mila token (+16 mila di avvio)');
  assert.equal(tokens(374, 0), ' · 374 token');
  assert.equal(tokens(0, 0), ''); assert.equal(tokens(undefined, undefined), '');
});
