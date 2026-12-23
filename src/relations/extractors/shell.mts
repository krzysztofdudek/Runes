import path from 'node:path';
import type { Node } from 'web-tree-sitter';
import { commandUse } from './shell-command.mjs';
import { installUses, isSource, loadUse, sourceLines, sourcePath } from './shell-tools.mjs';
import type { DependencyExtractor, DetectedDep, ParsedFile, TargetHint } from './types.mjs';
import { lineReader } from './lines.mjs';
import { absolute, dirnameOf, folderAfter, NOTHING, SCRIPT_FOLDER, shellValue, UNKNOWN, wordValue, type ShellPath, type ShellValue, type WordContext } from './shell-path.mjs';

/**
 * A walk of a script in the order it runs, keeping the values of its variables and the current folder, and handing out every command it meets. What a command uses is not decided here.
 */

/** One word of a command: the text as written, what it is worth where the command runs, and the line it starts on. */
export interface ShellWord {
  readonly node: Node;
  readonly text: string;
  readonly value: ShellValue;
  readonly line: number;
}

export interface ShellAssignment {
  readonly name: string;
  readonly word: ShellWord;
}

export interface ShellCommand {
  readonly node: Node;
  /** The name first, then the arguments. A command that only assigns has none. */
  readonly words: readonly ShellWord[];
  readonly assignments: readonly ShellAssignment[];
  /** The folder the shell stands in when it runs the command. */
  readonly folder: ShellValue;
  /** The folder bats counts `load` from: the script's in a `.bats` file and in `setup_suite.bash`, unknown anywhere else. */
  readonly testFolder: ShellValue;
  /** The names of the functions the file defines. */
  readonly functions: ReadonlySet<string>;
}

export interface ShellScript {
  readonly path: string;
  readonly content: string;
  readonly language: string;
}

interface Child {
  readonly node: Node;
  readonly field: string | null;
}

/** The children of a node, from a cursor: `child(i)` counts from the first child on every call. */
function children(node: Node): Child[] {
  const out: Child[] = [];
  const cursor = node.walk();
  if (cursor.gotoFirstChild()) {
    do out.push({ node: cursor.currentNode, field: cursor.currentFieldName });
    while (cursor.gotoNextSibling());
  }
  cursor.delete();
  return out;
}

const SUBSTITUTIONS = new Set(['command_substitution', 'process_substitution']);

