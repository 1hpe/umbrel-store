import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decide, publicUrl } from './guard.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'squadra-'));
for (const a of ['casa', 'salute', 'coordinatore', 'sistemista']) {
  for (const d of ['materiali', 'documenti', 'risultati', '.claude']) fs.mkdirSync(path.join(root, a, d), { recursive: true });
  fs.writeFileSync(path.join(root, a, 'stato.md'), 'x');
}
try { fs.symlinkSync(path.join(root, 'salute'), path.join(root, 'casa', 'risultati', 'link'), 'junction'); } catch { /* no links here */ }

const ok = (tool_name, tool_input, phase = 'web', agent = 'casa') =>
  decide({ tool_name, tool_input, cwd: path.join(root, agent) }, { root, agent, phase }).allow;
const f = (...p) => ({ file_path: path.join(root, ...p) });

test('reading stays in the own folder', () => {
  assert(ok('Read', f('casa', 'stato.md')));
  assert(ok('Read', { file_path: 'documenti/a.pdf' }));
  assert(ok('Read', f('profilo.md')));
  assert(!ok('Read', f('salute', 'stato.md')));
  assert(!ok('Read', { file_path: '../salute/stato.md' }));
  assert(!ok('Read', { file_path: '/proc/self/environ' }));
  assert(!ok('Read', f('casa', '.claude', 'settings.json')));
  assert(!ok('Read', {}));
  if (fs.existsSync(path.join(root, 'casa', 'risultati', 'link'))) assert(!ok('Read', f('casa', 'risultati', 'link', 'stato.md')));
});
test('only the coordinator reads the other notebooks', () => {
  assert(ok('Read', f('salute', 'stato.md'), 'web', 'coordinatore'));
  assert(!ok('Read', f('salute', 'documenti', 'x.pdf'), 'web', 'coordinatore'));
  assert(!ok('Read', f('_inbox', 'stato.md'), 'web', 'coordinatore'));
  assert(!ok('Read', f('_inbox', 'a.txt'), 'studio', 'coordinatore'));
  assert(!ok('Edit', f('salute', 'stato.md'), 'applica', 'coordinatore'));
});
test('web and materials never mix', () => {
  assert(!ok('Read', f('casa', 'materiali', 'a.txt'), 'web'));
  assert(!ok('Grep', { pattern: 'x' }, 'web'));
  assert(!ok('Grep', { pattern: 'x', path: path.join(root, 'casa', 'materiali') }, 'web'));
  assert(ok('Grep', { pattern: 'x', path: path.join(root, 'casa', 'documenti') }, 'web'));
  for (const p of ['materiali', 'studio', 'applica']) {
    assert(ok('Read', f('casa', 'materiali', 'a.txt'), p));
    assert(!ok('WebSearch', { query: 'x' }, p));
    assert(!ok('WebFetch', { url: 'https://example.com' }, p));
  }
});
test('writing', () => {
  assert(ok('Write', f('casa', 'risultati', 'a.md')));
  assert(ok('Edit', f('casa', 'stato.md')));
  assert(!ok('Write', f('casa', 'risultati', 'CLAUDE.md')));
  assert(!ok('Write', f('casa', 'risultati', '.claude', 'settings.json')));
  assert(!ok('Edit', f('casa', 'CLAUDE.md')));
  assert(ok('Edit', f('casa', 'CLAUDE.md'), 'applica'));
  assert(ok('Write', f('casa', 'documenti', 'a.md'), 'applica'));
  assert(!ok('Write', f('casa', 'documenti', 'CLAUDE.md'), 'applica'));
  assert(!ok('Write', f('casa', '.claude', 'settings.json'), 'applica'));
  assert(!ok('Write', f('casa', 'materiali', 'a.md'), 'applica'));
  assert(!ok('Write', f('CLAUDE.md'), 'applica'));
  assert(!ok('Write', f('casa', 'risultati', 'a.md'), 'studio'));
});
test('glob cannot leave the folder', () => {
  assert(ok('Glob', { pattern: '**/*.md' }));
  for (const pattern of ['../**', 'a/../../x', '{..,x}/**', '/etc/*', 'C:\\*', '~/*']) assert(!ok('Glob', { pattern }), pattern);
});
test('server tools', () => {
  const s = (t, p) => ok(t, {}, p, 'sistemista');
  assert(s('mcp__unraid__get_array_status', 'web'));
  assert(s('mcp__homeassistant__ha_get_state', 'web'));
  assert(s('mcp__homeassistant__ha_config_get_automation', 'web'));
  assert(!s('mcp__unraid__get_container_config', 'web'));
  assert(!s('mcp__homeassistant__ha_config_set_automation', 'web'));
  assert(s('mcp__homeassistant__ha_config_set_automation', 'applica'));
  for (const t of ['mcp__unraid__system_shutdown', 'mcp__unraid__array_action', 'mcp__umbrel__uninstall_app', 'mcp__homeassistant__ha_config_remove_automation', 'mcp__homeassistant__ha_call_service', 'mcp__homeassistant__ha_config_set_yaml', 'mcp__homeassistant__ha_restart']) assert(!s(t, 'applica'), t);
  assert(!ok('mcp__unraid__get_array_status', {}));
  assert(!ok('Bash', { command: 'id' }, 'applica', 'sistemista'));
});
test('public addresses only', () => {
  assert(publicUrl('https://www.agenziaentrate.gov.it/portale/'));
  for (const u of ['http://example.com', 'https://192.168.4.4/', 'https://[::1]/', 'https://localhost/', 'https://unraid.local/', 'https://2130706433/', 'https://a:b@example.com', 'https://example.com:8443/', 'https://example.com/?' + 'x'.repeat(400), 'nope']) assert(!publicUrl(u), u);
});
