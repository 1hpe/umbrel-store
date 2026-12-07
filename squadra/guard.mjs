// PreToolUse hook: the only place that decides what an assistant may do.
// Everything not explicitly allowed here is denied, in every permission mode.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve symlinks on the part of the path that exists, so links cannot escape the folder.
function real(p) {
  let head = path.resolve(p), tail = [];
  while (!fs.existsSync(head)) {
    const up = path.dirname(head);
    if (up === head) break;
    tail.unshift(path.basename(head));
    head = up;
  }
  try { head = fs.realpathSync.native(head); } catch { /* keep the resolved path */ }
  return path.join(head, ...tail);
}
// Path of p relative to base with forward slashes, or null when outside.
function inside(base, p) {
  const r = path.relative(real(base), real(p));
  if (r === '') return '';
  if (r === '..' || r.startsWith('..' + path.sep) || path.isAbsolute(r)) return null;
  return r.split(path.sep).join('/');
}
const under = (rel, dir) => rel === dir || rel.startsWith(dir + '/');

const MCP_READ = {
  unraid: /^(get_(?!container_config$|user_script$|system_settings$|log_content$)|list_(?!user_scripts$|processes$)|search_(containers|vms)$|query_metric_history$|system_health_report$|check_container_updates?$)/,
  umbrel: /^(get_(system_info|system_resources|app_status|notifications|os_update_status)|list_(apps|machines))$/,
  homeassistant: /^(ha_search|ha_list_(services|floors_areas)|ha_get_(?!camera_image$|app$|integration$)\w+|ha_config_(get|list)_(?!yaml$)\w+)$/,
};
const MCP_APPLY = {
  homeassistant: /^ha_config_set_(automation|script|scene|helper|dashboard)$/,
};

// The family planner: reading, and adding. Never changing, deleting, or the generic API bridge.
export const YUVOMI = ['coordinatore', 'casa', 'salute'];
const YUVOMI_READ = /^list_(tasks|upcoming_events)$/, YUVOMI_ADD = /^create_(task|event)$/;
// True when the call brings in text written by others: a material or the web.
export function outside(call, ctx) {
  const { tool_name: tool, tool_input: i = {} } = call, home = path.join(ctx.root, ctx.agent);
  if (tool === 'WebSearch' || tool === 'WebFetch') return true;
  if (tool !== 'Read' && tool !== 'Grep') return false;
  const rel = inside(home, path.resolve(call.cwd || home, i.file_path || i.path || home));
  return rel !== null && (under(rel, 'materiali') || under(rel, '.lavorazione'));
}

