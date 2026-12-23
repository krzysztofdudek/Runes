// The Swift oracle of the corpus gate: the compiler's own index. The package of a pinned repository is built in the Swift image with `--enable-index-store`, and every edge of a Swift file is held to what the index says of its line. Run by `corpus:oracles` alone: the build takes minutes and needs Docker and the network.
//
// An edge is right when something the compiler refers to on that line is declared in the file Runes names. A line the index holds nothing of (a branch this platform does not compile, a file no built target holds) is not judged. Any other edge is wrong. `import M` names a module and not a file, so it is not judged here.
import { spawnSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const SWIFT_IMAGE = 'swift:6.4.4';
const DUMP = fileURLToPath(new URL('swift-index-dump.c', import.meta.url));
const EXCUSED = fileURLToPath(new URL('../corpus/swift-excused.json', import.meta.url));

/** The kinds of the index: `IndexSymbolKind` of indexstore.h. */
const EXTENSION = 9;
const WRITTEN_TYPES = new Set([5, 6, 7, 8, 11]);
/** The roles of an occurrence: declaration, definition, reference, implicit. */
const DECLARES = 3;
const REFERS = 4;
const IMPLICIT = 256;

const tail = (text, lines) => String(text ?? '').trim().split('\n').slice(-lines).join(' | ');

/** Builds the package of `repoDir` in the Swift image and writes the dump of its index; `{ dump, done }`, or `{ skipped }` with the reason when it cannot. `swift` is the manifest's entry: `build`, the arguments of `swift build`, and `apt`, the packages the build needs. */
export function swiftIndex(repoDir, swift) {
  const docker = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { encoding: 'utf8' });
  if (docker.error || docker.status !== 0) return { skipped: `docker is not available, so no ${SWIFT_IMAGE} (${docker.error?.message ?? tail(docker.stderr, 1)})` };
  const work = mkdtempSync(path.join(os.tmpdir(), 'runes-swift-'));
  const inside = ['run', '--rm', '--ulimit', 'core=0', '-v', `${work}:/w`];
  // What the container made belongs to root.
  const done = () => {
    spawnSync('docker', [...inside, SWIFT_IMAGE, 'find', '/w', '-mindepth', '1', '-delete']);
    rmSync(work, { recursive: true, force: true });
  };
  cpSync(repoDir, path.join(work, 'p'), { recursive: true, verbatimSymlinks: true });
  cpSync(DUMP, path.join(work, 'dump.c'));
  const script = [
    'set -e -o pipefail',
    'git config --global --add safe.directory "*"',
    'clang -I/usr/local/include -o /w/dump /w/dump.c /usr/lib/libIndexStore.so',
    ...((swift.apt ?? []).length > 0 ? [`apt-get update -qq >/dev/null && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ${swift.apt.join(' ')} >/dev/null`] : []),
    'cd /w/p',
    `swift build --build-system native --enable-index-store ${(swift.build ?? ['--build-tests']).join(' ')} > /w/build.log 2>&1 || { grep -m 20 "error:" /w/build.log; tail -n 20 /w/build.log; exit 3; }`,
    '/w/dump "$(find .build -path "*index/store" -type d | head -n 1)" /w/p/ | awk -F"\\t" \'$1 !~ /^\\.build\\//\' | LC_ALL=C sort -u -T /w > /w/index.tsv',
  ].join('\n');
  const run = spawnSync('docker', [...inside, SWIFT_IMAGE, 'bash', '-c', script], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const dump = path.join(work, 'index.tsv');
  if (run.error || run.status !== 0 || !existsSync(dump)) {
    done();
    return { skipped: `the build in ${SWIFT_IMAGE} failed: ${run.error?.message ?? tail(run.stdout + run.stderr, 25)}` };
  }
  return { dump, done };
}

/** The dump as `{ lines, declared, refs }`: the lines of each file the index holds anything of, the files that declare each symbol, and what each line refers to. */
export async function readSwiftIndex(dump) {
  const lines = new Map();
  const declared = new Map();
  const refs = new Map();
  for await (const text of createInterface({ input: createReadStream(dump, 'utf8'), crlfDelay: Infinity })) {
    const [file, line, roles, kind, usr] = text.split('\t');
    if (usr === undefined) continue;
    let held = lines.get(file);
    if (held === undefined) lines.set(file, (held = new Set()));
    held.add(Number(line));
    if (Number(roles) & DECLARES && Number(kind) !== EXTENSION) {
      let files = declared.get(usr);
      if (files === undefined) declared.set(usr, (files = new Set()));
      files.add(file);
    }
    if (Number(roles) & REFERS) {
      const key = `${file}:${line}`;
      let at = refs.get(key);
      if (at === undefined) refs.set(key, (at = []));
      at.push({ usr, type: WRITTEN_TYPES.has(Number(kind)) && !(Number(roles) & IMPLICIT) });
    }
  }
  return { lines, declared, refs };
}

const lastName = (specifier) => specifier.split(/\.|::/).at(-1);

/** Holds the Swift edges of `references` to the index: what is right, wrong and not judged by `callForm`, the wrong ones each with its name, and the pairs of files. */
export function judgeSwift(index, references) {
  const byForm = new Map();
  const count = (form, what) => {
    let of = byForm.get(form);
    if (of === undefined) byForm.set(form, (of = { right: 0, wrong: 0, unjudged: 0 }));
    of[what]++;
  };
  const right = new Set();
  const wrong = new Map();
  const found = new Set();
  for (const r of references) {
    if (r.language !== 'swift' || r.resolved === undefined || r.resolved === r.from) continue;
    const [{ callForm, specifier }] = r.candidates;
    if (callForm === 'swift-module') continue;
    const at = index.refs.get(`${r.from}:${r.line}`) ?? [];
    const site = `${r.from}:${r.line}\t${r.resolved}`;
    if (at.some(({ usr }) => index.declared.get(usr)?.has(r.resolved))) {
      count(callForm, 'right');
      right.add(site);
      found.add(`${r.from}\t${r.resolved}`);
    } else if (!index.lines.get(r.from)?.has(r.line)) count(callForm, 'unjudged');
    else {
      count(callForm, 'wrong');
      wrong.set(`${site}\t${specifier}`, { from: r.from, line: r.line, to: r.resolved, specifier, name: lastName(specifier) });
    }
  }
  const pairs = new Set();
  for (const [key, at] of index.refs) {
    const from = key.slice(0, key.lastIndexOf(':'));
    for (const { usr, type } of at) {
      const files = type ? index.declared.get(usr) : undefined;
      if (files !== undefined && !files.has(from)) for (const to of files) pairs.add(`${from}\t${to}`);
    }
  }
  return { byForm, right: right.size, wrong: [...wrong.values()], pairs: [...pairs].filter((p) => found.has(p)).length, ofPairs: pairs.size };
}

/** The wrong edges the list excuses, by name, target and number, and the others as findings. A number that no longer holds is a finding too: the list must say what is true. */
export function excuseSwift(id, wrong, excused) {
  const findings = [];
  const entries = excused.filter((e) => e.repository === id);
  const taken = new Map(entries.map((e) => [e, []]));
  for (const w of wrong) {
    const entry = entries.find((e) => e.name === w.name && e.to === w.to);
    if (entry === undefined) findings.push({ oracle: 'swift', kind: 'false-edge', from: w.from, line: w.line, subject: w.specifier, runes: w.to, answer: 'the index names no declaration there' });
    else taken.get(entry).push(w);
  }
  for (const [e, sites] of taken) {
    if (sites.length !== e.count) findings.push({ oracle: 'swift', kind: 'mismatch', from: e.to, line: 0, subject: e.name, runes: `${sites.length} wrong edges`, answer: `the list excuses ${e.count}` });
  }
  return { findings, excused: [...taken.values()].reduce((n, sites) => n + sites.length, 0) };
}

export function readExcused(file = EXCUSED) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).excused : [];
}