/** The substitutions in these nodes that stand in no other one, in document order. */
function substitutionsIn(nodes: readonly Node[]): Node[] {
  const out: Node[] = [];
  for (const root of nodes) {
    const cursor = root.walk();
    let depth = 0;
    for (;;) {
      const node = cursor.currentNode;
      const hit = SUBSTITUTIONS.has(node.type);
      if (hit) out.push(node);
      if (!hit && cursor.gotoFirstChild()) {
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
  }
  return out;
}

/** The word without the `\r` of a Windows line end. */
const written = (node: Node): string => node.text.replace(/\r+$/, '');

/** The name of a command as the shell looks it up: quotes and backslashes aside. */
const bare = (text: string): string => text.replace(/["'\\\r]/g, '');

const MOVES = new Set(['cd', 'pushd', 'popd']);
const LOOPS = new Set(['for_statement', 'c_style_for_statement', 'while_statement']);
/** Commands after which `&&` is certain ("A test is every command before `&&` but …"). */
const SURE = new Set(['cd', 'pushd', 'popd', 'mkdir', 'pwd', 'export', 'source', '.', 'echo', 'printf', 'true', ':']);
const KEYWORDS = new Set(['then', 'else', 'elif', 'fi', 'do', 'done', 'esac']);
const LEAVES = new Set(['exit', 'return', 'continue', 'break']);
/** The names under which the events of the folder and of the stack of `pushd` are kept; no variable has them. */
const FOLDER = ' folder';
const DIRS = ' dirs';
const ASSIGNS_IN_ARITHMETIC = /([A-Za-z_]\w*)\s*(?:\[[^\]]*\]\s*)?(?:\+\+|--|(?:[-+*/%&|^]|<<|>>)?=(?!=))|(?:\+\+|--)\s*([A-Za-z_]\w*)/g;
const ASSIGNS_IN_EXPANSION = /^\$\{([A-Za-z_]\w*):?=/;
const MOVES_IN_CODE = /(?:^|[^\w.-])(?:cd|pushd|popd)(?![\w.-])/;
const ASSIGNS_IN_CODE = /(?:^|[^\w$])([A-Za-z_]\w*)\+?=/g;

/** A function at the start of a line, for a file the grammar reads with errors: zsh ends one with `{ : }`, and the tree then holds no function. */
const FUNCTION_LINE = /^[ \t]*(?:function[ \t]+([^\s(){}]+)|([^\s(){}]+)[ \t]*\([ \t]*\))/gm;

/** Whether the words up to this one are `for f`, given whether those before it were. */
const namesLoop = (part: Node, before: boolean): boolean => part.type === 'for' || (before && part.type === 'word');

const nameOf = (command: Node): Node | null => command.childForFieldName('name');

/** A command's name past `builtin` and `command`, and the arguments behind it, as written. */
function invoked(command: Node, args: readonly Node[]): { name: string; args: readonly Node[] } {
  const name = nameOf(command);
  let word = name === null ? '' : bare(name.text);
  let i = 0;
  while ((word === 'builtin' || word === 'command') && i < args.length) word = bare(args[i++]!.text);
  return { name: word, args: args.slice(i) };
}

interface Events {
  /** Where each name is given a value, in document order. */
  readonly at: Map<string, number[]>;
  /** Names whose value nobody can follow anywhere in the file. */
  readonly lost: Set<string>;
  /** How often a name is given a value outside functions and tests. */
  readonly top: Map<string, number>;
  /** Names a function sets without `local`. */
  readonly leaked: Set<string>;
  /** Names some function keeps to itself. */
  readonly local: Set<string>;
  readonly functions: Set<string>;
  /** The body of each here-document, by the id of the redirect it belongs to: the grammar puts it beside the statement. */
  readonly bodies: Map<number, Node>;
  /** True when a keyword of the shell stands as a command: the reader lost the structure, so no order of the file is certain. */
  torn: boolean;
}

/**
 * Whether a command opens a test of bats that goes on below it: `blind` when the body begins on the same line, where the tree has its first command as arguments.
 */
function testOf(name: string, args: readonly string[]): { blind: boolean } | undefined {
  const brace = args.indexOf('{');
  return name !== '@test' || brace < 0 || args.at(-1) === '}' ? undefined : { blind: brace < args.length - 1 };
}

interface Context {
  readonly zsh: boolean;
  readonly bats: boolean;
}

/** The names `read`, `getopts`, `printf -v`, `mapfile` and `unset` give a value nobody can follow. */
function namesLost(name: string, args: readonly string[]): string[] {
  const plain = (words: readonly string[]): string[] => words.map((w) => bare(w).split(/[?[=]/)[0]!).filter((w) => /^[A-Za-z_]\w*$/.test(w));
  const afterOptions = (withValue: RegExp): string[] => {
    const out: string[] = [];
    for (let i = 0; i < args.length; i++) {
      if (!args[i]!.startsWith('-')) out.push(args[i]!);
      else if (withValue.test(args[i]!)) i++;
    }
    return out;
  };
  switch (name) {
    case 'read': {
      const array = args.flatMap((a, i) => (/^-\w*a$/.test(a) ? [args[i + 1] ?? ''] : []));
      const names = plain([...afterOptions(/^-\w*[adinNptu]$/), ...array]);
      return names.length === 0 ? ['REPLY'] : names;
    }
    case 'getopts':
      return [...plain(args.slice(1, 2)), 'OPTARG', 'OPTIND'];
    case 'printf':
      return args[0] === '-v' ? plain(args.slice(1, 2)) : [];
    case 'mapfile':
    case 'readarray': {
      const names = plain(afterOptions(/^-\w*[dnOsuCc]$/));
      return names.length === 0 ? ['MAPFILE'] : names.slice(-1);
    }
    case 'unset':
      return args.includes('-f') ? [] : plain(args);
    default:
      return [];
  }
}

/** The first pass: every place where the file gives a name a value, wherever it runs. */
function eventsOf(root: Node, context: Context): Events {
  const events: Events = { at: new Map(), lost: new Set(), top: new Map(), leaked: new Set(), local: new Set(), functions: new Set(), bodies: new Map(), torn: false };
  const heredocs: number[] = [];
  let bodies = 0;
  const functions: { depth: number; locals: Set<string>; sets: Set<string> }[] = [];
  let inTest = false;
  const event = (name: string, at: number): void => {
    const places = events.at.get(name);
    if (places === undefined) events.at.set(name, [at]);
    else places.push(at);
    if (name === FOLDER || name === DIRS) return;
    const inside = functions.at(-1);
    if (inside !== undefined) inside.sets.add(name);
    else if (!inTest) events.top.set(name, (events.top.get(name) ?? 0) + 1);
  };
  const assignment = (node: Node): void => {
    const target = node.childForFieldName('name');
    if (target === null) return;
    const name = target.type === 'subscript' ? (target.childForFieldName('name')?.text ?? '') : target.text;
    const value = node.childForFieldName('value');
    if (target.type === 'subscript' || value?.type === 'array' || node.text.startsWith('+=', target.text.length)) events.lost.add(name);
    event(name, node.startIndex);
  };
  const lose = (name: string, at: number): void => {
    events.lost.add(name);
    event(name, at);
  };
  const cursor = root.walk();
  let depth = 0;
  for (;;) {
    const node = cursor.currentNode;
    const type = node.type;
    if (type === 'function_definition') {
      const name = node.childForFieldName('name');
      if (name !== null) events.functions.add(name.text);
      functions.push({ depth, locals: new Set(), sets: new Set() });
    } else if (type === 'ERROR') {
      // The names of `for a b (…)` of zsh, which the grammar does not read.
      let looped = false;
      for (const { node: part } of children(node)) {
        if (looped && part.type === 'word') lose(part.text, part.startIndex);
        looped = namesLoop(part, looped);
      }
    } else if (type === 'heredoc_redirect') {
      heredocs.push(node.id);
    } else if (type === 'heredoc_body') {
      const owner = heredocs[bodies++];
      if (owner !== undefined) events.bodies.set(owner, node);
    } else if (type === 'command') {
      const parts = children(node);
      const args = parts.filter((p) => p.field === 'argument').map((p) => p.node);
      if (nameOf(node) === null) for (const p of parts) if (p.field === 'assignment') assignment(p.node);
      const call = invoked(node, args);
      const texts = call.args.map(written);
      if (MOVES.has(call.name)) {
        event(FOLDER, node.startIndex);
        event(DIRS, node.startIndex);
      } else if (call.name === 'eval') {
        const code = texts.join(' ');
        if (MOVES_IN_CODE.test(code)) {
          event(FOLDER, node.startIndex);
          event(DIRS, node.startIndex);
        }
        for (const match of code.matchAll(ASSIGNS_IN_CODE)) event(match[1]!, node.startIndex);
      } else for (const name of namesLost(call.name, texts)) lose(name, node.startIndex);
      if (context.bats && testOf(call.name, texts) !== undefined) inTest = true;
      else if (call.name === '}') inTest = false;
      if (KEYWORDS.has(nameOf(node)?.text ?? '')) events.torn = true;
    } else if (type === 'declaration_command') {
      const parts = children(node);
      const command = parts[0]?.node.text ?? '';
      const flags = parts.flatMap((p) => (p.node.type === 'word' && p.node.text.startsWith('-') ? [p.node.text] : [])).join('');
      const local = (command === 'local' || command === 'declare' || command === 'typeset') && !flags.includes('g');
      for (const { node: part } of parts.slice(1)) {
        const target = part.type === 'variable_assignment' ? part.childForFieldName('name') : part;
        if (target === null || (part.type !== 'variable_assignment' && part.type !== 'variable_name' && part.type !== 'word') || target.text.startsWith('-')) continue;
        const name = target.type === 'subscript' ? (target.childForFieldName('name')?.text ?? '') : target.text;
        const inside = functions.at(-1);
        if (local && inside !== undefined) {
          inside.locals.add(name);
          events.local.add(name);
        }
        if (/[aAniul]/.test(flags)) lose(name, part.startIndex);
        else if (part.type === 'variable_assignment') assignment(part);
        else if (local) event(name, part.startIndex);
      }
    } else if (type === 'for_statement') {
      const variable = node.childForFieldName('variable');
      if (variable !== null) lose(variable.text, node.startIndex);
    } else if (type === 'arithmetic_command' || type === 'arithmetic_expansion' || type === 'c_style_for_statement') {
      // The body of a `for (( … ))` is read by the walk itself, so only its head is read here.
      const head = type === 'c_style_for_statement' ? children(node).filter((p) => p.field !== 'body').map((p) => p.node.text).join(';') : node.text;
      for (const match of head.matchAll(ASSIGNS_IN_ARITHMETIC)) lose(match[1] ?? match[2]!, node.startIndex);
    } else if (type === 'expansion') {
      const match = ASSIGNS_IN_EXPANSION.exec(node.text.slice(0, 256));
      if (match !== null) lose(match[1]!, node.startIndex);
    }
    if (type !== 'arithmetic_command' && type !== 'arithmetic_expansion' && cursor.gotoFirstChild()) {
      depth++;
      continue;
    }
    for (;;) {
      const inside = functions.at(-1);
      if (inside !== undefined && inside.depth === depth) {
        functions.pop();
        for (const name of inside.sets) if (!inside.locals.has(name)) events.leaked.add(name);
      }
      if (depth === 0) {
        cursor.delete();
        return events;
      }
      if (cursor.gotoNextSibling()) break;
      cursor.gotoParent();
      depth--;
    }
  }
}

/**
 * A branch or a process the walk stands in. Once closed, what it gave a name is unknown (`branch`) or gone (`process`).
 */
interface Frame {
  outer: Frame | undefined;
  closed?: 'branch' | 'process';
}

interface Entry<T> {
  value: T;
  at: number;
  frame: Frame;
}

/** The values of names across branches and processes. A closed frame is not walked through: each entry is judged when it is read, so that nesting costs nothing twice. */
class Scope<T> {
  frame: Frame = { outer: undefined };
  private readonly entries = new Map<string, Entry<T>[]>();

  constructor(private readonly forgotten: (value: T, before: T | undefined) => T) {}

  open(): Frame {
    this.frame = { outer: this.frame };
    return this.frame;
  }

  close(frame: Frame, how: 'branch' | 'process'): void {
    frame.closed = how;
    this.frame = frame.outer!;
  }

  /** The open frame a closed one has ended in, and whether what it held is gone. */
  private settle(frame: Frame): { open: Frame; gone: boolean } {
    const chain: Frame[] = [];
    let open = frame;
    while (open.closed !== undefined) {
      chain.push(open);
      open = open.outer!;
    }
    let gone = false;
    for (let i = chain.length - 1; i >= 0; i--) {
      gone ||= chain[i]!.closed === 'process';
      chain[i]!.closed = gone ? 'process' : 'branch';
      chain[i]!.outer = open;
    }
    return { open, gone };
  }

  get(name: string): Entry<T> | undefined {
    const stack = this.entries.get(name);
    if (stack === undefined) return undefined;
    // The entries of closed frames come off the top, and those that only became unknown go back, oldest first.
    const stale: Entry<T>[] = [];
    for (let top = stack.at(-1); top !== undefined && top.frame.closed !== undefined; top = stack.at(-1)) {
      stack.pop();
      const { open, gone } = this.settle(top.frame);
      if (!gone) stale.push({ value: top.value, at: top.at, frame: open });
    }
    for (let i = stale.length - 1; i >= 0; i--) {
      const { value, at, frame } = stale[i]!;
      const before = stack.at(-1);
      if (before?.frame === frame) stack.pop();
      stack.push({ value: this.forgotten(value, before?.value), at, frame });
    }
    return stack.at(-1);
  }

  set(name: string, value: T, at: number): void {
    const before = this.get(name);
    let stack = this.entries.get(name);
    if (stack === undefined) this.entries.set(name, (stack = []));
    if (before?.frame === this.frame) stack.pop();
    stack.push({ value, at, frame: this.frame });
  }
}

/** A value after the branch that gave it: unknown, and still another program's when it was that on either side. */
const forgotten = (value: ShellValue, before: ShellValue | undefined): ShellValue => (value.base === 'nothing' || before?.base === 'nothing' ? NOTHING : UNKNOWN);

interface Dirs {
  readonly folder: ShellValue;
  readonly below: Dirs | null;
}

/** The stack of `pushd`; undefined when nobody knows what it holds. */
type Stack = Dirs | null | undefined;

/** The first index of `places` at or after `from`, by halving. */
function firstFrom(places: readonly number[], from: number): number {
  let lo = 0;
  let hi = places.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (places[mid]! < from) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** One process of the shell: the top level of the file, a function, or a test of bats. */
interface Run {
  readonly variables: Scope<ShellValue>;
  readonly folders: Scope<ShellValue>;
  readonly dirs: Scope<Stack>;
  /** The loops around the place the walk stands at, outermost first. */
  readonly loops: { start: number; end: number }[];
  readonly inFunction: boolean;
  readonly isTop: boolean;
}

type Task = () => void;

/**
 * Walks the script and calls `onCommand` for every command the shell can run, those of functions and of tests of bats after the top level. No step recurses: nesting of any depth costs no stack.
 */
export function walkShellScript(root: Node, script: ShellScript, onCommand: (command: ShellCommand) => void): void {
  const file = script.path.replace(/\\/g, '/');
  const name = path.posix.basename(file);
  const context: Context = { zsh: script.language === 'zsh', bats: file.endsWith('.bats') };
  const lastPipeStays = context.zsh || file.endsWith('.ksh');
  const testFolder = context.bats || name === 'setup_suite.bash' ? SCRIPT_FOLDER : UNKNOWN;
  const events = eventsOf(root, context);
  if (root.hasError) for (const match of script.content.matchAll(FUNCTION_LINE)) events.functions.add(match[1] ?? match[2]!);
  const lineOf = lineReader(script.content);
  const substitutions = new Map<number, { value: ShellValue; end: number }>();
  const printed = new Map<number, ShellValue>();
  const globals = new Map<string, ShellValue>();
  const deferred: { nodes: Child[]; inFunction: boolean; blind?: boolean }[] = [];
  let topMoved = false;
  let processes = 0;
  let broken = events.torn ? 1 : 0;

  const newRun = (inFunction: boolean, isTop: boolean): Run => ({
    variables: new Scope(forgotten),
    folders: new Scope(forgotten),
    dirs: new Scope<Stack>(() => undefined),
    loops: [],
    inFunction,
    isTop,
  });
  let run = newRun(false, true);

  const tasks: Task[] = [];
  const next = (...list: Task[]): void => {
    for (let i = list.length - 1; i >= 0; i--) tasks.push(list[i]!);
  };

  /** Whether a loop around this place, entered after `since`, gives the name a value: its second round starts with it. */
  const loopedOver = (key: string, since: number): boolean => {
    let lo = 0;
    let hi = run.loops.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (run.loops[mid]!.start <= since) lo = mid + 1;
      else hi = mid;
    }
    const loop = run.loops[lo];
    const places = events.at.get(key);
    if (loop === undefined || places === undefined) return false;
    const i = firstFrom(places, loop.start);
    return i < places.length && places[i]! < loop.end;
  };

  const folder = (): ShellValue => {
    const entry = run.folders.get(FOLDER);
    if (loopedOver(FOLDER, entry?.at ?? -1)) return UNKNOWN;
    if (entry !== undefined) return entry.value;
    return !run.isTop && topMoved ? UNKNOWN : shellValue('start');
  };

  const variable = (key: string): ShellValue => {
    // In a `.bats` file both name a file of bats: it runs a preprocessed copy from its own folders.
    if (key === '0') return context.bats || (context.zsh && run.inFunction) ? UNKNOWN : shellValue('file', name);
    if (key === 'BASH_SOURCE') return context.bats || context.zsh ? UNKNOWN : shellValue('file', name);
    if (events.lost.has(key)) return UNKNOWN;
    if (!events.at.has(key)) {
      if (key === 'HOME') return shellValue('home');
      if (key === 'PWD') return absolute(folder(), shellValue('text', '.'));
      if (key === 'BATS_TEST_DIRNAME') return testFolder;
      return UNKNOWN;
    }
    const entry = run.variables.get(key);
    if (loopedOver(key, entry?.at ?? -1)) return entry?.value.base === 'nothing' ? NOTHING : UNKNOWN;
    if (events.leaked.has(key)) return entry !== undefined && run.inFunction ? entry.value : UNKNOWN;
    if (entry !== undefined) return entry.value;
    if (run.isTop || (run.inFunction && events.local.has(key))) return UNKNOWN;
    return globals.get(key) ?? UNKNOWN;
  };

  const set = (key: string, value: ShellValue, at: number): void => run.variables.set(key, broken > 0 ? UNKNOWN : value, at);

  const move = (to: ShellValue, at: number): void => {
    if (run.isTop && processes === 0) topMoved = true;
    run.folders.set(FOLDER, broken > 0 ? UNKNOWN : to, at);
  };

  /** Runs `body` in a branch or a process of its own. */
  const within = (how: 'branch' | 'process', body: Task): Task => () => {
    const { variables, folders, dirs } = run;
    const frames = [variables.open(), folders.open(), dirs.open()] as const;
    if (how === 'process') processes++;
    next(body, () => {
      variables.close(frames[0], how);
      folders.close(frames[1], how);
      dirs.close(frames[2], how);
      if (how === 'process') processes--;
    });
  };

  const heredocsTaken = new Set([...events.bodies.values()].map((body) => body.id));
  const visit = (node: Node): Task => () => visitNode(node);
  /** What the shell expands for a redirect: for a here-document, the body that stands apart from it. */
  const expanded = (redirect: Node): Node[] => {
    const body = events.bodies.get(redirect.id);
    return body === undefined ? [redirect] : [redirect, body];
  };
  const all = (nodes: readonly Node[]): Task => () => next(...nodes.map(visit));

  /** Statements one after another: `&` sends one to a process of its own, and a test of bats runs later, by itself. */
  const sequence = (list: readonly Child[]): void => {
    const out: Task[] = [];
    let looped = false;
    for (let i = 0; i < list.length; i++) {
      const { node } = list[i]!;
      // `for f (a b)` of zsh: the list is data, though the grammar reads an error and a subshell.
      if (looped && node.type === 'subshell') {
        looped = false;
        out.push(all(substitutionsIn([node])));
        continue;
      }
      looped = node.type === 'ERROR' ? children(node).reduce((before, part) => namesLoop(part.node, before), false) : namesLoop(node, looped);
      if (!node.isNamed) continue;
      if (node.type === 'heredoc_body' && heredocsTaken.has(node.id)) continue;
      const test = context.bats && node.type === 'command' ? testOf(bare(nameOf(node)?.text ?? ''), children(node).filter((p) => p.field === 'argument').map((p) => written(p.node))) : undefined;
      if (test !== undefined) {
        let end = i + 1;
        while (end < list.length && !(list[end]!.node.type === 'command' && bare(nameOf(list[end]!.node)?.text ?? '') === '}')) end++;
        const body = list.slice(i + 1, end);
        out.push(visit(node), () => void deferred.push({ nodes: body, inFunction: false, blind: test.blind }));
        i = end;
        continue;
      }
      out.push(list[i + 1]?.node.type === '&' ? within('process', visit(node)) : visit(node));
    }
    next(...out);
  };

  const wordOf = (node: Node, value: ShellValue): ShellWord => ({ node, text: written(node), value, line: lineOf(node) });

  const evaluate = (node: Node, assigned = false): ShellValue => {
    const start = node.startIndex;
    const source: WordContext = {
      zsh: context.zsh,
      variable,
      substitution: (at) => {
        const found = substitutions.get(start + at);
        return found === undefined ? undefined : { value: found.value, end: found.end - start };
      },
    };
    return wordValue(written(node), source, assigned);
  };

  const assigned = (node: Node): { name: string; word: ShellWord } => {
    const target = node.childForFieldName('name');
    const value = node.childForFieldName('value');
    const name = target?.text ?? '';
    return { name, word: value === null ? { node, text: '', value: shellValue('text'), line: lineOf(node) } : wordOf(value, evaluate(value, true)) };
  };

  /** Where `cd` with these arguments leads. */
  const cdTo = (args: readonly ShellWord[], emptyCdpath: boolean): ShellValue => {
    let i = 0;
    while (i < args.length && /^-[LPe@]+$/.test(args[i]!.text)) i++;
    if (args[i]?.text === '--') i++;
    else if (args[i]?.text.startsWith('-') === true || args[i]?.text.startsWith('+') === true) return UNKNOWN;
    const rest = args.slice(i);
    if (rest.length === 0) return shellValue('home');
    if (rest.length > 1) return UNKNOWN;
    const value = rest[0]!.value;
    if (!emptyCdpath && value.base === 'text' && !/^(?:\/|\.\.?(?:\/|$))/.test(value.text) && events.at.has('CDPATH')) {
      const cdpath = variable('CDPATH');
      if (cdpath.base !== 'text' || cdpath.text !== '') return UNKNOWN;
    }
    return folderAfter(folder(), value);
  };

  /** What `dirname`, `realpath`, `readlink -f`, `echo`, `pwd` and `git rev-parse --show-toplevel` print. */
  const prints = (command: string, args: readonly ShellWord[]): ShellValue => {
    if (events.functions.has(command)) return NOTHING;
    const texts = args.map((a) => a.text);
    const one = (from: number): ShellValue | undefined => {
      const i = texts[from] === '--' ? from + 1 : from;
      return args.length === i + 1 && !texts[i]!.startsWith('-') ? args[i]!.value : undefined;
    };
    let value: ShellValue | undefined;
    if (command === 'dirname') {
      const of = one(0);
      value = of === undefined ? undefined : dirnameOf(of);
    } else if (command === 'realpath' || (command === 'readlink' && texts[0] === '-f')) {
      const of = one(command === 'realpath' ? 0 : 1);
      value = of === undefined ? undefined : absolute(folder(), of);
    } else if (command === 'echo') value = texts[0] === '--' ? undefined : one(0);
    else if (command === 'pwd' && texts.every((t) => t === '-P' || t === '-L')) value = absolute(folder(), shellValue('text', '.'));
    else if (command === 'git' && texts.join(' ') === 'rev-parse --show-toplevel') {
      // git answers for the folder it runs in, which is this repository only when that folder is known to lie in it.
      const at = folder().base;
      value = at === 'start' || at === 'script' || at === 'root' ? shellValue('root') : undefined;
    }
    return value ?? NOTHING;
  };

  /** Whether the redirects send away what the command prints. */
  const silenced = (redirects: readonly Node[]): boolean => redirects.some((r) => r.type === 'file_redirect' && /^(?:1?>|&>)(?!&2?$)/.test(r.text) && !/^>&\s*[2-9]/.test(r.text));

  const command = (node: Node): void => {
    const parts = children(node);
    const nameNode = nameOf(node);
    const assignments = parts.filter((p) => p.field === 'assignment').map((p) => p.node);
    const args = parts.filter((p) => p.field === 'argument').map((p) => p.node);
    const redirects = parts.filter((p) => p.field === 'redirect').map((p) => p.node);
    const subs = (nodes: readonly Node[]): Task => () => next(...substitutionsIn(nodes).map(visit));
    const hand = (words: readonly ShellWord[], assigns: ShellCommand['assignments']): void => onCommand({ node, words, assignments: assigns, folder: folder(), testFolder, functions: events.functions });

    if (nameNode === null) {
      const given: { name: string; word: ShellWord }[] = [];
      next(
        ...assignments.flatMap((a) => [
          subs([a]),
          () => {
            const one = assigned(a);
            given.push(one);
            if (a.childForFieldName('name')?.type !== 'subscript') set(one.name, one.word.value, a.startIndex);
          },
        ]),
        subs(redirects.flatMap(expanded)),
        () => hand([], given),
      );
      return;
    }

    next(subs([...assignments, nameNode, ...args, ...redirects.flatMap(expanded)]), () => {
      const words = [nameNode, ...args].filter((n) => written(n) !== '').map((n) => wordOf(n, evaluate(n)));
      const given = assignments.map(assigned);
      hand(words, given);

      let start = 0;
      let called = bare(words[0]?.text ?? '');
      while ((called === 'builtin' || called === 'command') && start + 1 < words.length) called = bare(words[++start]!.text);
      const rest = words.slice(start + 1);
      printed.set(node.id, silenced(redirects) ? NOTHING : prints(called, rest));
      const at = node.startIndex;
      const emptyCdpath = given.some((a) => a.name === 'CDPATH' && a.word.value.text === '' && a.word.value.base === 'text');
      const stack = (): Stack => {
        const entry = run.dirs.get(DIRS);
        if (loopedOver(DIRS, entry?.at ?? -1)) return undefined;
        return entry === undefined ? (!run.isTop && topMoved ? undefined : null) : entry.value;
      };
      const plain = rest.every((w) => !/^[-+]\w/.test(w.text));
      if (called === 'cd') move(cdTo(rest, emptyCdpath), at);
      else if (called === 'pushd') {
        const held = stack();
        const from = folder();
        if (!plain || rest.length > 1) {
          run.dirs.set(DIRS, undefined, at);
          move(UNKNOWN, at);
        } else if (rest.length === 1) {
          const to = cdTo(rest, emptyCdpath);
          run.dirs.set(DIRS, held === undefined ? undefined : { folder: from, below: held }, at);
          move(to, at);
        } else if (held === undefined) move(UNKNOWN, at);
        else if (held !== null) {
          run.dirs.set(DIRS, { folder: from, below: held.below }, at);
          move(held.folder, at);
        }
      } else if (called === 'popd') {
        const held = stack();
        if (!plain || rest.length > 0 || held === undefined) {
          run.dirs.set(DIRS, undefined, at);
          move(UNKNOWN, at);
        } else if (held !== null) {
          run.dirs.set(DIRS, held.below, at);
          move(held.folder, at);
        }
      } else if (called === 'eval') {
        // A word the walk knows the value of is read as that value, so that `eval "$c"` shows what it runs.
        const code = rest.map((w) => (w.value.base === 'text' ? `${w.text} ${w.value.text}` : w.text)).join(' ');
        if (MOVES_IN_CODE.test(code)) {
          run.dirs.set(DIRS, undefined, at);
          move(UNKNOWN, at);
        }
        for (const match of code.matchAll(ASSIGNS_IN_CODE)) set(match[1]!, UNKNOWN, at);
      }
    });
  };

  const declaration = (node: Node): void => {
    const parts = children(node).slice(1);
    next(
      ...parts.flatMap(({ node: part }) => [
        () => next(...substitutionsIn([part]).map(visit)),
        () => {
          if (part.type === 'variable_assignment') {
            const one = assigned(part);
            set(one.name, one.word.value, part.startIndex);
          } else if ((part.type === 'variable_name' || part.type === 'word') && !part.text.startsWith('-') && /^(?:local|declare|typeset)$/.test(children(node)[0]!.node.text)) set(part.text, UNKNOWN, part.startIndex);
        },
      ]),
    );
  };

  /** The command a statement is, through its redirects. */
  const statement = (node: Node): Node => {
    let at = node;
    while (at.type === 'redirected_statement') {
      const body = at.childForFieldName('body');
      if (body === null) break;
      at = body;
    }
    return at;
  };
  const isSure = (node: Node): boolean => {
    const at = statement(node);
    if (at.type === 'declaration_command') return children(at)[0]!.node.text === 'export';
    if (at.type === 'variable_assignment' || at.type === 'variable_assignments') return true;
    if (at.type !== 'command') return false;
    const name = nameOf(at);
    return name === null || SURE.has(bare(name.text));
  };
  const leaves = (node: Node): boolean => {
    let at = statement(node);
    while (at.type === 'compound_statement') {
      const last = children(at).filter((c) => c.node.isNamed).at(-1);
      if (last === undefined) return false;
      at = statement(last.node);
    }
    return at.type === 'command' && LEAVES.has(bare(nameOf(at)?.text ?? ''));
  };

  /** Whether a `cd` stands in this stretch of the file. */
  const movesWithin = (start: number, end: number): boolean => {
    const places = events.at.get(FOLDER);
    if (places === undefined) return false;
    const i = firstFrom(places, start);
    return i < places.length && places[i]! < end;
  };

  /** The right side of `||`: a branch, and after a `cd` on the left it does not know whether the folder moved. */
  const failed = (start: number, right: Node): Task => () => {
    const branch = within('branch', visit(right));
    if (!movesWithin(start, right.startIndex)) next(branch);
    else if (movesWithin(right.startIndex, right.endIndex))
      next(
        within('branch', () => {
          run.folders.set(FOLDER, UNKNOWN, right.startIndex);
          next(visit(right));
        }),
      );
    else {
      // Unknown for the right side alone: what follows the chain stands where the left side led.
      const { folders } = run;
      const frame = folders.open();
      folders.set(FOLDER, UNKNOWN, right.startIndex);
      next(branch, () => folders.close(frame, 'process'));
    }
  };

  /** `a && b || c …`, a chain the tree nests to the left, taken apart without recursion. */
  const list = (node: Node): void => {
    const links: { operator: string; right: Node }[] = [];
    let first = node;
    while (first.type === 'list') {
      const parts = children(first);
      const named = parts.filter((p) => p.node.isNamed);
      links.push({ operator: parts.find((p) => !p.node.isNamed)?.node.type ?? '&&', right: named.at(-1)!.node });
      first = named[0]!.node;
    }
    links.reverse();
    let sure = isSure(first);
    const out: Task[] = [visit(first)];
    let guarded: { close: Task } | undefined;
    const open = (): void => {
      let frames: readonly [Frame, Frame, Frame];
      const { variables, folders, dirs } = run;
      out.push(() => {
        frames = [variables.open(), folders.open(), dirs.open()];
      });
      guarded = {
        close: () => {
          variables.close(frames[0], 'branch');
          folders.close(frames[1], 'branch');
          dirs.close(frames[2], 'branch');
        },
      };
    };
    const close = (): void => {
      if (guarded !== undefined) out.push(guarded.close);
      guarded = undefined;
    };
    for (const { operator, right } of links) {
      if (operator === '||') {
        close();
        out.push(failed(first.startIndex, right));
        const stops = leaves(right);
        // A `cd` that may fail and go on leaves the folder unknown below the chain.
        if (!stops && movesWithin(first.startIndex, right.startIndex)) out.push(() => run.folders.set(FOLDER, UNKNOWN, right.startIndex));
        sure = sure && stops;
      } else {
        if (!sure && guarded === undefined) open();
        out.push(visit(right));
        sure = sure && isSure(right);
      }
    }
    close();
    next(...out);
  };

  const loop = (node: Node, how: Task): Task => () => {
    const { loops } = run;
    loops.push({ start: node.startIndex, end: node.endIndex });
    next(within('branch', how), () => void loops.pop());
  };

  const conditional = (node: Node): void => {
    const parts = children(node);
    const condition = parts.filter((p) => p.field === 'condition');
    const moved = (): boolean => movesWithin(node.startIndex, condition.at(-1)?.node.endIndex ?? node.startIndex);
    const otherwise = (clause: Node): Task =>
      within('branch', () => {
        if (moved()) run.folders.set(FOLDER, UNKNOWN, clause.startIndex);
        const inner = children(clause);
        if (clause.type === 'elif_clause') next(() => sequence(inner.filter((p) => p.field === 'condition')), within('branch', () => sequence(inner.filter((p) => p.field !== 'condition'))));
        else sequence(inner);
      });
    const rest = parts.filter((p) => p.node.type === 'elif_clause' || p.node.type === 'else_clause');
    const then = parts.filter((p) => p.field !== 'condition' && !rest.includes(p));
    next(within('branch', () => next(() => sequence(condition), within('branch', () => sequence(then)), ...rest.map((p) => otherwise(p.node)))));
  };

  const cases = (node: Node): void => {
    const parts = children(node);
    const items = parts.filter((p) => p.node.type === 'case_item').map((p) => p.node);
    const item = (node: Node): Task => within('branch', () => sequence(children(node).filter((p) => p.field !== 'pattern' && p.field !== 'value')));
    const run = (): void => next(...items.map(item));
    const falls = items.some((i) => children(i).some((p) => p.node.type === ';&' || p.node.type === ';;&'));
    next(all(substitutionsIn(parts.filter((p) => p.node.type !== 'case_item').map((p) => p.node))), falls ? loop(node, run) : run);
  };

  const substitution = (node: Node): void => {
    const body = within('process', () => sequence(children(node)));
    next(body, () => {
      substitutions.set(node.startIndex, { value: node.type === 'command_substitution' ? output(node) : NOTHING, end: node.endIndex });
    });
  };

  /** What `$( … )` holds: the output of one command that is known to print a path, alone or behind `cd … &&`. */
  const output = (node: Node): ShellValue => {
    const statements = children(node).filter((c) => c.node.isNamed && c.node.type !== 'comment');
    if (statements.length !== 1) return NOTHING;
    let at = statements[0]!.node;
    const before: Node[] = [];
    for (;;) {
      if (at.type === 'redirected_statement') {
        if (silenced(children(at).filter((c) => c.field === 'redirect').map((c) => c.node))) return NOTHING;
        at = at.childForFieldName('body') ?? at;
        if (at.type === 'redirected_statement') continue;
      }
      if (at.type !== 'list') break;
      const parts = children(at);
      const named = parts.filter((p) => p.node.isNamed);
      if (parts.some((p) => p.node.type === '||')) return NOTHING;
      before.push(named[0]!.node);
      at = named.at(-1)!.node;
    }
    // The chain nests to the left, so what is taken apart here is its left side.
    for (let i = 0; i < before.length; i++) {
      const one = statement(before[i]!);
      if (one.type === 'list') {
        const parts = children(one);
        if (parts.some((p) => p.node.type === '||')) return NOTHING;
        before.push(...parts.filter((p) => p.node.isNamed).map((p) => p.node));
      } else if (one.type !== 'command' || bare(nameOf(one)?.text ?? '') !== 'cd') return NOTHING;
    }
    return printed.get(at.id) ?? NOTHING;
  };

  const visitNode = (node: Node): void => {
    switch (node.type) {
      case 'command':
        command(node);
        return;
      case 'declaration_command':
        declaration(node);
        return;
      case 'variable_assignment': {
        next(all(substitutionsIn([node])), () => {
          const one = assigned(node);
          set(one.name, one.word.value, node.startIndex);
        });
        return;
      }
      case 'function_definition':
        deferred.push({ nodes: children(node).filter((c) => c.field === 'body' || c.field === 'redirect'), inFunction: true });
        return;
      case 'list':
        list(node);
        return;
      case 'if_statement':
        conditional(node);
        return;
      case 'case_statement':
        cases(node);
        return;
      case 'command_substitution':
      case 'process_substitution':
        substitution(node);
        return;
      case 'subshell':
      case 'coproc_command':
        next(within('process', () => sequence(children(node))));
        return;
      case 'heredoc_redirect':
        next(all(substitutionsIn(expanded(node))));
        return;
      case 'negated_command':
        next(within('branch', () => sequence(children(node))));
        return;
      case 'pipeline': {
        const stages = children(node).filter((c) => c.node.isNamed);
        next(...stages.map((c, i) => within(lastPipeStays && i === stages.length - 1 ? 'branch' : 'process', visit(c.node))));
        return;
      }
      case 'ERROR':
        broken++;
        next(() => sequence(children(node)), () => void broken--);
        return;
      default:
        if (LOOPS.has(node.type)) next(loop(node, () => sequence(children(node))));
        else if (node.namedChildCount > 0) sequence(children(node));
    }
  };

  if (root.type === 'ERROR') broken++;
  next(() => sequence(children(root)));
  const drain = (): void => {
    while (tasks.length > 0) tasks.pop()!();
  };
  drain();

  for (const [key, count] of events.top) {
    if (count === 1) {
      const entry = run.variables.get(key);
      if (entry !== undefined) globals.set(key, entry.value);
    }
  }
  // Functions and tests of bats run after the top level, each as a process of its own; one defined inside another joins the queue.
  for (let i = 0; i < deferred.length; i++) {
    const { nodes, inFunction, blind } = deferred[i]!;
    run = newRun(inFunction, false);
    processes = 0;
    broken = events.torn || blind === true ? 1 : 0;
    if (blind === true) run.folders.set(FOLDER, UNKNOWN, -1);
    next(() => sequence(nodes));
    drain();
  }
}

/** The uses of one script, in the order of its lines: the walk hands over the commands of functions and tests after the top level. */
function shellUsesOf(file: ParsedFile): DetectedDep[] {
  const name = path.posix.basename(file.path.replace(/\\/g, '/'));
  const bats = name.endsWith('.bats');
  const loads = bats || name.endsWith('.bash');
  const root = file.tree.rootNode;
  const directive = sourceLines(root, file.content);
  const uses: DetectedDep[] = [];
  const add = (line: number, paths: readonly ShellPath[]): void => {
    const candidates: TargetHint[] = paths.map(({ specifier, callForm }) => ({ kind: 'path', specifier, callForm }));
    uses.push({ candidates, kind: 'import', line });
  };
  walkShellScript(root, file, (command) => {
    if (name === 'PKGBUILD') for (const install of installUses(command)) add(install.word.line, [install.path]);
    const load = loads ? loadUse(command, bats) : undefined;
    if (load !== undefined) return add(load.word.line, load.paths);
    const use = commandUse(command, bats);
    if (use === undefined) return;
    // `a/x.zsh(N)` in a list of zsh: the grammar loses the list and reads a command.
    if (use.word === command.words[0] && file.content[use.word.node.endIndex] === '(') return;
    const source = isSource(command, bats) ? directive(command.node.startIndex) : undefined;
    if (source === undefined) return add(use.word.line, [use.path]);
    // The shell reads the file a known start leads to. From any other start the author's path is asked first.
    const known = use.path.callForm === 'script-file' || use.path.callForm === 'script-root';
    const named = sourcePath(command, source);
    add(use.word.line, known ? [use.path, named] : [named, use.path]);
  });
  return uses.sort((a, b) => a.line - b.line);
}

export const shellExtractor: DependencyExtractor = {
  languages: new Set(['bash', 'zsh']),
  rev: 1,
  declarations: () => [],
  uses: shellUsesOf,
};
