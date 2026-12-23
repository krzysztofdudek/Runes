// Cut file trial of the readers: real files broken off at every place, as they are while somebody types. It looks for a parse or an extraction that never ends, or holds the thread without a word.
//
// Usage: node scripts/cut-trial.mjs <language> [--workers <n>] [--only <regex of file names>] [--all-hangs]
//        node scripts/cut-trial.mjs text <language> <file>     one text, to look at a finding again
// On GitHub, one job for each language: npm run github -- cut [language...]
//
// The files: the cases of the catalogue, small files of the corpus (npm run corpus:fetch brings it) and the test cases of the grammar itself, whose repository is fetched at its pinned commit. The cuts: after every token of a file, and after every character of its last three lines, each with and without a line end after it.
// Every parse has a limit of 500 ms through progressCallback. A child process takes many cuts; one that says nothing for 4 s is killed with SIGKILL, and the next goes on after that cut. A killed cut runs once more in a process of its own, with 8 s, so a busy computer makes no finding. Exit 1 when a cut never ends there either.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LIMIT = 500;
const HARD = 4000;
const ALONE = 8;
const EXT = { typescript: ['.ts', '.mts', '.cts'], tsx: ['.tsx'], javascript: ['.js', '.mjs', '.cjs', '.jsx'], python: ['.py'], go: ['.go'], rust: ['.rs'], java: ['.java'], csharp: ['.cs'], c: ['.c', '.h'], cpp: ['.cpp', '.cc', '.hpp', '.cxx', '.hh'], php: ['.php'], ruby: ['.rb'], json: ['.json'], kotlin: ['.kt', '.kts'], swift: ['.swift'], yaml: ['.yaml', '.yml'], css: ['.css'], scss: ['.scss'], html: ['.html', '.htm'], toml: ['.toml'], bash: ['.sh', '.bash', '.bats'], zsh: ['.zsh'], scala: ['.scala'], lua: ['.lua'], zig: ['.zig'], groovy: ['.groovy'], solidity: ['.sol'], properties: ['.properties'] };
// Pinned and shipped, but in no language of the table.
const EXTRA = Object.fromEntries(['scala', 'lua', 'zig', 'groovy', 'solidity', 'properties'].map((id) => [id, { id, extensions: EXT[id], wasmFile: `tree-sitter-${id}.wasm`, externalScanner: false, commentTypes: [], commentDelimiters: [] }]));
const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const hash = (s) => createHash('sha256').update(s).digest('hex');