export async function swiftOracle(repoDir, repo, result, findings, print) {
  if (!result.references.some((r) => r.language === 'swift')) return { checked: 0 };
  if (repo.swift === undefined) return { checked: 0 };
  const built = swiftIndex(repoDir, repo.swift);
  if (built.skipped !== undefined) return built;
  try {
    const judged = judgeSwift(await readSwiftIndex(built.dump), result.references);
    const excused = excuseSwift(repo.id, judged.wrong, readExcused());
    findings.push(...excused.findings);
    for (const [what, least, got] of [['right edges', repo.swift.right, judged.right], ['pairs of files', repo.swift.pairs, judged.pairs]]) {
      if (least !== undefined && got < least) findings.push({ oracle: 'swift', kind: 'recall-loss', from: repo.id, line: 0, subject: what, runes: String(got), answer: `at least ${least}` });
    }
    print(`    swift ${repo.id}: ${judged.right} right, ${judged.wrong.length} wrong (${excused.excused} excused), pairs of files that write a type's name ${judged.pairs} of ${judged.ofPairs}`);
    for (const [form, n] of [...judged.byForm].sort()) print(`    swift ${repo.id} ${form}: ${n.right} right, ${n.wrong} wrong, ${n.unjudged} not judged`);
    return { checked: [...judged.byForm.values()].reduce((sum, n) => sum + n.right + n.wrong, 0) };
  } finally {
    built.done();
  }
}