export function decide(call, ctx) {
  const { tool_name: tool, tool_input: input = {} } = call;
  const { root, agent, phase } = ctx; // phase: web | materiali | studio | applica
  const home = path.join(root, agent);
  const abs = p => path.isAbsolute(p) ? p : path.resolve(call.cwd || home, p);
  const no = why => ({ allow: false, why });
  const yes = { allow: true };

  const canRead = p => {
    const rel = inside(home, p);
    if (rel === null) {
      const r = inside(root, p);
      if (r === 'profilo.md' || r === 'CLAUDE.md') return true;
      return agent === 'coordinatore' && /^[a-z0-9][a-z0-9-]*\/stato\.md$/.test(r || '');
    }
    if (under(rel, '.claude') || under(rel, '.storico')) return false;
    if (phase === 'web' && (under(rel, 'materiali') || under(rel, '.lavorazione'))) return false;
    return true;
  };
  const canWrite = p => {
    const rel = inside(home, p);
    if (!rel || phase === 'studio') return false;
    // Hidden files and instruction files in subfolders would be loaded as settings or orders.
    const plain = !rel.split('/').slice(1).some(s => /^(\.|CLAUDE|AGENTS)/i.test(s));
    if (rel.startsWith('risultati/')) return plain;
    if (rel === 'stato.md' || rel === 'archivio.md' || rel === 'decisioni.md') return true;
    return phase === 'applica' && (rel === 'CLAUDE.md' || (rel.startsWith('documenti/') && plain));
  };

  switch (tool) {
    case 'ToolSearch': return yes;
    case 'Read':
      return input.file_path && canRead(abs(input.file_path)) ? yes : no('Puoi leggere solo la tua cartella. In questo tipo di lavoro i materiali potrebbero essere esclusi.');
    case 'Glob': {
      if (/(^|[\\/{,])\.\.([\\/},]|$)/.test(input.pattern || '') || /^([\\/~]|[a-z]:)/i.test(input.pattern || '')) return no('Usa un percorso relativo alla tua cartella.');
      return inside(home, abs(input.path || home)) !== null ? yes : no('Puoi cercare solo nella tua cartella.');
    }
    case 'Grep': {
      const p = abs(input.path || home), rel = inside(home, p);
      if (rel === null || !canRead(p)) return no('Puoi cercare solo nella tua cartella.');
      // A search from the top would also read the folders that Read refuses.
      if (rel === '') return no('Indica una sottocartella: documenti, risultati o materiali.');
      return yes;
    }
    case 'Write': case 'Edit':
      return input.file_path && canWrite(abs(input.file_path)) ? yes : no('Qui puoi scrivere solo in risultati e nel quaderno. Per altro, chiedi approvazione.');
    case 'WebSearch':
      return phase === 'web' ? yes : no('Il web non è disponibile in questo lavoro.');
    case 'WebFetch': {
      if (phase !== 'web') return no('Il web non è disponibile in questo lavoro.');
      return publicUrl(input.url) ? yes : no('Indirizzo non consentito: solo pagine https pubbliche, con indirizzi brevi.');
    }
  }
  const m = /^mcp__([a-z]+)__(\w+)$/.exec(tool || '');
  if (m && agent === 'sistemista') {
    if (phase !== 'studio' && MCP_READ[m[1]]?.test(m[2])) return yes;
    if (phase === 'applica' && MCP_APPLY[m[1]]?.test(m[2])) return yes;
  }
  if (m && m[1] === 'yuvomi' && YUVOMI.includes(agent) && phase !== 'studio') {
    if (YUVOMI_READ.test(m[2])) return yes;
    // A text written by others must not fill the calendar by itself.
    if (YUVOMI_ADD.test(m[2])) return phase === 'applica' || !ctx.external ? yes : no('In questo lavoro hai letto materiali o pagine web: per aggiungere in Yuvomi serve l\'approvazione. Descrivi cosa aggiungeresti, con data e ora, come proposta.');
  }
  return no('Azione non consentita dalla dashboard. Scrivila come proposta.');
}

// Long addresses can smuggle data out, and local ones reach the home network.
export function publicUrl(u, max = 300) {
  let x;
  try { x = new URL(u); } catch { return false; }
  const h = x.hostname.toLowerCase().replace(/\.$/, '');
  return x.protocol === 'https:' && u.length <= max && !x.username && !x.port && h.includes('.')
    && !/^[\d.]+$/.test(h) && !h.includes(':') && !/\.(local|lan|home|internal|localhost|arpa|test)$/.test(h)
    && !(process.env.SQUADRA_DOMINIO && (h === process.env.SQUADRA_DOMINIO || h.endsWith('.' + process.env.SQUADRA_DOMINIO)));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  let out;
  try {
    const call = JSON.parse(fs.readFileSync(0, 'utf8'));
    const [, , root, agent, phase, mark] = process.argv;
    if (!root || !agent || !phase) throw new Error('missing arguments');
    const ctx = { root, agent, phase }, d = decide(call, { ...ctx, external: !mark || fs.existsSync(mark) });
    if (d.allow && mark && outside(call, ctx)) fs.writeFileSync(mark, '');
    out = { permissionDecision: d.allow ? 'allow' : 'deny', permissionDecisionReason: d.why || 'Consentito' };
  } catch (e) {
    out = { permissionDecision: 'deny', permissionDecisionReason: 'Controllo permessi non riuscito: ' + e.message };
  }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...out } }));
}
