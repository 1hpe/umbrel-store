// Mirrors the original files of Paperless-ngx, read-only, into a folder that Syncthing sends elsewhere.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Every regular file below dir, as relative path -> { size, mtime }. Temporary files are left out.
function list(dir) {
  const out = new Map();
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const full = path.join(e.parentPath, e.name), rel = path.relative(dir, full);
    if (/(^|[\\/])\.(stfolder|stversions)([\\/]|$)/.test(rel) || e.name.startsWith('.syncthing.')) continue;
    const s = fs.statSync(full);
    out.set(rel, { size: s.size, mtime: Math.floor(s.mtimeMs / 1000) });
  }
  return out;
}

// One pass. Throws, and removes nothing, when the source looks broken.
export function mirror(from, to) {
  if (!fs.existsSync(from)) throw new Error('La cartella di Paperless non si trova.');
  if (!fs.existsSync(path.join(to, '.stfolder'))) throw new Error('La cartella di Syncthing non è pronta.');
  const src = list(from), dst = list(to);
  if (dst.size && !src.size) throw new Error('Paperless risulta vuoto: non tolgo niente.');
  if (dst.size >= 10 && src.size < dst.size / 2) throw new Error(`Paperless ha ${src.size} file e la copia ${dst.size}: troppi da togliere, mi fermo.`);
  const r = { file: src.size, copiati: 0, tolti: 0 };
  for (const [rel, s] of src) {
    const d = dst.get(rel);
    if (d && d.size === s.size && d.mtime === s.mtime) continue;
    const a = path.join(from, rel), b = path.join(to, rel), tmp = path.join(path.dirname(b), '.syncthing.copia.tmp');
    fs.mkdirSync(path.dirname(b), { recursive: true });
    fs.copyFileSync(a, tmp);
    if (fs.statSync(tmp).size !== s.size) { fs.rmSync(tmp); throw new Error('Un file è cambiato durante la copia: riprovo al prossimo giro.'); }
    fs.utimesSync(tmp, s.mtime, s.mtime);
    fs.renameSync(tmp, b);
    r.copiati++;
  }
  // Only after every copy worked
  for (const rel of dst.keys()) {
    if (src.has(rel)) continue;
    fs.rmSync(path.join(to, rel));
    r.tolti++;
    for (let d = path.dirname(rel); d !== '.'; d = path.dirname(d)) { try { fs.rmdirSync(path.join(to, d)); } catch { break; } }
  }
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const every = 60e3;
  let last = { ok: false, testo: 'Primo giro in corso.' }, good = 0;
  const run = () => {
    try {
      const r = mirror('/da', '/a');
      good = Date.now();
      last = { ok: true, testo: `${r.file} file copiati. Tutto a posto.` };
      if (r.copiati || r.tolti) console.log(new Date().toISOString(), `copiati ${r.copiati}, tolti ${r.tolti}, totale ${r.file}`);
    } catch (e) {
      // File names stay out of the page and of the log
      const testo = e.code ? `Errore ${e.code} durante la copia.` : e.message;
      if (testo !== last.testo) console.error(new Date().toISOString(), testo);
      last = { ok: false, testo };
    }
    setTimeout(run, every);
  };
  http.createServer((q, s) => {
    if (q.url === '/health') { const ok = last.ok && Date.now() - good < 5 * every; s.writeHead(ok ? 200 : 503); return s.end(ok ? 'ok' : 'ko'); }
    s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    s.end(`<!doctype html><html lang="it"><meta name="viewport" content="width=device-width"><title>Copia di Paperless</title><body style="font:18px system-ui;max-width:32em;margin:3em auto;padding:0 1em"><h1>Copia di Paperless</h1><p>${last.ok ? '✅' : '⚠️'} ${last.testo}</p><p>Ultima copia riuscita: ${good ? new Date(good).toLocaleString('it-IT') : 'nessuna'}</p></body></html>`);
  }).listen(8080);
  run();
}
