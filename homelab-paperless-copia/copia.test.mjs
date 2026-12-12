import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { mirror } from './copia.mjs';

const setup = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'copia-')), from = path.join(root, 'da'), to = path.join(root, 'a');
  fs.mkdirSync(from); fs.mkdirSync(path.join(to, '.stfolder'), { recursive: true });
  const put = (rel, text) => { const f = path.join(from, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  const files = () => fs.readdirSync(to, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(to, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
  return { from, to, put, files };
};

test('copies a new file and then does nothing', () => {
  const { from, to, put, files } = setup();
  put('ANNA/2026/CU/Già letto.pdf', 'uno');
  assert.deepEqual(mirror(from, to), { file: 1, copiati: 1, tolti: 0 });
  assert.deepEqual(files(), ['ANNA/2026/CU/Già letto.pdf']);
  assert.deepEqual(mirror(from, to), { file: 1, copiati: 0, tolti: 0 });
});

test('follows a moved file and removes the empty folders', () => {
  const { from, to, put, files } = setup();
  put('DA ORDINARE/2026/a.pdf', 'uno'); mirror(from, to);
  fs.mkdirSync(path.join(from, 'ANNA')); fs.renameSync(path.join(from, 'DA ORDINARE/2026/a.pdf'), path.join(from, 'ANNA/a.pdf'));
  assert.deepEqual(mirror(from, to), { file: 1, copiati: 1, tolti: 1 });
  assert.deepEqual(files(), ['ANNA/a.pdf']);
  assert.equal(fs.existsSync(path.join(to, 'DA ORDINARE')), false);
});

test('copies a replaced file again', () => {
  const { from, to, put } = setup();
  put('a.pdf', 'uno'); mirror(from, to); put('a.pdf', 'due e tre');
  assert.equal(mirror(from, to).copiati, 1);
  assert.equal(fs.readFileSync(path.join(to, 'a.pdf'), 'utf8'), 'due e tre');
});

test('removes nothing when the source is missing, empty or mostly gone', () => {
  const { from, to, put, files } = setup();
  for (let i = 0; i < 12; i++) put(`${i}.pdf`, String(i));
  mirror(from, to);
  for (let i = 0; i < 8; i++) fs.rmSync(path.join(from, `${i}.pdf`));
  assert.throws(() => mirror(from, to), /troppi da togliere/);
  for (let i = 8; i < 12; i++) fs.rmSync(path.join(from, `${i}.pdf`));
  assert.throws(() => mirror(from, to), /vuoto/);
  fs.rmdirSync(from);
  assert.throws(() => mirror(from, to), /non si trova/);
  assert.equal(files().length, 12);
});

test('waits for the Syncthing folder and leaves its files alone', () => {
  const { from, to, put } = setup();
  put('a.pdf', 'uno');
  fs.writeFileSync(path.join(to, '.stfolder/x'), ''); fs.writeFileSync(path.join(to, '.syncthing.b.tmp'), '');
  mirror(from, to);
  assert.ok(fs.existsSync(path.join(to, '.stfolder/x')) && fs.existsSync(path.join(to, '.syncthing.b.tmp')));
  fs.rmSync(path.join(to, '.stfolder'), { recursive: true });
  assert.throws(() => mirror(from, to), /non è pronta/);
});
