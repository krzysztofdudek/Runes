import type { Node } from 'web-tree-sitter';
import { cssDropped } from './css-dropped.mjs';
import { cssAddress } from './css-text.mjs';
import { lineReader, type Start } from './lines.mjs';
import { single, type DetectedDep, type ParsedFile, type StyleCallForm } from './types.mjs';

/** An address, and what it was read from. `computed`: Sass works it out. */
interface Address {
  specifier: string;
  computed: boolean;
  at: Start;
}

/** The nodes of a statement that say something: its comments and the `;`, `:` and brackets are left out. */
const partsOf = (node: Node): Node[] => node.children.filter((child) => !/comment$|^[;:(){}]$/.test(child.type));

/** The parts between the commas. */
function segments(parts: readonly Node[]): Node[][] {
  const out: Node[][] = [[]];
  for (const part of parts) {
    if (part.type === ',') out.push([]);
    else out[out.length - 1]!.push(part);
  }
  return out;
}

const isWord = (node: Node | undefined, word: string): boolean => node?.type === 'plain_value' && node.text === word;

/** The names one `@value` rule gives: those it takes from another file, or the one it defines. */
function namesOf(rule: Node): string[] {
  const parts = partsOf(rule).slice(1);
  if (parts.length >= 3 && isWord(parts[parts.length - 2], 'from')) {
    return segments(parts.slice(0, -2)).flatMap((segment) => {
      const name = segment[segment.length - 1];
      const words = name?.type === 'raw_group' ? segments(partsOf(name)).map((part) => part[part.length - 1]) : [name];
      return words.flatMap((word) => (word === undefined ? [] : [word.text]));
    });
  }
  const name = /^[-\w\u0080-\uffff]+/.exec(parts[0]?.text ?? '')?.[0];
  return name === undefined ? [] : [name];
}

/** Every name `@value` gives in a sheet. */
export function valueNames(file: ParsedFile): ReadonlySet<string> {
  if (!/@value/i.test(file.content)) return new Set();
  const rules = file.tree.rootNode.descendantsOfType('at_rule').filter((node) => node.firstChild?.text.toLowerCase() === '@value');
  return new Set(rules.flatMap(namesOf));
}

/** Whether a tool puts the value of a name of `@value` into `text`: it replaces a whole word wherever one stands, in a string and in a `url()` too. */
export const valueNamed = (names: { size: number; has(name: string): boolean }, text: string): boolean => names.size > 0 && (text.match(/\$?[\w-]+/g) ?? []).some((word) => names.has(word));

/**
 * What CSS Modules and Tailwind write: `composes … from`, `@value … from`, `:import()`, `var(--x from …)`, `@reference`, `@config` and `@plugin`.
 *
 * `@value v: "a.css"` is a name for a `from v` of the same file, as postcss-modules-values replaces it: `@value … from v` takes the definition in force where it stands, and every other place the last one of the file, wherever it stands. A name that is given anything but one string or another such name, or is taken from another file, names no address.
 */
