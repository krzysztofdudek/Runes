import path from 'node:path';
import type { Node } from 'web-tree-sitter';
import { commandUse } from './shell-command.mjs';
import { installUses, isSource, loadUse, sourceLines, sourcePath } from './shell-tools.mjs';
import type { DependencyExtractor, DetectedDep, ParsedFile, TargetHint } from './types.mjs';
import { lineReader } from './lines.mjs';
import { absolute, dirnameOf, folderAfter, NOTHING, SCRIPT_FOLDER, shellValue, trimEnd, UNKNOWN, wordValue, type ShellPath, type ShellValue, type WordContext } from './shell-path.mjs';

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
const written = (node: Node): string => trimEnd(node.text, '\r');

/** The name of a command as the shell looks it up: quotes and backslashes aside. */
const bare = (text: string): string => text.replace(/["'\\\r]/g, '');

const MOVES = new Set(['cd', 'pushd', 'popd']);
const LOOPS = new Set(['for_statement', 'c_style_for_statement', 'while_statement']);
/** Commands that keep an assignment written in front of them, in a POSIX shell. */
const SPECIAL = new Set([':', '.', 'eval', 'exec', 'export', 'readonly', 'set', 'shift', 'times', 'trap', 'unset']);
/** Whether the node runs in a process of its own. `${ a; }` does not. */
const isProcess = (node: Node): boolean => node.type === 'subshell' || node.type === 'process_substitution' || node.type === 'coproc_command' || (node.type === 'command_substitution' && node.firstChild?.type !== '${');
const ASSIGNMENT = /^([A-Za-z_]\w*)\+?=/;
/** Commands after which `&&` is certain ("A test is every command before `&&` but …"). */
const SURE = new Set(['cd', 'pushd', 'popd', 'mkdir', 'pwd', 'export', 'source', '.', 'echo', 'printf', 'true', ':']);
const KEYWORDS = new Set(['then', 'else', 'elif', 'fi', 'do', 'done', 'esac']);
const LEAVES = new Set(['exit', 'return', 'continue', 'break']);
/** The names under which the events of the folder and of the stack of `pushd` are kept; no variable has them. */
const FOLDER = ' folder';
const DIRS = ' dirs';
/** A call of a function that sets a name of its caller, and a place that may set any name at all. */
const CALLS = ' calls';
const ANY = ' any';
const ASSIGNS_IN_ARITHMETIC = /(?<!\w)([A-Za-z_]\w*)\s*(?:\[[^\][]*\]\s*)?(?:\+\+|--|(?:[-+*/%&|^]|<<|>>)?=(?!=))|(?:\+\+|--)\s*([A-Za-z_]\w*)/g;
const ASSIGNS_IN_EXPANSION = /^\$\{([A-Za-z_]\w*):{0,2}=/;
const MOVES_IN_CODE = /(?:^|[^\w.-])(?:cd|pushd|popd)(?![\w.-])/;
const ASSIGNS_IN_CODE = /(?:^|[^\w$])([A-Za-z_]\w*)\+?=/g;
/** `eval "$v=…"`, quotes taken off: a name put together from an expansion. */
const COMPUTED_IN_CODE = /(?:^|[\s;&|(])\w*(?:\$\{[^{}]*\}|\$\w)[\w${}]*\+?=/;
const COMPUTED = /[$`]/;
/** `[ -h "$X" ]`, `[ -L "$X" ]`, the same in `[[ … ]]` and with `test`. */
const ASKS_FOR_LINK = /^(?:\[\[?|test)\s+-[hL]\s+("?)\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})\1(?:\s+\]\]?)?$/;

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

/** The commands that one start of the shell's text runs: the top level, a function, or a test of bats. */
interface Body {
  readonly calls: { readonly word: string; readonly at: number }[];
  /** Where a `cd` of this body holds: from it, or from the loop around it, to the end of its process. */
  readonly moves: { readonly from: number; readonly to: number }[];
  /** Whether it sets a name of its caller, and whether it may set any. */
  leaks: boolean;
  any: boolean;
}

interface Events {
  /** Where each name is given a value, in document order. */
  readonly at: Map<string, number[]>;
  /** Names whose value nobody can follow anywhere in the file. */
  readonly lost: Set<string>;
  /** How often a name is given a value outside functions and tests. */
  readonly top: Map<string, number>;
  /** Names a function sets without `local`, with the place of that function, or -1 when several do. */
  readonly leaked: Map<string, number>;
  /** Names that hold another value than the top level's while some function runs: a caller's `local`, a test's, or one set in front of a call. */
  readonly local: Set<string>;
  readonly functions: Set<string>;
  /** Functions that some call finds in a folder other than the one the script starts in. */
  readonly moved: Set<string>;
  /** The first call at the top level that leads to each function. */
  readonly firstCall: Map<string, number>;
  /** Functions that set a name of their caller, by themselves or through another one, and those that may set any. */
  readonly leaking: Set<string>;
  readonly setting: Set<string>;
  /** Functions whose every way ends in `exit`, with the place of the first definition. */
  readonly leaving: Map<string, number>;
  /** The places that may set any name. */
  readonly any: Set<number>;
  /** Names declared as a reference to another name. */
  readonly references: Set<string>;
  /** Functions named `cd`, `pushd` or `popd` that hand their arguments to the command of that name. */
  readonly wrappers: Set<string>;
  /** Whether the top level moves the folder outside brackets. */
  topMoves: boolean;
  /** `shopt -s lastpipe`. */
  lastpipe: boolean;
  /** The body of each here-document, by the id of the redirect it belongs to: the grammar puts it beside the statement. */
  readonly bodies: Map<number, Node>;
  /** True when a keyword of the shell stands as a command: the reader lost the structure, so no order of the file is certain. */
  torn: boolean;
}

/** Commands whose words the shell reads as they stand, and that change no variable and no folder of the test: the first one of a test on one line is read when it is one of them. */
const PLAIN = /^(?:load|run|source|\.|(?:ba|da|k|z)?sh)$|\//;

/**
 * Whether a command opens a test of bats that goes on below it. When the body begins on the same line, the tree has its first command as arguments: `first` is the place of its name there, or -1 where nobody can say what it does.
 */
function testOf(name: string, args: readonly string[]): { first?: number } | undefined {
  const brace = args.indexOf('{');
  if (name !== '@test' || brace < 0 || args.at(-1) === '}') return undefined;
  if (brace === args.length - 1) return {};
  return { first: PLAIN.test(args[brace + 1]!) && !args[brace + 1]!.includes('=') && args.lastIndexOf('{') === brace ? brace + 1 : -1 };
}

interface Context {
  readonly zsh: boolean;
  readonly ksh: boolean;
  readonly bats: boolean;
}

/** The command a statement is, through its redirects. */
function statement(node: Node): Node {
  let at = node;
  while (at.type === 'redirected_statement') {
    const body = at.childForFieldName('body');
    if (body === null) break;
    at = body;
  }
  return at;
}

/** The last statement of a list, when it runs in this process. */
function lastOf(list: readonly Child[]): Node | undefined {
  let i = list.length - 1;
  while (i >= 0 && (!list[i]!.node.isNamed || list[i]!.node.type === 'comment' || list[i]!.node.type === 'heredoc_body')) i--;
  return i < 0 || list[i + 1]?.node.type === '&' ? undefined : list[i]!.node;
}

/** The functions a body needs to end the script by, when every way through it ends in `exit` or in one of them. */
function endings(body: Node | null): string[] | undefined {
  const names: string[] = [];
  const open: (Node | null | undefined)[] = [body];
  while (open.length > 0) {
    const last = open.pop();
    if (last === null || last === undefined) return undefined;
    const at = statement(last);
    if (at.type === 'command') {
      const name = bare(nameOf(at)?.text ?? '');
      if (name !== 'exit') names.push(name);
    } else if (at.type === 'compound_statement') open.push(lastOf(children(at)));
    else if (at.type === 'if_statement') {
      const parts = children(at);
      const clauses = parts.filter((p) => p.node.type === 'elif_clause' || p.node.type === 'else_clause');
      if (clauses.at(-1)?.node.type !== 'else_clause') return undefined;
      open.push(lastOf(parts.filter((p) => p.field !== 'condition' && !clauses.includes(p) && p.node.type !== 'fi')));
      for (const clause of clauses) open.push(lastOf(children(clause.node).filter((p) => p.field !== 'condition')));
    } else return undefined;
  }
  return names;
}

/** The names `read`, `getopts`, `printf -v`, `mapfile`, `let` and `unset` give a value nobody can follow. `ANY` stands for a name that is computed. */
function namesLost(name: string, args: readonly string[]): string[] {
  const plain = (words: readonly string[]): string[] => words.map((w) => bare(w).split(/[?[=]/)[0]!).flatMap((w) => (COMPUTED.test(w) ? [ANY] : /^[A-Za-z_]\w*$/.test(w) ? [w] : []));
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
      return args[0] === '-v' ? plain(args.slice(1, 2)) : args[0]?.startsWith('-v') === true ? plain([args[0].slice(2)]) : [];
    case 'let':
      return args.flatMap((a) => [...bare(a).matchAll(ASSIGNS_IN_ARITHMETIC)].map((m) => m[1] ?? m[2]!));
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
  const events: Events = { at: new Map(), lost: new Set(), top: new Map(), leaked: new Map(), local: new Set(), functions: new Set(), moved: new Set(), firstCall: new Map(), leaking: new Set(), setting: new Set(), leaving: new Map(), any: new Set(), references: new Set(), wrappers: new Set(), topMoves: false, lastpipe: false, bodies: new Map(), torn: false };
  const heredocs: number[] = [];
  let bodies = 0;
  const newBody = (): Body => ({ calls: [], moves: [], leaks: false, any: false });
  const functions: { depth: number; at: number; locals: Set<string>; sets: Set<string>; returns: boolean; definition: Node; body: Body }[] = [];
  const top = newBody();
  let test: Body | undefined;
  const all: Body[] = [top];
  const byName = new Map<string, Body[]>();
  const calls: { word: string; at: number }[] = [];
  const prefixed: { names: string[]; words: string[] }[] = [];
  const ends = new Map<string, { at: number; needs: string[] | undefined }>();
  /** The loops and processes around the place the pass stands at. A loop starts where the outermost one of its process does. */
  const around: { depth: number; loop: boolean; start: number; end: number }[] = [];
  const stages = new Set<number>();
  const bodyHere = (): Body => functions.at(-1)?.body ?? test ?? top;
  const place = (name: string, at: number): void => {
    const places = events.at.get(name);
    if (places === undefined) events.at.set(name, [at]);
    else places.push(at);
  };
  const event = (name: string, at: number): void => {
    place(name, at);
    const inside = functions.at(-1);
    if (inside !== undefined) inside.sets.add(name);
    else if (test === undefined) events.top.set(name, (events.top.get(name) ?? 0) + 1);
    else events.local.add(name);
  };
  const any = (at: number, local = false): void => {
    events.any.add(at);
    if (!local) bodyHere().any = true;
  };
  const moves = (at: number): void => {
    place(FOLDER, at);
    place(DIRS, at);
    const near = around.at(-1);
    bodyHere().moves.push({ from: near?.loop === true ? near.start : at, to: near?.end ?? Infinity });
  };
  /** What a text the reader cannot follow may do. */
  const inCode = (code: string, at: number): void => {
    if (MOVES_IN_CODE.test(code)) moves(at);
    for (const match of code.matchAll(ASSIGNS_IN_CODE)) event(match[1]!, at);
  };
  const assignment = (node: Node): void => {
    const target = node.childForFieldName('name');
    if (target === null) return;
    const name = target.type === 'subscript' ? (target.childForFieldName('name')?.text ?? '') : target.text;
    const value = node.childForFieldName('value');
    if (target.type === 'subscript' || value?.type === 'array' || node.text.startsWith('+=', target.text.length)) events.lost.add(name);
    event(name, node.startIndex);
    if (events.references.has(name)) any(node.startIndex);
  };
  const lose = (name: string, at: number): void => {
    if (name === ANY) return any(at);
    events.lost.add(name);
    event(name, at);
    if (events.references.has(name)) any(at);
  };
  /** What follows from which function calls which, once the whole file has been read. */
  const finish = (): void => {
    const callers = new Map<string, Body[]>();
    const names = new Map<Body, string>();
    for (const [name, bodies] of byName) for (const body of bodies) names.set(body, name);
    for (const body of all)
      for (const { word } of body.calls) {
        if (!byName.has(word)) continue;
        const known = callers.get(word);
        if (known === undefined) callers.set(word, [body]);
        else if (known.at(-1) !== body) known.push(body);
      }
    /** The functions that do something, by themselves or through one they call. */
    const reaching = (into: Set<string>, does: (body: Body) => boolean): void => {
      const open: string[] = [];
      const add = (body: Body): void => {
        const name = names.get(body);
        if (name === undefined || into.has(name)) return;
        into.add(name);
        open.push(name);
      };
      all.filter(does).forEach(add);
      for (let name = open.pop(); name !== undefined; name = open.pop()) callers.get(name)?.forEach(add);
    };
    reaching(events.leaking, (body) => body.leaks);
    reaching(events.setting, (body) => body.any);

    events.topMoves = top.moves.some((m) => m.to === Infinity);
    const open: string[] = [];
    const found = (word: string): void => {
      if (!byName.has(word) || events.moved.has(word)) return;
      events.moved.add(word);
      open.push(word);
    };
    for (const body of all) {
      const moves = [...body.moves].sort((a, b) => a.from - b.from);
      let i = 0;
      let to = -1;
      for (const { word, at } of body.calls) {
        for (; i < moves.length && moves[i]!.from <= at; i++) to = Math.max(to, moves[i]!.to);
        if (at < to) found(word);
      }
    }
    for (let name = open.pop(); name !== undefined; name = open.pop()) for (const body of byName.get(name)!) for (const { word } of body.calls) found(word);

    for (const { word, at } of top.calls) {
      const reached = [word];
      for (let name = reached.pop(); name !== undefined; name = reached.pop()) {
        if (!byName.has(name) || events.firstCall.has(name)) continue;
        events.firstCall.set(name, at);
        for (const body of byName.get(name)!) for (const call of body.calls) reached.push(call.word);
      }
    }

    const waiting = new Map<string, string[]>();
    const missing = new Map<string, number>();
    const leaving: string[] = [];
    for (const [name, { needs }] of ends) {
      if (needs === undefined) continue;
      missing.set(name, needs.length);
      if (needs.length === 0) leaving.push(name);
      for (const need of needs) {
        const those = waiting.get(need);
        if (those === undefined) waiting.set(need, [name]);
        else those.push(name);
      }
    }
    for (let name = leaving.pop(); name !== undefined; name = leaving.pop()) {
      events.leaving.set(name, ends.get(name)!.at);
      for (const other of waiting.get(name) ?? []) {
        missing.set(other, missing.get(other)! - 1);
        if (missing.get(other) === 0) leaving.push(other);
      }
    }

    for (const { names: set, words } of prefixed) if (words.some((w) => byName.has(w))) for (const name of set) events.local.add(name);
    const setting = calls.filter((c) => events.setting.has(c.word)).map((c) => c.at);
    events.at.set(ANY, [...events.any, ...setting].sort((a, b) => a - b));
    events.at.set(CALLS, calls.filter((c) => events.leaking.has(c.word)).map((c) => c.at));
  };
  const cursor = root.walk();
  let depth = 0;
  /** The end of the last error the pass has read as text. */
  let read = 0;
  for (;;) {
    const node = cursor.currentNode;
    const type = node.type;
    const near = around.at(-1);
    if (type === 'function_definition' || isProcess(node) || stages.has(node.id)) around.push({ depth, loop: false, start: node.startIndex, end: node.endIndex });
    if (LOOPS.has(type) || type === 'ERROR') around.push({ depth, loop: true, start: near?.loop === true && around.at(-1) === near ? near.start : node.startIndex, end: around.at(-1)?.end ?? Infinity });
    if (type === 'pipeline') {
      const parts = children(node).filter((c) => c.node.isNamed);
      for (const { node: stage } of parts) stages.add(stage.id);
      if (context.zsh || context.ksh || events.lastpipe) stages.delete(parts.at(-1)!.node.id);
    } else if (type === 'ERROR' && depth > 0 && node.startIndex >= read) {
      inCode(node.text, node.startIndex);
      read = node.endIndex;
    }
    if (type === 'function_definition') {
      const name = node.childForFieldName('name')?.text ?? '';
      const body = newBody();
      all.push(body);
      events.functions.add(name);
      const same = byName.get(name);
      if (same === undefined) byName.set(name, [body]);
      else same.push(body);
      functions.push({ depth, at: node.startIndex, locals: new Set(), sets: new Set(), returns: false, definition: node, body });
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
      if (MOVES.has(call.name) || (context.zsh && call.name === 'chdir')) {
        moves(node.startIndex);
        if (call.args.length < args.length && call.name === functions.at(-1)?.definition.childForFieldName('name')?.text && (call.name === 'popd' || /^"?\$[@1*]"?$/.test(texts.at(-1) ?? ''))) events.wrappers.add(call.name);
      } else if (call.name === 'eval') {
        const code = texts.join(' ');
        inCode(code, node.startIndex);
        if (COMPUTED_IN_CODE.test(code.replace(/["'\\]/g, ''))) any(node.startIndex);
      } else if (call.name === 'nameref') {
        for (const name of texts.map((t) => t.split('=')[0]!)) {
          events.references.add(name);
          lose(name, node.startIndex);
        }
      } else if (call.name === 'return') {
        const inside = functions.at(-1);
        if (inside !== undefined) inside.returns = true;
      } else if (call.name === 'shopt' && texts.includes('lastpipe')) events.lastpipe = true;
      else for (const name of namesLost(call.name, texts)) lose(name, node.startIndex);
      if (context.bats && testOf(call.name, texts) !== undefined) all.push((test = newBody()));
      else if (call.name === '}') test = undefined;
      const words = [bare(nameOf(node)?.text ?? ''), ...args.map((a) => bare(a.text))].filter((w) => w !== '' && w.length < 256);
      for (const word of words) {
        calls.push({ word, at: node.startIndex });
        bodyHere().calls.push({ word, at: node.startIndex });
      }
      if (nameOf(node) !== null) {
        const names = parts.flatMap((p) => (p.field === 'assignment' ? [p.node.childForFieldName('name')?.text ?? ''] : []));
        if (names.length > 0) prefixed.push({ names, words });
        if (SPECIAL.has(call.name) || context.ksh) for (const name of names) event(name, node.startIndex);
      }
      if (KEYWORDS.has(nameOf(node)?.text ?? '')) events.torn = true;
    } else if (type === 'declaration_command') {
      const parts = children(node);
      const command = nameOf(node)?.text ?? '';
      for (const { node: one, field } of parts) if (field === 'assignment') event(one.childForFieldName('name')?.text ?? '', one.startIndex);
      const flags = parts.flatMap((p) => (p.node.type === 'word' && p.node.text.startsWith('-') ? [p.node.text] : [])).join('');
      // In ksh a function written `f() { … }` has no names of its own.
      const shared = context.ksh && functions.at(-1)?.definition.firstChild?.type !== 'function';
      const local = (command === 'local' || command === 'declare' || command === 'typeset') && !flags.includes('g') && !shared;
      const shows = /[fFp]/.test(flags);
      for (const { node: part, field } of parts) {
        if (field !== 'argument') continue;
        if (!shows && part.type !== 'variable_assignment' && COMPUTED.test(part.text.split('=')[0]!)) any(part.startIndex, local && functions.length > 0);
        const quoted = part.type === 'variable_assignment' ? null : ASSIGNMENT.exec(bare(part.text.slice(0, 256)));
        if (quoted !== null) {
          if (local && functions.length > 0) {
            functions.at(-1)!.locals.add(quoted[1]!);
            events.local.add(quoted[1]!);
          }
          event(quoted[1]!, part.startIndex);
          continue;
        }
        const target = part.type === 'variable_assignment' ? part.childForFieldName('name') : part;
        if (target === null || (part.type !== 'variable_assignment' && part.type !== 'variable_name' && part.type !== 'word') || target.text.startsWith('-')) continue;
        const name = target.type === 'subscript' ? (target.childForFieldName('name')?.text ?? '') : target.text;
        const inside = functions.at(-1);
        if (local && inside !== undefined) {
          inside.locals.add(name);
          events.local.add(name);
        }
        if (flags.includes('n') && command !== 'export') events.references.add(name);
        if (/[aAiul]/.test(flags) || events.references.has(name)) {
          events.lost.add(name);
          event(name, part.startIndex);
        }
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
        for (const name of inside.sets) {
          if (inside.locals.has(name)) continue;
          inside.body.leaks = true;
          events.leaked.set(name, (events.leaked.get(name) ?? inside.at) === inside.at ? inside.at : -1);
        }
        const name = inside.definition.childForFieldName('name')?.text ?? '';
        const before = ends.get(name);
        const needs = inside.returns || depth !== 1 ? undefined : endings(inside.definition.childForFieldName('body'));
        ends.set(name, { at: before?.at ?? inside.at, needs: needs === undefined || (before !== undefined && before.needs === undefined) ? undefined : [...needs, ...(before?.needs ?? [])] });
      }
      while (around.at(-1)?.depth === depth) around.pop();
      if (depth === 0) {
        cursor.delete();
        finish();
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
  /** The place of the function that runs, if it is one. */
  readonly inFunction: number | undefined;
  readonly isTop: boolean;
  /** Whether the folder it starts in is not the one the script starts in. */
  readonly moved: boolean;
  /** Where the top level calls it first. */
  readonly called: number;
}

type Task = () => void;

/**
 * Walks the script and calls `onCommand` for every command the shell can run, those of functions and of tests of bats after the top level. No step recurses: nesting of any depth costs no stack.
 */
export function walkShellScript(root: Node, script: ShellScript, onCommand: (command: ShellCommand) => void): void {
  const file = script.path.replace(/\\/g, '/');
  const name = path.posix.basename(file);
  const context: Context = { zsh: script.language === 'zsh', ksh: file.endsWith('.ksh'), bats: file.endsWith('.bats') };
  const testFolder = context.bats || name === 'setup_suite.bash' ? SCRIPT_FOLDER : UNKNOWN;
  const events = eventsOf(root, context);
  if (root.hasError) for (const match of script.content.matchAll(FUNCTION_LINE)) events.functions.add(match[1] ?? match[2]!);
  const lastPipeStays = context.zsh || context.ksh || events.lastpipe;
  const depthOfScript = path.posix.normalize(file).split('/').length - 1;
  const lineOf = lineReader(script.content);
  const substitutions = new Map<number, { value: ShellValue; end: number }>();
  const printed = new Map<number, ShellValue>();
  const globals = new Map<string, { value: ShellValue; at: number }>();
  const deferred: { nodes: Child[]; name?: string; at?: number; blind?: boolean; first?: Task }[] = [];
  /** The loops of the top level that follow the links to the script. */
  const linkLoops: { start: number; end: number }[] = [];
  let topMoved = false;
  let processes = 0;
  const lost = events.torn || root.type === 'ERROR';
  let broken = lost ? 1 : 0;
  /** Functions of zsh without a name around the place the walk stands at. */
  let nameless = 0;

  const newRun = (inFunction: number | undefined, isTop: boolean, moved: boolean, called: number): Run => ({
    variables: new Scope(forgotten),
    folders: new Scope(forgotten),
    dirs: new Scope<Stack>(() => undefined),
    // In a file the reader could not take apart, a loop may stand anywhere.
    loops: broken > 0 ? [{ start: 0, end: Infinity }] : [],
    inFunction,
    isTop,
    moved,
    called,
  });
  // bats reads the file again for each test, from the folder the last reading left.
  let run = newRun(undefined, true, context.bats && events.topMoves, Infinity);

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
    return run.moved ? UNKNOWN : shellValue('start');
  };

  /** Whether a mark (`CALLS`, `ANY`) stands between the place that gave a value and this one. */
  const markedSince = (mark: string, since: number): boolean => loopedOver(mark, since) || (run.variables.get(mark)?.at ?? -1) > since;

  const variable = (key: string): ShellValue => {
    // In a `.bats` file both name a file of bats: it runs a preprocessed copy from its own folders.
    if (key === '0') return context.bats || ((context.zsh || context.ksh) && (run.inFunction !== undefined || nameless > 0)) ? UNKNOWN : shellValue('file', name);
    if (key === 'BASH_SOURCE') return context.bats || context.zsh ? UNKNOWN : shellValue('file', name);
    if (events.lost.has(key)) return UNKNOWN;
    if (!events.at.has(key)) {
      if (key === 'HOME') return shellValue('home');
      if (key === 'PWD') return absolute(folder(), shellValue('text', '.'));
      if (key === 'BATS_TEST_DIRNAME') return testFolder;
      return UNKNOWN;
    }
    const entry = run.variables.get(key);
    const since = entry?.at ?? -1;
    const gone = entry?.value.base === 'nothing' ? NOTHING : UNKNOWN;
    if (loopedOver(key, since) || markedSince(ANY, since)) return gone;
    const setter = events.leaked.get(key);
    if (setter !== undefined) {
      if (entry === undefined || run.inFunction === undefined) return UNKNOWN;
      return setter !== run.inFunction && markedSince(CALLS, since) ? gone : entry.value;
    }
    if (entry !== undefined) return entry.value;
    if (run.isTop || (run.inFunction !== undefined && events.local.has(key))) return UNKNOWN;
    const global = globals.get(key);
    return global === undefined || run.called < global.at ? UNKNOWN : global.value;
  };

  const set = (key: string, value: ShellValue, at: number): void => run.variables.set(key, broken > 0 ? UNKNOWN : value, at);
  const mark = (key: string, at: number): void => run.variables.set(key, UNKNOWN, at);

  /** What `~` and `cd` alone stand for: a script may give `HOME` a value of its own. */
  const home = (): ShellValue => {
    const value = variable('HOME');
    return value.base === 'unknown' ? NOTHING : value;
  };

  const move = (to: ShellValue, at: number): void => {
    if (run.isTop && processes === 0) topMoved = true;
    run.folders.set(FOLDER, broken > 0 ? UNKNOWN : to, at);
  };
  const lostFolder = (at: number): void => {
    run.dirs.set(DIRS, undefined, at);
    move(UNKNOWN, at);
  };
  /** What a text that is not read as commands may do: `eval`, or what the reader of the grammar could not read. */
  const inCode = (code: string, at: number): void => {
    if (MOVES_IN_CODE.test(code)) lostFolder(at);
    for (const match of code.matchAll(ASSIGNS_IN_CODE)) set(match[1]!, UNKNOWN, at);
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
        const args = children(node).filter((p) => p.field === 'argument').map((p) => p.node);
        const { first } = test;
        if (first === undefined || first < 0) out.push(visit(node), () => void deferred.push({ nodes: body, blind: first !== undefined }));
        else out.push(() => command(node, [nameOf(node)!, ...args.slice(0, first)], false), () => void deferred.push({ nodes: body, first: () => command(node, args.slice(first)) }));
        i = end;
        continue;
      }
      if (context.zsh && (node.type === 'subshell' ? node.namedChildCount === 0 : node.type === 'list' && node.lastNamedChild?.type === 'subshell' && node.lastNamedChild.namedChildCount === 0)) {
        // `() { … }` of zsh: the tree has empty brackets and a group behind them.
        if (node.type === 'list') out.push(visit(node));
        let body = i + 1;
        while (body < list.length && !list[body]!.node.isNamed) body++;
        if (list[body]?.node.type === 'compound_statement') {
          out.push(() => void nameless++, within('branch', visit(list[body]!.node)), () => void nameless--);
          i = body;
          continue;
        }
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
      get home() {
        return home();
      },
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
    if (rest.length === 0) return home();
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
      const { base, up } = folder();
      value = (base === 'script' && up <= depthOfScript) || ((base === 'start' || base === 'root') && up === 0) ? shellValue('root') : undefined;
    }
    return value ?? NOTHING;
  };

  /** Whether the redirects send away what the command prints. */
  const silenced = (redirects: readonly Node[]): boolean => redirects.some((r) => r.type === 'file_redirect' && /^(?:1?>|&>)/.test(r.text) && !/^1?>&\s*1$/.test(r.text));

  /** `only` names the words of the one command to run, where the tree holds two in one node. */
  const command = (node: Node, only?: readonly Node[], redirected = true): void => {
    const parts = children(node);
    const nameNode = only === undefined ? nameOf(node) : only[0]!;
    const assignments = parts.filter((p) => p.field === 'assignment').map((p) => p.node);
    const args = only?.slice(1) ?? parts.filter((p) => p.field === 'argument').map((p) => p.node);
    const redirects = redirected ? parts.filter((p) => p.field === 'redirect').map((p) => p.node) : [];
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
            if (events.any.has(a.startIndex)) mark(ANY, a.startIndex);
          },
        ]),
        subs(redirects.flatMap(expanded)),
        () => hand([], given),
      );
      return;
    }

    next(subs([...assignments, nameNode, ...args, ...redirects.flatMap(expanded)]), () => {
      // An expansion without quotes that gives nothing is no word at all.
      const words = [nameNode, ...args].map((n) => wordOf(n, evaluate(n))).filter((w) => w.text !== '' && (w.value.base !== 'text' || w.value.text !== '' || /["']/.test(w.text)));
      const given = assignments.map(assigned);
      hand(words, given);

      let start = 0;
      let called = bare(words[0]?.text ?? '');
      let outside = false;
      while ((called === 'builtin' || called === 'command') && start + 1 < words.length) {
        outside = context.zsh && called === 'command';
        called = bare(words[++start]!.text);
      }
      const rest = words.slice(start + 1);
      printed.set(node.id, silenced(redirects) ? NOTHING : prints(called, rest));
      const at = node.startIndex;
      const emptyCdpath = given.some((a) => a.name === 'CDPATH' && a.word.value.text === '' && a.word.value.base === 'text');
      for (const { text } of words) {
        const word = bare(text);
        if (events.leaking.has(word)) mark(CALLS, at);
        if (events.setting.has(word)) mark(ANY, at);
      }
      if (events.any.has(at)) mark(ANY, at);
      if (SPECIAL.has(called) || (context.ksh && events.functions.has(called))) for (const { name } of given) set(name, UNKNOWN, at);
      // In zsh `command cd` looks for a program of that name, and moves nothing.
      if (outside && MOVES.has(called)) return;
      if (start === 0 && MOVES.has(called) && events.functions.has(called) && !events.wrappers.has(called)) {
        lostFolder(at);
        return;
      }
      if (context.zsh && called === 'chdir') called = 'cd';
      const stack = (): Stack => {
        const entry = run.dirs.get(DIRS);
        if (loopedOver(DIRS, entry?.at ?? -1)) return undefined;
        return entry === undefined ? (run.moved ? undefined : null) : entry.value;
      };
      const plain = rest.every((w) => !/^[-+]\w/.test(w.text));
      if (called === 'cd') move(cdTo(rest, emptyCdpath), at);
      else if (called === 'pushd') {
        const held = stack();
        const from = folder();
        if (!plain || rest.length > 1) lostFolder(at);
        else if (rest.length === 1) {
          const to = cdTo(rest, emptyCdpath);
          run.dirs.set(DIRS, held === undefined ? undefined : { folder: from, below: held }, at);
          move(to, at);
        } else if (held === undefined) move(UNKNOWN, at);
        else if (held !== null) {
          run.dirs.set(DIRS, { folder: from, below: held.below }, at);
          move(held.folder, at);
        } else if (context.zsh) {
          run.dirs.set(DIRS, { folder: from, below: null }, at);
          move(home(), at);
        }
      } else if (called === 'popd') {
        const held = stack();
        if (!plain || rest.length > 0 || held === undefined) lostFolder(at);
        else if (held !== null) {
          run.dirs.set(DIRS, held.below, at);
          move(held.folder, at);
        }
      } else if (called === 'eval') {
        // A word the walk knows the value of is read as that value, so that `eval "$c"` shows what it runs.
        inCode(rest.map((w) => (w.value.base === 'text' ? `${w.text} ${w.value.text}` : w.text)).join(' '), at);
      }
    });
  };

  const declaration = (node: Node): void => {
    const parts = children(node).filter((p) => p.field !== 'name');
    const clears = /^(?:local|declare|typeset)$/.test(nameOf(node)?.text ?? '');
    const effects: Task[] = [];
    // The shell expands every word before the command gives the first name its value; ksh goes one by one.
    const after = (effect: Task): void => void (context.ksh ? effect() : effects.push(effect));
    next(
      ...parts.flatMap(({ node: part, field }) => [
        () => next(...substitutionsIn([part]).map(visit)),
        () => {
          const at = part.startIndex;
          if (events.any.has(at)) after(() => mark(ANY, at));
          if (part.type === 'variable_assignment') {
            const one = assigned(part);
            after(() => set(one.name, field === 'assignment' ? UNKNOWN : one.word.value, at));
            return;
          }
          const quoted = ASSIGNMENT.exec(bare(part.text.slice(0, 256)));
          if (quoted !== null) after(() => set(quoted[1]!, UNKNOWN, at));
          else if (clears && (part.type === 'variable_name' || part.type === 'word') && !part.text.startsWith('-')) after(() => set(part.text, UNKNOWN, at));
        },
      ]),
      () => effects.forEach((effect) => effect()),
    );
  };

  const isSure = (node: Node): boolean => {
    const at = statement(node);
    if (at.type === 'declaration_command') return nameOf(at)?.text === 'export';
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
    if (at.type !== 'command') return false;
    const name = bare(nameOf(at)?.text ?? '');
    const defined = events.leaving.get(name);
    return LEAVES.has(name) || (defined !== undefined && (!run.isTop || defined < at.startIndex));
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

  /** The name a `while` follows through links, `while [ -h "$X" ]`, when it holds the script itself. */
  const linkOfScript = (node: Node): string | undefined => {
    const parts = children(node);
    const conditions = parts.filter((p) => p.node.isNamed && p.node.type !== 'do_group' && p.node.type !== 'comment');
    if (parts[0]?.node.type !== 'while' || conditions.length !== 1) return undefined;
    const match = ASKS_FOR_LINK.exec(conditions[0]!.node.text);
    const key = match?.[2] ?? match?.[3];
    return key !== undefined && variable(key).base === 'file' ? key : undefined;
  };

  /** A loop that follows the links to the script ends at the script, whether it runs or not. Every other name it sets is unknown after it. */
  const whileLoop = (node: Node): Task => () => {
    const key = linkOfScript(node);
    const itself = key === undefined ? undefined : variable(key);
    next(
      loop(node, () => sequence(children(node))),
      () => {
        if (key === undefined || itself === undefined) return;
        set(key, itself, node.endIndex);
        linkLoops.push({ start: node.startIndex, end: node.endIndex });
      },
    );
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
    // A branch that falls through with `;&` needs nothing more: what it gave a name is unknown in the next one already.
    next(all(substitutionsIn(parts.filter((p) => p.node.type !== 'case_item').map((p) => p.node))), ...items.map(item));
  };

  const substitution = (node: Node): void => {
    const body = (): void => sequence(children(node));
    next(isProcess(node) ? within('process', body) : body, () => {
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
      case 'function_definition':
        deferred.push({ nodes: children(node).filter((c) => c.field === 'body' || c.field === 'redirect'), name: node.childForFieldName('name')?.text ?? '', at: node.startIndex });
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
      case 'ERROR': {
        // What the reader lost may be a loop, or an assignment it shows as a word.
        const outermost = broken === 0;
        broken++;
        next(loop(node, () => sequence(children(node))), () => {
          broken--;
          if (outermost) inCode(node.text, node.startIndex);
        });
        return;
      }
      default:
        if (node.type === 'while_statement') next(whileLoop(node));
        else if (LOOPS.has(node.type)) next(loop(node, () => sequence(children(node))));
        else if (node.namedChildCount > 0) sequence(children(node));
    }
  };

  next(() => sequence(children(root)));
  const drain = (): void => {
    while (tasks.length > 0) tasks.pop()!();
  };
  drain();

  // A loop ends after those inside it, so it takes their place.
  const outer: { start: number; end: number }[] = [];
  for (const one of linkLoops) {
    while (outer.length > 0 && outer.at(-1)!.start > one.start) outer.pop();
    outer.push(one);
  }
  const starts = outer.map((l) => l.start);
  const inLinkLoop = (at: number): boolean => at < (outer[firstFrom(starts, at + 1) - 1]?.end ?? 0);
  for (const [key, count] of events.top) {
    // What a loop over the links gives a name is a step on the way: the value behind the loop is the one that counts.
    const steps = count > 1 && linkLoops.length > 0 ? events.at.get(key)!.filter(inLinkLoop).length : 0;
    const entry = count - steps === 1 ? run.variables.get(key) : undefined;
    if (entry !== undefined && !markedSince(ANY, entry.at)) globals.set(key, { value: entry.value, at: entry.at });
  }
  // Functions and tests of bats run after the top level, each as a process of its own; one defined inside another joins the queue.
  for (let i = 0; i < deferred.length; i++) {
    const { nodes, name, at, blind, first } = deferred[i]!;
    broken = lost || blind === true ? 1 : 0;
    run = newRun(at, false, topMoved || (name !== undefined && events.moved.has(name)), events.firstCall.get(name ?? '') ?? Infinity);
    processes = 0;
    if (blind === true) run.folders.set(FOLDER, UNKNOWN, -1);
    next(...(first === undefined ? [] : [first]), () => sequence(nodes));
    drain();
  }
}

/** What can end a string, a here-document, `${…}` or `$((…))` that began above, or run a command inside one. */
const WAY_OUT = /["'`}]|[$<>=]\(|\$\{|\)\)/;

const continues = (line: string): boolean => {
  let at = line.endsWith('\r') ? line.length - 1 : line.length;
  let count = 0;
  while (line[--at] === '\\') count++;
  return count % 2 === 1;
};

/**
 * Whether a word stands in a comment, told by the text alone, for a broken tree, which can read a comment as a command. On a line that starts with `#` and continues none, a shell runs no word in front of the first way out: the line is a comment, or it is text of what began above. An index and a pattern that go over lines end without one, and a tree without an error reads them right.
 */
function commentReader(content: string): (at: number) => boolean {
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  let continued = false;
  for (const line of content.split('\n')) {
    if (!continued && /^[ \t]*#/.test(line)) {
      const out = line.search(WAY_OUT);
      starts.push(at);
      ends.push(at + (out < 0 ? line.length : out));
    }
    continued = continues(line);
    at += line.length + 1;
  }
  return (index) => index < (ends[firstFrom(starts, index + 1) - 1] ?? 0);
}

/** The uses of one script, in the order of its lines: the walk hands over the commands of functions and tests after the top level. */
function shellUsesOf(file: ParsedFile): DetectedDep[] {
  const name = path.posix.basename(file.path.replace(/\\/g, '/'));
  const bats = name.endsWith('.bats');
  const loads = bats || name.endsWith('.bash');
  const root = file.tree.rootNode;
  const directive = sourceLines(root, file.content);
  const uses: DetectedDep[] = [];
  const commented = root.hasError ? commentReader(file.content) : () => false;
  const add = ({ node, line }: ShellWord, paths: readonly ShellPath[]): void => {
    if (commented(node.startIndex)) return;
    const candidates: TargetHint[] = paths.map(({ specifier, callForm }) => ({ kind: 'path', specifier, callForm }));
    uses.push({ candidates, kind: 'import', line });
  };
  walkShellScript(root, file, (command) => {
    if (name === 'PKGBUILD') for (const install of installUses(command)) add(install.word, [install.path]);
    const load = loads ? loadUse(command, bats) : undefined;
    if (load !== undefined) return add(load.word, load.paths);
    const use = commandUse(command, bats);
    if (use === undefined) return;
    // `a/x.zsh(N)` in a list of zsh: the grammar loses the list and reads a command.
    if (use.word === command.words[0] && file.content[use.word.node.endIndex] === '(') return;
    const source = isSource(command, bats) ? directive(command.node.startIndex) : undefined;
    if (source === undefined) return add(use.word, [use.path]);
    // The shell reads the file a known start leads to. From any other start the author's path is asked first.
    const known = use.path.callForm === 'script-file' || use.path.callForm === 'script-root';
    const named = sourcePath(command, source);
    add(use.word, known ? [use.path, named] : [named, use.path]);
  });
  return uses.sort((a, b) => a.line - b.line);
}

export const shellExtractor: DependencyExtractor = {
  languages: new Set(['bash', 'zsh']),
  rev: 2,
  declarations: () => [],
  uses: shellUsesOf,
};
