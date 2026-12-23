import type { Node } from 'web-tree-sitter';
import { pathFrom, type ShellPath, type ShellValue } from './shell-path.mjs';
import type { ShellCommand, ShellWord } from './shell.mjs';

/**
 * "What is a use" of docs/languages/shell.md for the commands themselves: `source` and `.`, a script or a program named by its path, shells and interpreters, and the words that run another command.
 */

/** What one command reads or runs: the path it names. */
export interface ShellRun {
  readonly word: ShellWord;
  readonly path: ShellPath;
}

/** The command that runs once the words in front of it are taken off. */
export interface ShellCall {
  /** The word that names it; undefined where the words in front name no command. */
  readonly name: ShellWord | undefined;
  readonly args: readonly ShellWord[];
  /** Whether the shell itself runs it, so that `source`, `.` or `load` of the shell can stand there. */
  readonly inShell: boolean;
  /** The words taken off. */
  readonly behind: ReadonlySet<string>;
}

/** The text of a word as the shell looks a command up: quotes and backslashes aside. */
export const unquoted = (text: string): string => text.replace(/["'\\\r]/g, '');

/** The name a word writes, for the words Runes knows: a program of the machine by its full path counts by its last part. */
function known(word: ShellWord): string | undefined {
  const text = unquoted(word.text);
  if (!text.includes('/')) return text;
  return text.startsWith('/') || text.startsWith('~') ? text.slice(text.lastIndexOf('/') + 1) : undefined;
}

/** The options of a word that runs another command. */
interface Options {
  /** Short options that stand alone, and those that take a value, attached or the next word. */
  readonly flags: string;
  readonly values: string;
  /** Short options whose value can only be attached. */
  readonly attached?: string;
  readonly longFlags?: readonly string[];
  readonly longValues?: readonly string[];
  /** Long options whose value can only stand behind `=`. */
  readonly longOptional?: readonly string[];
  /** A word that is an option of its own kind: `-10` of nice, `-127` of run. */
  readonly other?: RegExp;
}

/** The place of the first word that is no option, or undefined where an option says that no command runs, where the last option still waits for its value, or where nobody can say: any option the table does not name. */
function afterOptions(args: readonly ShellWord[], from: number, options: Options): number | undefined {
  let i = from;
  while (i < args.length) {
    const text = unquoted(args[i]!.text);
    if (text === '--') return i + 1;
    if (options.other?.test(text) === true) i++;
    else if (text.startsWith('--')) {
      const eq = text.indexOf('=');
      const name = text.slice(2, eq < 0 ? text.length : eq);
      if (options.longValues?.includes(name) === true) i += eq < 0 ? 2 : 1;
      else if (options.longOptional?.includes(name) === true || (eq < 0 && options.longFlags?.includes(name) === true)) i++;
      else return undefined;
    } else if (text.length > 1 && text.startsWith('-')) {
      let step = 1;
      for (let k = 1; k < text.length; k++) {
        const letter = text[k]!;
        if (options.values.includes(letter)) {
          if (k === text.length - 1) step = 2;
          break;
        }
        if (options.attached?.includes(letter) === true) break;
        if (!options.flags.includes(letter)) return undefined;
      }
      i += step;
    } else return i;
  }
  return i > args.length ? undefined : i;
}

const OPTIONS: Readonly<Record<string, Options>> = {
  builtin: { flags: '', values: '' },
  command: { flags: 'p', values: '' },
  exec: { flags: 'cl', values: 'a' },
  // `-i`, `-D` and `-R` move the folder, `-h host` runs on another machine, `-e`, `-l`, `-v`, `-V` and `-K` run nothing, and `-U` is refused without `-l`.
  sudo: {
    flags: 'AbBEHkNnPSs',
    values: 'CgprtTu',
    longFlags: ['askpass', 'background', 'bell', 'set-home', 'reset-timestamp', 'no-update', 'non-interactive', 'preserve-groups', 'stdin', 'shell'],
    longValues: ['close-from', 'group', 'prompt', 'role', 'type', 'command-timeout', 'user'],
    longOptional: ['preserve-env'],
  },
  // `-C` moves the folder, `-S` holds the command in a string, and `-0` is refused with a command.
  env: {
    flags: 'iv',
    values: 'ua',
    longFlags: ['ignore-environment', 'debug', 'list-signal-handling'],
    longValues: ['unset', 'argv0'],
    longOptional: ['block-signal', 'default-signal', 'ignore-signal'],
    other: /^-$/,
  },
  time: { flags: 'pavq', values: 'of', longFlags: ['portability', 'append', 'verbose', 'quiet'], longValues: ['output', 'format'] },
  timeout: { flags: 'fpv', values: 'ks', longFlags: ['foreground', 'preserve-status', 'verbose'], longValues: ['kill-after', 'signal'] },
  nohup: { flags: '', values: '' },
  nice: { flags: '', values: 'n', longValues: ['adjustment'], other: /^-[-+]?\d+$/ },
  xargs: {
    flags: '0oprtx',
    values: 'adEILnPs',
    attached: 'eil',
    longFlags: ['null', 'open-tty', 'interactive', 'no-run-if-empty', 'show-limits', 'verbose', 'exit'],
    longValues: ['arg-file', 'delimiter', 'max-args', 'max-procs', 'max-chars', 'process-slot-var'],
    longOptional: ['eof', 'replace', 'max-lines'],
  },
  run: { flags: '', values: '', longFlags: ['keep-empty-lines', 'separate-stderr'], other: /^(?:!|-\d+)$/ },
};

/** Words behind which the shell still finds its own functions and builtins. `time` is not one: the keyword is no command in the tree, and what is left is the program. */
const STAY_IN_SHELL = new Set(['builtin', 'command', 'run']);

/** `NAME=value` before the command of `sudo` and `env`: a word with `=` outside its expansions. */
const assignsName = (word: ShellWord): boolean => unquoted(word.text).replace(/\$\{[^}]*\}|\$\([^)]*\)|`[^`]*`/g, '$').includes('=');

/** The string `xargs` puts each line in: an argument that holds it is not the name of a file. The command's own name is not filled in. */
function replaced(args: readonly ShellWord[], end: number): string {
  for (let i = 0; i < end; i++) {
    const text = unquoted(args[i]!.text);
    const short = /^-[0oprtx]*([Ii])(.*)$/.exec(text);
    if (short !== null) return short[2]! || (short[1] === 'i' ? '{}' : unquoted(args[i + 1]?.text ?? ''));
    if (text === '--replace') return '{}';
    if (text.startsWith('--replace=')) return text.slice('--replace='.length) || '{}';
  }
  return '';
}

const computed = (word: ShellWord): ShellWord => ({ ...word, value: { base: 'nothing', up: 0, text: '' } });

/** Takes the words that run another command off the front. `bats` says that `run` is one of them. A function of the file goes before a program or a builtin of its name, unless `builtin`, `command` or another program looks the name up: such a call names no command. */
export function calledBy({ words, functions }: ShellCommand, bats: boolean): ShellCall {
  let at = 0;
  let inShell = true;
  let fill = '';
  const behind = new Set<string>();
  const none: ShellCall = { name: undefined, args: [], inShell: false, behind };
  for (;;) {
    const word = words[at];
    if (word === undefined) return none;
    if (inShell && !behind.has('builtin') && !behind.has('command') && functions.has(unquoted(word.text))) return none;
    const name = known(word);
    const options = name !== undefined && Object.hasOwn(OPTIONS, name) && (name !== 'run' || bats) ? OPTIONS[name] : undefined;
    if (options === undefined) {
      const fills = (w: ShellWord): ShellWord => (fill !== '' && w.text.includes(fill) ? computed(w) : w);
      return { name: word, args: words.slice(at + 1).map(fills), inShell, behind };
    }
    behind.add(name!);
    inShell &&= STAY_IN_SHELL.has(name!);
    let next = afterOptions(words, at + 1, options);
    if (next === undefined) return none;
    // sudo reads `--` as the end of its assignments too.
    if (name === 'env' || (name === 'sudo' && unquoted(words[next - 1]!.text) !== '--')) while (next < words.length && assignsName(words[next]!)) next++;
    // The duration.
    if (name === 'timeout') next++;
    if (name === 'xargs') fill = replaced(words.slice(at + 1), next - at - 1);
    at = next;
  }
}

/** The nodes whose text is not written into the word as it stands. */
const EXPANSIONS = new Set(['command_substitution', 'expansion', 'arithmetic_expansion']);

const SLASH = 1;
const BREAK = 2;

/** What `writtenIn` found, by tree and node: each word of a nest of `<( … )` holds all the words inside it. */
const found = new WeakMap<Node['tree'], Map<number, number>>();

/** Whether what the word writes outside its expansions holds a `/` or a line break. */
function writtenIn(word: Node): number {
  let known = found.get(word.tree);
  if (known === undefined) found.set(word.tree, (known = new Map()));
  const stack: { node: Node; inside?: Node[] }[] = [{ node: word }];
  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    const { node, inside } = top;
    if (inside !== undefined) {
      stack.pop();
      let out = 0;
      for (const child of inside) out |= known.get(child.id)!;
      known.set(node.id, out);
    } else if (known.has(node.id)) stack.pop();
    else if (EXPANSIONS.has(node.type)) {
      known.set(node.id, 0);
      stack.pop();
    } else if (node.childCount === 0) {
      known.set(node.id, (node.text.includes('/') ? SLASH : 0) | (node.text.includes('\n') ? BREAK : 0));
      stack.pop();
    } else {
      const children: Node[] = [];
      const cursor = node.walk();
      if (cursor.gotoFirstChild()) {
        do children.push(cursor.currentNode);
        while (cursor.gotoNextSibling());
      }
      cursor.delete();
      top.inside = children;
      for (const child of children) stack.push({ node: child });
    }
  }
  return known.get(word.id)!;
}

/** The file a command word names as a script or a program to run, when it is a path of the project at all. */
function runByPath(word: ShellWord, folder: ShellValue): ShellRun | undefined {
  const { base, text } = word.value;
  // zsh gives `$0` a value so, `0="…"`, and the grammar reads a command.
  if (/^\d+=/.test(word.text)) return undefined;
  // By its name alone the shell looks in PATH, by a full path it is a program of the machine, and a word that is only a variable is a program most of the time.
  if (base === 'home') return undefined;
  const written = writtenIn(word.node);
  // Where the grammar loses a quote, one word holds the lines up to the next.
  if (written & BREAK) return undefined;
  if (base === 'nothing') return written & SLASH ? { word, path: pathFrom(folder, word.value, word.text) } : undefined;
  if (!text.includes('/') || (base === 'text' && text.startsWith('/')) || /(?:^|\/)\.{0,2}$/.test(text)) return undefined;
  return { word, path: pathFrom(folder, word.value, word.text) };
}

const SHELLS = new Set(['bash', 'sh', 'dash', 'ash', 'ksh', 'mksh', 'zsh']);
const SHELL_LONG = new Set(['debug', 'debugger', 'login', 'noediting', 'noprofile', 'norc', 'posix', 'restricted', 'verbose', 'xtrace']);

/** The script a shell is told to run: the first argument that is no option. `-c` holds code in a string, `-s` reads the script from the input. */
function shellScript(args: readonly ShellWord[]): ShellWord | undefined {
  let i = 0;
  while (i < args.length) {
    const text = unquoted(args[i]!.text);
    if (text === '--' || text === '-') return args[i + 1];
    if (text.startsWith('--')) {
      const name = text.slice(2);
      if (name === 'rcfile' || name === 'init-file') i += 2;
      else if (SHELL_LONG.has(name)) i++;
      else return undefined;
    } else if (text.startsWith('-') || text.startsWith('+')) {
      if (/[cs]/.test(text)) return undefined;
      i += 1 + (text.match(/[oO]/g)?.length ?? 0);
    } else return args[i];
  }
  return undefined;
}

interface Interpreter {
  /** The endings of a file of its language. */
  readonly endings: RegExp;
  /** Options that take the code from elsewhere, or run none. */
  readonly code: RegExp;
  /** Options that take the next word. */
  readonly values: ReadonlySet<string>;
}

const PYTHON: Interpreter = { endings: /\.py$/i, code: /^(?:-[bBdEiIOPqsSuvx]*[cmhV?]|--help|--version)/, values: new Set(['-W', '-X', '--check-hash-based-pycs']) };
const NODE: Interpreter = {
  endings: /\.(?:js|mjs|cjs|jsx|ts|mts|cts)$/i,
  code: /^(?:-e|-p|-pe|-h|-v|--eval|--print|--run|--help|--version)(?:=|$)/,
  values: new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '--env-file', '--env-file-if-exists', '--disable-warning', '--dns-result-order', '--icu-data-dir', '--redirect-warnings', '--unhandled-rejections', '--test-concurrency', '--test-global-setup', '--title', '--input-type', '--test-reporter', '--test-reporter-destination', '--test-name-pattern', '--watch-path', '--inspect-port']),
};

const interpreterOf = (name: string): Interpreter | undefined => (/^python(?:\d(?:\.\d+)?)?$/.test(name) ? PYTHON : name === 'node' ? NODE : undefined);

/** The program an interpreter is told to run: the first argument that is no option, when it ends as a file of its language does. */
function program(args: readonly ShellWord[], of: Interpreter): ShellWord | undefined {
  for (let i = 0; i < args.length; i++) {
    const text = unquoted(args[i]!.text);
    if (of.code.test(text)) return undefined;
    if (of.values.has(text)) i++;
    else if (!text.startsWith('-') || text === '-') return of.endings.test(args[i]!.value.text || text) ? args[i] : undefined;
  }
  return undefined;
}

/** A word that stands for no file: what another program prints, read through `<( … )`. */
const isProcess = (word: ShellWord): boolean => /^[<>]\(/.test(word.text);

/** What the command reads or runs. */
export function commandUse(command: ShellCommand, bats: boolean): ShellRun | undefined {
  const { name, args, inShell } = calledBy(command, bats);
  if (name === undefined) return undefined;
  const run = (word: ShellWord | undefined): ShellRun | undefined => (word === undefined || isProcess(word) ? undefined : { word, path: pathFrom(command.folder, word.value, word.text) });
  const called = known(name);
  if (called === 'source' || called === '.') {
    if (!inShell) return undefined;
    const first = args[0]?.text === '--' ? 1 : 0;
    const option = args[first]?.text ?? '';
    // `-p` looks the file up in a list of folders that the script gives.
    if (first === 0 && option === '-p') {
      const file = args[2];
      return file === undefined ? undefined : { word: file, path: { specifier: file.text, callForm: 'computed' } };
    }
    return first === 0 && /^-./.test(option) ? undefined : run(args[first]);
  }
  if (called !== undefined && SHELLS.has(called)) return run(shellScript(args));
  const interpreter = called === undefined ? undefined : interpreterOf(called);
  if (interpreter !== undefined) return run(program(args, interpreter));
  return runByPath(name, command.folder);
}