function walkFiles(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/** The language of a file of the catalogue or the corpus, by its ending; a shell script of the zsh cases and a header of the C++ ones belong to theirs. */
const languageOf = (file, own) => {
  const ext = path.extname(file);
  if (own === 'zsh' && ['.sh', '.zsh'].includes(ext)) return 'zsh';
  if (own === 'cpp' && ext === '.h') return 'cpp';
  return Object.keys(EXT).find((l) => EXT[l].includes(ext));
};

function fromCatalogue(language) {
  const out = [];
  for (const f of walkFiles(path.join(ROOT, 'reference/relations')).filter((f) => f.endsWith('.md')).sort()) {
    for (const m of readFileSync(f, 'utf8').matchAll(/^(`{3,})[^\n]*?path=(\S+)[^\n]*\n([\s\S]*?)^\1/gm)) {
      if (languageOf(m[2], path.basename(path.dirname(f))) === language) out.push({ from: 'case', name: `${path.basename(f, '.md')}:${m[2]}`, text: m[3] });
    }
  }
  return out;
}

/** Sixty small files of the routine corpus, one of each repository in turn, in an order that is the same on every computer. */
function fromCorpus(language) {
  const corpus = process.env.RUNES_CORPUS_DIR ?? path.join(os.homedir(), '.cache/runes/corpus');
  const { repositories } = JSON.parse(readFileSync(path.join(ROOT, 'corpus/manifest.json'), 'utf8'));
  const clones = repositories.filter((r) => r.tier === 'routine').map((r) => `${r.id}@${r.commit}`).sort();
  const missing = clones.filter((c) => !existsSync(path.join(corpus, c)));
  if (missing.length > 0) throw new Error(`${missing.length} repositories of the corpus are not in ${corpus}: npm run corpus:fetch`);
  const queues = clones.map((c) => walkFiles(path.join(corpus, c)).filter((f) => languageOf(f) === language && statSync(f).size >= 150 && statSync(f).size <= 3000).map((f) => path.relative(corpus, f)).sort((a, b) => (hash(a) < hash(b) ? -1 : 1)));
  const out = [];
  for (let i = 0; out.length < 60 && queues.some((q) => q.length > 0); i++) {
    const f = queues[i % queues.length].shift();
    if (f !== undefined) out.push({ from: 'corpus', name: f, text: readFileSync(path.join(corpus, f), 'utf8') });
  }
  return out;
}

/** The cases the grammar's own repository tests it with, at the commit the manifest pins. A pin that names no repository has none here. */
function fromGrammar(language) {
  const { grammars } = JSON.parse(readFileSync(path.join(ROOT, 'grammars/manifest.json'), 'utf8'));
  const pin = grammars.find((g) => g.language === (language === 'zsh' ? 'bash' : language));
  if (pin?.repo === undefined || pin.commit === undefined) return [];
  const dir = mkdtempSync(path.join(os.tmpdir(), 'runes-grammar-'));
  try {
    for (const args of [['init', '--quiet'], ['fetch', '--quiet', '--depth', '1', pin.repo, pin.commit], ['checkout', '--quiet', 'FETCH_HEAD']]) {
      const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
      if (r.status !== 0) throw new Error(`${pin.repo} at ${pin.commit} cannot be fetched: ${r.stderr.trim()}`);
    }
    const out = [];
    for (const f of walkFiles(dir).filter((f) => /corpus/.test(path.relative(dir, f)) && f.endsWith('.txt')).sort()) {
      if (language === 'typescript' && /tsx/.test(path.relative(dir, f))) continue;
      const text = readFileSync(f, 'utf8');
      const heads = [...text.matchAll(/^={3,}[^\n]*\r?\n([\s\S]*?)\r?\n={3,}[^\n]*\r?\n/gm)];
      heads.forEach((h, i) => {
        const body = text.slice(h.index + h[0].length, heads[i + 1]?.index ?? text.length);
        const end = body.search(/^-{3,}[^\n]*$/m);
        if (end > 0) out.push({ from: 'grammar', name: `${path.basename(f)}: ${h[1].split('\n')[0]}`, text: body.slice(0, end).replace(/^\n/, '').replace(/\n\n$/, '\n') });
      });
    }
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function collect(language) {
  const seen = new Set();
  const kept = [...fromCatalogue(language), ...fromCorpus(language), ...fromGrammar(language)].filter((f) => f.text.trim() !== '' && f.text.length <= 6000 && !seen.has(f.text) && seen.add(f.text));
  const count = (from) => kept.filter((f) => f.from === from).length;
  console.log(`${language}: ${count('case')} from the catalogue, ${count('corpus')} from the corpus, ${count('grammar')} from the grammar`);
  return kept;
}

async function openHost(language) {
  const TreeSitter = await import('web-tree-sitter');
  const { createParserHost } = await load('dist/ast/index.mjs');
  const rel = await load('dist/relations/index.mjs');
  const { LANGUAGES } = await load('dist/grammars/index.mjs');
  const host = createParserHost({ languages: { ...LANGUAGES, ...EXTRA }, runtime: TreeSitter, runtimeIdentity: 'trial', grammarDirs: ['.grammars', 'grammars/built'].map((d) => path.join(ROOT, d)).filter((d) => existsSync(d)) });
  const file = `x${EXT[language][0]}`;
  await host.parseFile(file, '', language).then((t) => t.delete());
  const extractor = rel.extractorForLanguage(language);
  return {
    async full(text) { return host.parseFile(file, text, language); },
    async cut(text, phase) {
      const t0 = performance.now();
      let last = t0;
      let silence = 0;
      let tree;
      const out = { parseMs: 0, silence: 0, extractMs: 0, stopped: false };
      try {
        tree = await host.parseFile(file, text, language, { progressCallback: () => { const now = performance.now(); if (now - last > silence) silence = now - last; last = now; return now - t0 > LIMIT; } });
      } catch (e) {
        if (e.code !== 'EPARSESTOPPED') throw e;
        out.stopped = true;
      }
      const end = performance.now();
      out.parseMs = end - t0;
      out.silence = Math.max(silence, end - last);
      if (tree) {
        if (extractor) {
          phase('extraction');
          const parsed = { path: file, content: text, tree, language, newParser: host.newParser };
          extractor.declarations?.(parsed);
          extractor.uses(parsed);
          out.extractMs = performance.now() - end;
        }
        tree.delete();
      }
      return out;
    },
  };
}

function cutPlaces(text, tree) {
  const places = new Set([text.length]);
  const cursor = tree.walk();
  for (let down = true; ;) {
    if (down && cursor.gotoFirstChild()) continue;
    if (down) places.add(cursor.endIndex);
    if (cursor.gotoNextSibling()) { down = true; continue; }
    if (!cursor.gotoParent()) break;
    down = false;
  }
  cursor.delete();
  let from = text.trimEnd().length;
  for (let i = 0; i < 3 && from > 0; i++) from = text.lastIndexOf('\n', from - 1);
  for (let i = Math.max(1, from + 1); i <= text.length; i++) places.add(i);
  places.delete(0);
  return [...places].sort((a, b) => a - b);
}
const cutText = (text, places, n) => text.slice(0, places[n >> 1]) + (n & 1 ? '\n' : '');

// One child: `<file> <first cut>` lines come in, `c <n>` goes out before each cut and `d {…}` after a file.
async function child(language, work) {
  const say = (s) => writeSync(1, s + '\n');
  const files = JSON.parse(readFileSync(path.join(work, 'files.json'), 'utf8'));
  const host = await openHost(language);
  say('ready');
  let rest = '';
  for await (const chunk of process.stdin) {
    rest += chunk;
    for (let at; (at = rest.indexOf('\n')) >= 0;) {
      const [index, first] = rest.slice(0, at).split(' ').map(Number);
      rest = rest.slice(at + 1);
      const { text } = files[index];
      const tree = await host.full(text);
      const places = cutPlaces(text, tree);
      tree.delete();
      const sum = { cuts: 0, stopped: 0, parse: [0, 0], silence: [0, 0], late: [0, 0], extract: [0, 0], failed: [] };
      const top = (key, ms, n) => { if (ms > sum[key][0]) sum[key] = [Math.round(ms * 10) / 10, n]; };
      for (let n = first; n < 2 * places.length; n++) {
        const cut = cutText(text, places, n);
        if ((n & 1) && cut === text.slice(0, places[(n >> 1) + 1] ?? 0)) continue;
        say(`c ${n}`);
        try {
          const r = await host.cut(cut, () => say(`e ${n}`));
          sum.cuts++;
          if (r.stopped) { sum.stopped++; top('late', r.parseMs - LIMIT, n); }
          top('parse', r.parseMs, n);
          top('silence', r.silence, n);
          top('extract', r.extractMs, n);
        } catch (e) {
          sum.failed.push([n, String(e?.message ?? e).slice(0, 160)]);
          if (e?.code === 'ERUNTIMEABORTED' || sum.failed.length > 5) { say(`d ${JSON.stringify(sum)}`); process.exit(3); }
        }
      }
      say(`d ${JSON.stringify(sum)}`);
    }
  }
}

async function drive(language, opts) {
  const started = Date.now();
  const work = mkdtempSync(path.join(os.tmpdir(), 'cuts-'));
  const files = collect(language);
  writeFileSync(path.join(work, 'files.json'), JSON.stringify(files));
  const only = new RegExp(opts.only ?? '');
  const queue = files.map((f, index) => ({ index, first: 0, kills: 0 })).filter((q) => only.test(files[q.index].name)).sort((a, b) => files[b.index].text.length - files[a.index].text.length);
  const total = { cuts: 0, stopped: 0, best: { parse: [0], silence: [0], late: [0], extract: [0] }, failed: [] };
  const hangs = [];
  let skipped = 0;
  const loose = async (index, n) => {
    const host = await quick;
    const tree = await host.full(files[index].text);
    const cut = cutText(files[index].text, cutPlaces(files[index].text, tree), n);
    tree.delete();
    return cut;
  };
  const quick = openHost(language);
  const workers = Number(opts.workers ?? Math.max(1, os.availableParallelism()));
  const worker = () => new Promise((resolve) => {
    let job;
    let proc;
    let timer;
    const next = () => {
      job = queue.shift();
      if (job === undefined) { clearTimeout(timer); proc.stdin.end(); proc.removeAllListeners('close'); proc.on('close', resolve); return; }
      job.at = job.first;
      proc.stdin.write(`${job.index} ${job.first}\n`);
      arm();
    };
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => proc.kill('SIGKILL'), HARD); };
    const start = () => {
      proc = spawn(process.execPath, ['--max-old-space-size=1024', SELF, '--child', language, work], { cwd: ROOT, stdio: ['pipe', 'pipe', 'inherit'] });
      let rest = '';
      arm();
      proc.stdout.on('data', (chunk) => {
        rest += chunk;
        const at = rest.lastIndexOf('\n');
        const lines = rest.slice(0, at + 1).split('\n');
        rest = rest.slice(at + 1);
        arm();
        for (const line of lines) {
          if (line === 'ready') next();
          else if (line[0] === 'c') { job.at = Number(line.slice(2)); job.phase = 'parse'; }
          else if (line[0] === 'e') job.phase = 'extraction';
          else if (line[0] === 'd') {
            const sum = JSON.parse(line.slice(2));
            total.cuts += sum.cuts;
            total.stopped += sum.stopped;
            for (const [n, why] of sum.failed) total.failed.push({ index: job.index, n, why });
            for (const key of Object.keys(total.best)) if (sum[key][0] > total.best[key][0]) total.best[key] = [sum[key][0], job.index, sum[key][1]];
            next();
          }
        }
      });
      proc.on('close', () => {
        clearTimeout(timer);
        if (job !== undefined) {
          hangs.push({ index: job.index, n: job.at, phase: job.phase });
          total.cuts += job.at - job.first + 1;
          job.first = job.at + 1;
          if (++job.kills < 3 || opts.allHangs) queue.unshift(job); else skipped++;
          job = undefined;
        }
        if (queue.length > 0) start(); else resolve();
      });
      proc.stdin.on('error', () => {});
    };
    start();
  });
  await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, worker));
  const show = (text) => JSON.stringify(text.length > 140 ? `…${text.slice(-140)}` : text);
  const lines = [];
  const confirmed = [];
  const again = hangs.slice(0, 24);
  const texts = [];
  for (const h of again) texts.push(await loose(h.index, h.n));
  const alone = (i) => new Promise((resolve) => {
    const f = path.join(work, `one-${i}.txt`);
    writeFileSync(f, texts[i]);
    const p = spawn(process.execPath, [SELF, '--text', language, f], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], timeout: ALONE * 1000, killSignal: 'SIGKILL' });
    let out = '';
    p.stdout.on('data', (c) => { out += c; });
    p.on('close', (code) => resolve(code === 0 ? out.trim() : undefined));
  });
  const results = [];
  let at = 0;
  await Promise.all(Array.from({ length: workers }, async () => { while (at < again.length) { const i = at++; results[i] = await alone(i); } }));
  again.forEach((h, i) => {
    if (results[i] === undefined) confirmed.push(h);
    lines.push(`  ${results[i] !== undefined ? `ends when alone (${results[i]})` : `NEVER ENDS in ${ALONE} s (${h.phase})`}: ${files[h.index].name} cut ${h.n}: ${show(texts[i])}`);
  });
  console.log(`${language}: ${files.length} files, ${total.cuts} cuts, ${hangs.length} killed, ${confirmed.length} confirmed alone${skipped ? `, ${skipped} files left after three kills` : ''}, ${total.stopped} stopped by the limit, ${total.failed.length} failed`);
  for (const key of ['silence', 'late', 'parse', 'extract']) {
    const [ms, index, n] = total.best[key];
    if (index === undefined) { console.log(`  longest ${key}: none`); continue; }
    console.log(`  longest ${key}: ${ms} ms, ${files[index].name}: ${show(await loose(index, n))}`);
  }
  for (const line of lines) console.log(line);
  for (const f of total.failed.slice(0, 10)) console.log(`  FAILED ${files[f.index].name} cut ${f.n}: ${f.why}: ${show(await loose(f.index, f.n))}`);
  console.log(`  ${workers} workers, ${os.cpus()[0].model}, node ${process.version}, ${Math.round((Date.now() - started) / 1000)} s`);
  rmSync(work, { recursive: true, force: true });
  process.exit(confirmed.length > 0 ? 1 : 0);
}

async function one(language, file) {
  const host = await openHost(language);
  const r = await host.cut(readFileSync(file, 'utf8'), () => {});
  console.log(JSON.stringify({ parseMs: Math.round(r.parseMs), silence: Math.round(r.silence), extractMs: Math.round(r.extractMs), stopped: r.stopped }));
}

const [mode, ...rest] = process.argv.slice(2);
const opt = (k) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : undefined);
const known = (language) => {
  if (Object.hasOwn(EXT, language ?? '')) return language;
  console.error(`usage: node scripts/cut-trial.mjs <language> [--workers <n>] [--only <regex>] [--all-hangs] | text <language> <file>\nlanguages: ${Object.keys(EXT).join(' ')}`);
  return process.exit(2);
};
if (mode === '--child') await child(rest[0], rest[1]);
else if (mode === '--text') await one(rest[0], rest[1]);
else if (mode === 'text') {
  const r = spawnSync(process.execPath, [SELF, '--text', known(rest[0]), path.resolve(rest[1])], { cwd: ROOT, stdio: 'inherit', timeout: ALONE * 1000, killSignal: 'SIGKILL' });
  if (r.signal === 'SIGKILL') console.log(`never ends in ${ALONE} s`);
  process.exitCode = r.status === 0 ? 0 : 1;
} else await drive(known(mode), { only: opt('--only'), workers: opt('--workers'), allHangs: rest.includes('--all-hangs') });
