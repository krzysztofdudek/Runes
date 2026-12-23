// What must not leave this computer in a public commit: a name from a list kept outside the repository, a path of somebody's home folder, a secret. scripts/github.mjs asks before it pushes a commit or starts a run on it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/** Where the list of names is read from: one list for every repository of its owner. The repository says where it is and never what it holds. */
export const namesFile = (env = process.env) => env.RUNES_PRIVATE_NAMES || path.join(homedir(), '.config', 'private-names');

/** The names of the list, one on a line; an empty line and one that starts with # say nothing. Undefined when there is no list. */
export function readNames(file) {
  if (!existsSync(file)) return undefined;
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
}

// The users of a home folder that examples are written with, and the one of GitHub's machines.
const NOBODY = 'runner|user|username|you|name|someone|alice|bob|x|o';
// A path begins at a word's start, after `file://`, after a mounted disk (`/mnt/c`) or right behind an option (`-I/home/…`); an address of a site has the same words after its host.
const HOME = new RegExp(`(?:(?<![\\w.@}/-])|(?<=file://)|(?<=/mnt/\\w{1,20})|(?<=(?<![\\w-])-[A-Za-z]))(?:/(?:home|Users)|[A-Za-z]:\\\\{1,2}Users)[/\\\\]{1,2}(?!(?:${NOBODY})(?![\\w-]|\\.\\w))\\w[\\w.-]*`, 'i');
const SECRETS = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['a token of GitHub', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['a token of npm', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['a key of a model provider', /\bsk-[A-Za-z0-9_-]{24,}/],
  ['a key of AWS', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['a key of Google', /\bAIza[A-Za-z0-9_-]{35}\b/],
  ['a token of Slack', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['a password in an address', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@'"`$<{]+:[^\s/@'"`$<{]+@[\w.-]+/i],
  ['a password', /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token)["']?\s*[:=]\s*["'][^"'\s$<{]{12,}["']/i],
];

// A name counts as a word of its own, because many names are short or stand in longer words. A letter or a digit beside it makes a longer word, also behind a hyphen or an underscore (`<name>-solutions` is somebody else); a dot, a slash or a space ends it, so an address and a file name are found. The parts of a name of several words may be joined by any of these signs or by none.
const LETTER = '[\\p{L}\\p{N}]';
const forms = new Map();
const formOf = (name) => {
  if (!forms.has(name)) {
    const parts = name.normalize('NFC').split(/[\s._-]+/).filter((p) => p !== '').map((p) => p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'));
    forms.set(name, new RegExp(`(?<!${LETTER}[-_]*)${parts.join('[\\s._-]*')}(?![-_]*${LETTER})`, 'iu'));
  }
  return forms.get(name);
};

/** Why one line must stay here, or undefined. */
export function privateIn(text, names) {
  // One letter with its accent can be written in two ways that look the same.
  const line = text.normalize('NFC');
  const name = names.find((n) => formOf(n).test(line));
  if (name !== undefined) return `the name '${name}' of the list`;
  const home = HOME.exec(line);
  if (home !== null) return `a path of a home folder, ${home[0]}`;
  return SECRETS.find(([, form]) => form.test(line))?.[0];
}

/** Everything the commits of `range` would make public that must not be, each as a line for a person: their branch, their authors, their messages, the names of their files and the lines each of them adds, also those a later one takes away. */
export function privateLines(root, branch, range, names) {
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'core.quotePath=false', '-c', 'log.showSignature=false', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 30 });
    if (r.status !== 0) throw new Error(`git ${args[0]}: ${(r.stderr || r.error?.message || '').trim()}`);
    return r.stdout;
  };
  const found = [];
  const look = (where, line) => {
    const why = privateIn(line, names);
    if (why !== undefined) found.push(`${where}: ${why}`);
  };
  look('the name of the branch', branch);
  for (const record of git('log', '--format=%x00%h%n%an <%ae>%n%cn <%ce>%n%B', ...range).split('\0').slice(1)) {
    const [commit, author, committer, ...message] = record.split('\n');
    look(`${commit}, its author`, author);
    look(`${commit}, its committer`, committer);
    message.forEach((line, i) => { look(`${commit}, line ${i + 1} of its message`, line); });
  }
  let commit = '';
  let file = '';
  let line = 0;
  // A merge shows the lines that are in none of its parents, so what a conflict was solved with is read too.
  for (const text of git('log', '-p', '--cc', '--unified=0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', '--text', '--format=%x00%h', ...range).split('\n')) {
    if (text.startsWith('\0')) commit = text.slice(1);
    else if (text.startsWith('diff --')) {
      const names = text.replace(/^diff --\w+ /, '');
      // Without renames both names are one: `a/<name> b/<name>`.
      const half = (names.length - 5) / 2;
      file = names === `a/${names.slice(2, 2 + half)} b/${names.slice(2, 2 + half)}` ? names.slice(2, 2 + half) : names;
    } else if (text.startsWith('+++ ')) {
      if (text === '+++ /dev/null') continue;
      file = text.slice(4).replace(/^b\//, '').replace(/\t$/, '');
      look(`${commit}, the name of ${file}`, file);
    } else if (text.startsWith('new file mode')) {
      // An empty file has a name and no line.
      look(`${commit}, the name of ${file}`, file);
    } else if (text.startsWith('@@')) line = Number(/\+(\d+)(?:,\d+)? @@/.exec(text)?.[1] ?? 0);
    else if (/^(?:\+|[ +]\+)/.test(text)) {
      // A packed or a binary file, or text in UTF-16: a name inside it would not be found.
      if (text.includes('\0')) found.push(`${commit}, ${file}: bytes that are no text, so nobody can say what they hold`);
      look(`${commit}, ${file}:${line++}`, text.replace(/^[ +]*\+/, ''));
    }
  }
  return [...new Set(found)];
}
