// The Swift oracle of the corpus gate: the compiler's own index. The package of a pinned repository is built in the Swift image with `--enable-index-store`, and every edge of a Swift file is held to what the index says of its line. Run by `corpus:oracles` alone: the build takes minutes and needs Docker and the network.
//
// An edge is right when the file Runes names declares what the compiler refers to on that line by the name written, or, where no file declares that name (`Order.self`), something else on the line. A line the index holds nothing of (a branch this platform does not compile, a file no built target holds) is not judged. Any other edge is wrong. `import M` names a module and not a file, so it is not judged here.
import { spawnSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

export const SWIFT_IMAGE = 'swift:6.4.4';
/** `dump <index-store> <root/>`: every occurrence in every file under `<root>`, one line each: path, line, roles, kind, USR, name, apart by tabs. Built and run inside the Swift image, which holds indexstore.h and libIndexStore. */
const DUMP_C = String.raw`#include <indexstore/indexstore.h>
#include <stdio.h>
#include <string.h>

static indexstore_t store;
static const char *root;
static size_t rootlen;
struct file { char path[4096]; };

static bool occurrence(void *context, indexstore_occurrence_t found) {
  struct file *file = context;
  indexstore_symbol_t symbol = indexstore_occurrence_get_symbol(found);
  unsigned line, column;
  indexstore_occurrence_get_line_col(found, &line, &column);
  indexstore_string_ref_t usr = indexstore_symbol_get_usr(symbol), name = indexstore_symbol_get_name(symbol);
  printf("%s\t%u\t%llu\t%d\t%.*s\t%.*s\n", file->path, line, (unsigned long long)indexstore_occurrence_get_roles(found), (int)indexstore_symbol_get_kind(symbol), (int)usr.length, usr.data, (int)name.length, name.data);
  return true;
}

static bool dependency(void *context, indexstore_unit_dependency_t found) {
  struct file *file = context;
  if (indexstore_unit_dependency_get_kind(found) != INDEXSTORE_UNIT_DEPENDENCY_RECORD) return true;
  indexstore_string_ref_t path = indexstore_unit_dependency_get_filepath(found), name = indexstore_unit_dependency_get_name(found);
  if (path.length < rootlen || strncmp(path.data, root, rootlen)) return true;
  snprintf(file->path, sizeof file->path, "%.*s", (int)(path.length - rootlen), path.data + rootlen);
  char record[4096];
  snprintf(record, sizeof record, "%.*s", (int)name.length, name.data);
  indexstore_error_t error = 0;
  indexstore_record_reader_t reader = indexstore_record_reader_create(store, record, &error);
  if (!reader) return true;
  indexstore_record_reader_occurrences_apply_f(reader, file, occurrence);
  indexstore_record_reader_dispose(reader);
  return true;
}

static bool unit(void *context, indexstore_string_ref_t name) {
  (void)context;
  char unit_name[4096];
  snprintf(unit_name, sizeof unit_name, "%.*s", (int)name.length, name.data);
  indexstore_error_t error = 0;
  indexstore_unit_reader_t reader = indexstore_unit_reader_create(store, unit_name, &error);
  if (!reader) return true;
  struct file file;
  indexstore_unit_reader_dependencies_apply_f(reader, &file, dependency);
  indexstore_unit_reader_dispose(reader);
  return true;
}

int main(int count, char **args) {
  if (count != 3) return 2;
  indexstore_error_t error = 0;
  root = args[2];
  rootlen = strlen(root);
  store = indexstore_store_create(args[1], &error);
  if (!store) {
    fprintf(stderr, "%s\n", indexstore_error_get_description(error));
    return 1;
  }
  indexstore_store_units_apply_f(store, 0, 0, unit);
  return 0;
}
`;

/** Wrong edges that are known limits (docs/languages/swift.md, "Known limits"): by repository, the name written, the file Runes names, the number of edges and why. Another number, or a wrong edge that is not here, fails the run. */
export const SWIFT_EXCUSED = [
  { repository: 'swift-nio', name: 'cmsghdr', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 16, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'in_addr', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 1, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'in_port_t', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 2, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'msghdr', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 15, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'sockaddr', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 31, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'sockaddr_in', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 7, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'sockaddr_in6', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 7, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'sockaddr_storage', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 22, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'sockaddr_un', to: 'Sources/NIOPosix/BSDSocketAPIWindows.swift', count: 7, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'ssize_t', to: 'Sources/NIOPosix/Windows.swift', count: 18, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'off_t', to: 'Sources/NIOFS/Internal/System Calls/SystemPackage+Windows.swift', count: 2, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'pthread_key_t', to: 'Sources/NIOFS/Internal/System Calls/SystemPackage+Windows.swift', count: 1, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'timespec', to: 'Sources/NIOFS/Internal/System Calls/SystemPackage+Windows.swift', count: 4, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'off_t', to: 'Sources/_NIOFileSystem/Internal/System Calls/SystemPackage+Windows.swift', count: 2, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'pthread_key_t', to: 'Sources/_NIOFileSystem/Internal/System Calls/SystemPackage+Windows.swift', count: 1, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'timespec', to: 'Sources/_NIOFileSystem/Internal/System Calls/SystemPackage+Windows.swift', count: 4, reason: 'a type of the system, which a file for Windows declares in `#if os(Windows)`' },
  { repository: 'swift-nio', name: 'DirectoryFileHandle', to: 'Sources/NIOFS/FileHandle.swift', count: 3, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'DirectoryFileHandle', to: 'Sources/NIOFS/FileSystemProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadFileHandle', to: 'Sources/NIOFS/FileHandle.swift', count: 2, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadFileHandle', to: 'Sources/NIOFS/FileHandleProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadFileHandle', to: 'Sources/NIOFS/FileSystemProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadWriteFileHandle', to: 'Sources/NIOFS/FileHandle.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadWriteFileHandle', to: 'Sources/NIOFS/FileHandleProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadWriteFileHandle', to: 'Sources/NIOFS/FileSystemProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'WriteFileHandle', to: 'Sources/NIOFS/FileHandle.swift', count: 3, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'WriteFileHandle', to: 'Sources/NIOFS/FileHandleProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'WriteFileHandle', to: 'Sources/NIOFS/FileSystemProtocol.swift', count: 2, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'DirectoryFileHandle', to: 'Sources/_NIOFileSystem/FileHandle.swift', count: 3, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'DirectoryFileHandle', to: 'Sources/_NIOFileSystem/FileSystemProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadFileHandle', to: 'Sources/_NIOFileSystem/FileHandle.swift', count: 2, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadFileHandle', to: 'Sources/_NIOFileSystem/FileHandleProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadFileHandle', to: 'Sources/_NIOFileSystem/FileSystemProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadWriteFileHandle', to: 'Sources/_NIOFileSystem/FileHandle.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadWriteFileHandle', to: 'Sources/_NIOFileSystem/FileHandleProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'ReadWriteFileHandle', to: 'Sources/_NIOFileSystem/FileSystemProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'WriteFileHandle', to: 'Sources/_NIOFileSystem/FileHandle.swift', count: 3, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'WriteFileHandle', to: 'Sources/_NIOFileSystem/FileHandleProtocol.swift', count: 1, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'WriteFileHandle', to: 'Sources/_NIOFileSystem/FileSystemProtocol.swift', count: 2, reason: 'an alias the compiler writes itself for an associated type' },
  { repository: 'swift-nio', name: 'Stat', to: 'Sources/NIOFS/Internal/System Calls/CInterop.swift', count: 2, reason: 'an alias the compiler writes itself for an associated type' },
];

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
  writeFileSync(path.join(work, 'dump.c'), DUMP_C);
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
    const [file, line, roles, kind, usr, name] = text.split('\t');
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
      at.push({ usr, name: (name ?? '').replace(/\(.*$/, '').replace(/^\w+:/, ''), type: WRITTEN_TYPES.has(Number(kind)) && !(Number(roles) & IMPLICIT) });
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
  const wrong = new Map();
  const found = new Set();
  for (const r of references) {
    if (r.language !== 'swift' || r.resolved === undefined || r.resolved === r.from) continue;
    const [{ callForm, specifier }] = r.candidates;
    if (callForm === 'swift-module') continue;
    const at = index.refs.get(`${r.from}:${r.line}`) ?? [];
    const site = `${r.from}:${r.line}\t${r.resolved}`;
    const name = lastName(specifier);
    // A line that names `Order` holds a declaration of its file also where `Order.total` stands in another one, so what the index says of the name itself decides. An initializer is the type's own.
    const named = name === 'init' ? [] : at.filter((a) => a.name === name && index.declared.has(a.usr));
    if ((named.length > 0 ? named : at).some(({ usr }) => index.declared.get(usr)?.has(r.resolved))) {
      count(callForm, 'right');
      found.add(`${r.from}\t${r.resolved}`);
    } else if (!index.lines.get(r.from)?.has(r.line)) count(callForm, 'unjudged');
    else {
      count(callForm, 'wrong');
      wrong.set(`${site}\t${specifier}`, { from: r.from, line: r.line, to: r.resolved, specifier, name });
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
  // Right edges as uses, one for each name a line writes.
  return { byForm, right: [...byForm.values()].reduce((sum, n) => sum + n.right, 0), wrong: [...wrong.values()], pairs: [...pairs].filter((p) => found.has(p)).length, ofPairs: pairs.size };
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

export async function swiftOracle(repoDir, repo, result, findings, print) {
  if (!result.references.some((r) => r.language === 'swift')) return { checked: 0 };
  if (repo.swift === undefined) return { checked: 0 };
  const built = swiftIndex(repoDir, repo.swift);
  if (built.skipped !== undefined) return built;
  try {
    const judged = judgeSwift(await readSwiftIndex(built.dump), result.references);
    const checked = judged.right + judged.wrong.length;
    if (checked === 0) return { skipped: `the index of ${SWIFT_IMAGE} says nothing of any edge of ${repo.id}` };
    const excused = excuseSwift(repo.id, judged.wrong, SWIFT_EXCUSED);
    findings.push(...excused.findings);
    for (const [what, least, got] of [['right edges', repo.swift.right, judged.right], ['pairs of files', repo.swift.pairs, judged.pairs]]) {
      if (least !== undefined && got < least) findings.push({ oracle: 'swift', kind: 'recall-loss', from: repo.id, line: 0, subject: what, runes: String(got), answer: `at least ${least}` });
    }
    print(`    swift ${repo.id}: ${judged.right} right, ${judged.wrong.length} wrong (${excused.excused} excused), ${[...judged.byForm.values()].reduce((sum, n) => sum + n.unjudged, 0)} not judged, pairs of files that write a type's name ${judged.pairs} of ${judged.ofPairs}`);
    for (const [form, n] of [...judged.byForm].sort()) print(`    swift ${repo.id} ${form}: ${n.right} right, ${n.wrong} wrong, ${n.unjudged} not judged`);
    return { checked: [...judged.byForm.values()].reduce((sum, n) => sum + n.right + n.wrong, 0) };
  } finally {
    built.done();
  }
}
