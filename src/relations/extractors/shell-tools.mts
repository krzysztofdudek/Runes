import type { Node } from 'web-tree-sitter';
import { calledBy, unquoted, type ShellRun } from './shell-command.mjs';
import { pathFrom, SCRIPT_FOLDER, shellValue, type ShellPath } from './shell-path.mjs';
import type { ShellCommand, ShellWord } from './shell.mjs';

/**
 * The forms that belong to tools and not to the shell: ShellCheck's `source=` line, `load` of bats and `install=` of a PKGBUILD.
 */

/** A `source=` of ShellCheck and the stretch of the file its command covers. */
interface Directive {
  readonly start: number;
  readonly end: number;
  readonly source: string;
}

const SHELLCHECK = /^#\s*shellcheck\s/;
const SOURCE = /\ssource=(?:"([^"]*)"|'([^']*)'|(\S+))/;

/** A comment up to the `#` of a remark on its last line. `/\s#.*$/` reads the rest of the line again from each `#` of it when a carriage return follows. */
function withoutRemark(comment: string): string {
  let line = comment.length;
  while (line > 0 && !'\n\r\u2028\u2029'.includes(comment[line - 1]!)) line--;
  const from = Math.max(0, line - 1);
  const at = comment.slice(from).search(/\s#/);
  return at < 0 ? comment : comment.slice(0, from + at);
}

/** Every `source=` line with the command directly below it, in one pass over the tree. Comment lines of a block count as one. */
function directivesIn(root: Node, content: string): Directive[] {
  const out: Directive[] = [];
  if (!content.includes('shellcheck')) return out;
  let pending: { source: string; row: number } | undefined;
  const cursor = root.walk();
  let depth = 0;
  for (;;) {
    const start = cursor.startIndex;
    const row = cursor.startPosition.row;
    if (cursor.nodeType !== 'comment') {
      // The first thing below the line: the command around everything else on its row.
      if (pending !== undefined && row === pending.row + 1) out.push({ start, end: cursor.endIndex, source: pending.source });
      pending = undefined;
    } else if (/^[ \t\uFEFF]*$/.test(content.slice(content.lastIndexOf('\n', start - 1) + 1, start))) {
      if (pending !== undefined && row !== pending.row + 1) pending = undefined;
      // A second `#` begins a remark.
      const text = withoutRemark(cursor.nodeText);
      const found = SHELLCHECK.test(text) ? SOURCE.exec(text) : null;
      const source = found === null ? undefined : (found[1] ?? found[2] ?? found[3]!);
      // `/dev/null` speaks to ShellCheck alone.
      if (source !== undefined && source !== '' && source !== '/dev/null') pending = { source, row };
      else if (pending !== undefined) pending.row = row;
    }
    if (cursor.gotoFirstChild()) {
      depth++;
      continue;
    }
    while (depth > 0 && !cursor.gotoNextSibling()) {
      cursor.gotoParent();
      depth--;
    }
    if (depth === 0) break;
  }
  cursor.delete();
  return out;
}

/** The `source=` in force at a place of the file: that of the innermost command below such a line. The stretches, in the order of their starts, are nested or apart. */
export function sourceLines(root: Node, content: string): (at: number) => string | undefined {
  const directives = directivesIn(root, content);
  const outer: number[] = [];
  const open: number[] = [];
  for (let i = 0; i < directives.length; i++) {
    while (open.length > 0 && directives[open.at(-1)!]!.end <= directives[i]!.start) open.pop();
    outer.push(open.at(-1) ?? -1);
    open.push(i);
  }
  return (at) => {
    let lo = 0;
    let hi = directives.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (directives[mid]!.start <= at) lo = mid + 1;
      else hi = mid;
    }
    let i = lo - 1;
    while (i >= 0 && directives[i]!.end <= at) i = outer[i]!;
    return directives[i]?.source;
  };
}

/** The path a `source=` line names, counted from the folder the shell stands in. */
export function sourcePath(command: ShellCommand, source: string): ShellPath {
  return pathFrom(command.folder, shellValue('text', source), source);
}

/** Whether a command with a use is `source` or `.`. */
export function isSource(command: ShellCommand, bats: boolean): boolean {
  const { name } = calledBy(command, bats);
  const text = name === undefined ? '' : unquoted(name.text);
  return text === 'source' || text === '.';
}

/** `load x` of bats: the word, and its two readings, `x.bash` and then `x`. */
export function loadUse(command: ShellCommand, bats: boolean): { word: ShellWord; paths: readonly ShellPath[] } | undefined {
  const { name, args, behind } = calledBy(command, bats);
  const word = args[0];
  // `load` is a function of bats: `builtin` and `command` pass it by, and another program cannot call it.
  if (word === undefined || name === undefined || unquoted(name.text) !== 'load' || [...behind].some((b) => b !== 'run')) return undefined;
  const plain = pathFrom(command.testFolder, word.value, word.text);
  if (plain.callForm === 'computed' || plain.specifier.endsWith('/')) return { word, paths: [plain] };
  return { word, paths: [{ specifier: `${plain.specifier}.bash`, callForm: plain.callForm }, plain] };
}

/** `install=x` of a PKGBUILD: the script of the package, beside the PKGBUILD. */
export function installUses(command: ShellCommand): ShellRun[] {
  if (command.words.length > 0) return [];
  return command.assignments
    .filter((a) => a.name === 'install' && a.word.text !== '' && !a.word.text.startsWith('('))
    .map(({ word }) => ({ word, path: pathFrom(SCRIPT_FOLDER, word.value, word.text) }));
}