export function cssFromUses(file: ParsedFile): DetectedDep[] {
  const sass = file.language === 'scss';
  const root = file.tree.rootNode;
  const nodes = root.descendantsOfType(['at_rule', 'property_declaration', 'call_expression']);
  // What a tool reads only at the top level of the sheet. One broken place turns a whole Sass sheet into one error. The level is listed only where such a form stands, since a sheet of unclosed blocks has thousands of nodes there.
  const top = /:import\(|@config|@plugin/.test(file.content) ? root.children.flatMap((child) => (child.isError ? child.children : [child])) : [];
  const atTop = new Set(top.filter((child) => child.type === 'at_rule').map((child) => child.startIndex));
  const imports = top.filter((child) => child.type === 'rule_set');
  const lineOf = lineReader(file.content);
  let reader: ((node: Node) => boolean) | undefined;
  const dropped = (node: Node): boolean => !sass && (reader ??= cssDropped(file))(node);
  /** The names `@value` gives: an address, or undefined for anything else. */
  const definitions = new Map<string, Address | undefined>();
  /** What each `@value … from` loads, by where the rule starts. */
  const loads = new Map<number, [address: Address, from: Start]>();
  const out: DetectedDep[] = [];

  const use = (address: Address | undefined, callForm: StyleCallForm, at?: Start): void => {
    if (address === undefined) return;
    const { specifier, computed } = address;
    if (!computed && (specifier === '' || specifier.startsWith('?') || /^data:/i.test(specifier))) return;
    out.push(single({ kind: 'path', specifier, callForm: computed ? 'computed' : callForm }, 'import', lineOf(at ?? address.at)));
  };

  const stringAddress = (node: Node | undefined): Address | undefined => {
    if (node?.type !== 'string') return undefined;
    const read = cssAddress(node, file.language);
    return read === undefined ? undefined : { specifier: read.specifier, computed: read.computed, at: read };
  };

  /** The tool puts the value of a name in place of the name inside a string too, so `"./a.css"` names another file where `@value a` stands. */
  const rewritten = (node: Node): boolean => valueNamed(definitions, node.text);

  /** The address after a `from`: a string, or what Sass works out. A name is not asked about here. */
  const written = (rest: readonly Node[]): Address | undefined => {
    const [first] = rest;
    if (first === undefined) return undefined;
    if (rest.length === 1 && first.type === 'string') return stringAddress(first);
    const text = sass ? file.content.slice(first.startIndex, rest[rest.length - 1]!.endIndex) : '';
    return /\$|#\{/.test(text) ? { specifier: text, computed: true, at: first } : undefined;
  };

  const value = (rule: Node): void => {
    const parts = partsOf(rule).slice(1);
    const from = parts[parts.length - 2];
    const last = parts[parts.length - 1];
    const gone = dropped(rule) || rule.children.some((child) => child.isMissing);
    if (parts.length >= 3 && isWord(from, 'from')) {
      // The tool reads neither a list over several lines without parentheses nor a `from` that touches its address.
      const split = (node: Node, i: number, all: readonly Node[]): boolean => i > 1 && node.startIndex < from!.startIndex && /[\n\r]/.test(file.content.slice(all[i - 1]!.endIndex, node.startIndex));
      if (!gone && from!.endIndex < last!.startIndex && (parts[0]!.type === 'raw_group' || !rule.children.some(split))) {
        const address = definitions.get(last!.text) ?? written([last!]);
        if (address !== undefined) loads.set(rule.startIndex, [address, last!.type === 'string' ? address.at : from!]);
      }
      for (const name of namesOf(rule)) definitions.set(name, undefined);
      return;
    }
    const [name] = namesOf(rule);
    if (name === undefined) return;
    const only = !gone && parts.length === 2 && parts[0]!.text === name ? last! : undefined;
    const address = only?.type !== 'string' ? definitions.get(only?.text ?? '') : rewritten(only) ? undefined : stringAddress(only);
    definitions.set(name, address);
  };

  const atRule = (rule: Node): void => {
    const keyword = rule.firstChild?.text;
    const load = loads.get(rule.startIndex);
    if (load !== undefined) return use(load[0], 'style-from', load[1]);
    if (keyword !== '@reference' && keyword !== '@config' && keyword !== '@plugin') return;
    if (dropped(rule) || rule.children.some((child) => child.isMissing)) return;
    const [string, ...after] = partsOf(rule).slice(1);
    if (keyword === '@reference') {
      // A second string, or the next at-rule when the `;` is missing, is no condition of an import.
      if (after.some((part) => part.type === 'string' || part.type === 'raw_text' || part.type === 'declaration_block')) return;
      return use(stringAddress(string), 'style-import');
    }
    // Tailwind refuses both inside a block. Only `@plugin` takes a block of its own, with options.
    const options = keyword === '@plugin' && after.length === 1 && after[0]!.type === 'declaration_block';
    if (atTop.has(rule.startIndex) && (after.length === 0 || options)) use(stringAddress(string), 'style-tool');
  };

  /** The address after a `from` of `composes`, or in an `:import()`. */
  const named = (from: Node, rest: readonly Node[]): void => {
    const [first] = rest;
    if (rest.length === 1 && first!.type === 'string') {
      if (!rewritten(first!)) use(stringAddress(first), 'style-from');
      return;
    }
    const definition = rest.length === 1 ? definitions.get(first!.text) : undefined;
    use(definition ?? written(rest), 'style-from', definition && from);
  };

  const composes = (declaration: Node): void => {
    if (declaration.firstChild?.text.toLowerCase() !== 'composes' || dropped(declaration)) return;
    for (const segment of segments(partsOf(declaration).slice(1).filter((part) => part.type !== 'important'))) {
      // The first name may be `from` itself.
      const at = segment.findIndex((part, i) => i > 0 && isWord(part, 'from'));
      if (at > 0) named(segment[at]!, segment.slice(at + 1));
    }
  };

  const variable = (call: Node): void => {
    if (call.firstChild?.text !== 'var') return;
    const args = call.lastChild!;
    let parts = partsOf(args);
    if (parts[0]?.type === 'argument') parts = partsOf(parts[0]);
    const [name, from, ...rest] = segments(parts)[0]!;
    if (name?.text.startsWith('--') && /^from$/i.test(from?.text ?? '') && !dropped(call)) use(written(rest), 'style-from');
  };

  // A `var()` counts in the value of a declaration, not in a condition of `@supports`.
  let declared = 0;
  let next = 0;
  const icss = (before: number): void => {
    for (; next < imports.length && imports[next]!.startIndex < before; next++) {
      const rule = imports[next]!;
      const selectors = rule.firstNamedChild;
      const selector = selectors?.namedChildCount === 1 ? selectors.firstNamedChild! : undefined;
      if (selector?.type !== 'pseudo_selector' || !/^:import\((?!\s)/.test(selectors!.text) || dropped(rule)) continue;
      const args = selector.namedChildren.find((child) => child.type === 'selector_arguments');
      const parts = args === undefined ? [] : partsOf(args);
      if (parts.length === 1) named(parts[0]!, parts);
    }
  };
  for (const node of nodes) if (node.type === 'at_rule' && node.firstChild?.text.toLowerCase() === '@value') value(node);
  for (const node of nodes) {
    icss(node.startIndex);
    if (node.type === 'at_rule') atRule(node);
    else if (node.type === 'call_expression') {
      if (node.startIndex < declared) variable(node);
    } else {
      declared = Math.max(declared, node.endIndex);
      composes(node);
    }
  }
  icss(Infinity);
  return out;
}
