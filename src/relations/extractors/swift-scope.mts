/**
 * The names one Swift file binds by itself around a node: type parameters, values, types of a function (docs/languages/swift.md, "No use"). A name bound there is never a use of another file's. It reads the tree alone.
 *
 * WHERE A NAME HOLDS is a span of the file's text. A type parameter holds in all of the declaration that writes it. A constant, a variable, a function or a type written in code holds in the whole block, since the compiler refuses a use of another one of that name before it. What a condition binds holds after the condition, in the body it opens, and not in the value it is taken from; what `guard` binds holds after it, to the end of its block; a parameter holds in the body, a captured name and a parameter of a closure after its signature.
 *
 * Only a type parameter and a type written in code hide a name in the place of a type.
 */
import type { Node } from 'web-tree-sitter';
import { walkScoped } from './scope-walk.mjs';
import type { LineOf } from './lines.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftEnter, swiftName, swiftTypeParameters, type SwiftPlace } from './swift-syntax.mjs';

/** The forms of a use, as `callForm` carries them. */
export type SwiftForm = 'swift-type' | 'swift-value' | 'swift-extended' | 'swift-attribute' | 'swift-macro' | 'swift-declaration' | 'swift-module' | 'swift-environment';

/** A use as a reader finds it: the node is the one whose line it has. */
export interface SwiftFound { form: SwiftForm; written: string; node: Node }

/** A visit of a node: `field` is the name of the field it has in its parent. */
export type SwiftVisit<S> = (node: Node, scope: S, field: string | null, parent: Node | undefined) => S | false;

/** Visits `root` and every node below it in document order, without recursion. The visitor gives the scope of the node's children, or `false` to pass them over. */
export function walkFields<S>(root: Node, initial: S, visit: SwiftVisit<S>): void {
  const cursor = root.walk();
  try {
    const scopes: S[] = [initial];
    const nodes: Node[] = [];
    let depth = 0;
    for (;;) {
      const node = cursor.currentNode;
      nodes[depth] = node;
      const below = visit(node, scopes[depth]!, depth === 0 ? null : cursor.currentFieldName, nodes[depth - 1]);
      if (below !== false && cursor.gotoFirstChild()) {
        scopes[++depth] = below;
        continue;
      }
      while (depth > 0 && !cursor.gotoNextSibling()) {
        cursor.gotoParent();
        depth--;
      }
      if (depth === 0) return;
    }
  } finally {
    cursor.delete();
  }
}

/** The names a pattern binds. With `all` false only those under a `let` or a `var`: the other names of a `case` pattern are values it is matched against. */
function bound(pattern: Node, all: boolean): string[] {
  const out: string[] = [];
  walkFields<'bound' | 'matched'>(pattern, all ? 'bound' : 'matched', (node, state, field) => {
    if (node.type === 'identifier') {
      if (state === 'bound' && field !== 'name' && field !== 'label') out.push(swiftName(node));
      return false;
    }
    if (node.type === 'type_identifier' || node.type === 'qualified_type' || node.type === 'type_annotation') return false;
    return node.type === 'value_binding_pattern' ? 'bound' : state;
  });
  return out;
}

type Span = readonly [from: number, to: number];

/** Name → the spans it holds in, merged and in order once asked for. */
class Spans {
  private readonly spans = new Map<string, Span[]>();
  private merged = false;

  add(name: string, from: number, to: number): void {
    if (name === '' || to <= from) return;
    let list = this.spans.get(name);
    if (list === undefined) this.spans.set(name, (list = []));
    list.push([from, to]);
  }

  has(name: string, at: number): boolean {
    if (!this.merged) this.merge();
    const list = this.spans.get(name);
    if (list === undefined) return false;
    let low = 0;
    let high = list.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const [from, to] = list[mid]!;
      if (at < from) high = mid - 1;
      else if (at >= to) low = mid + 1;
      else return true;
    }
    return false;
  }

  private merge(): void {
    this.merged = true;
    for (const [name, list] of this.spans) {
      list.sort((a, b) => a[0] - b[0]);
      const out: Span[] = [];
      for (const [from, to] of list) {
        const last = out[out.length - 1];
        if (last !== undefined && from <= last[1]) out[out.length - 1] = [last[0], Math.max(last[1], to)];
        else out.push([from, to]);
      }
      this.spans.set(name, out);
    }
  }
}

export interface SwiftBindings {
  /** Whether the file binds `name` itself at the text index `at`, in the place of a type or in an expression. */
  binds(name: string, at: number, position: 'type' | 'value'): boolean;
}

/** The body of a statement or a declaration that has one. */
const bodyOf = (node: Node): Node | null => node.childForFieldName('consequence') ?? node.childForFieldName('body') ?? node.namedChildren.find((child) => child?.type === 'code_block') ?? null;

interface Code {
  place: SwiftPlace;
  /** The span of the block around: its local declarations hold in all of it. `end` is `Infinity` outside every block. */
  start: number;
  end: number;
}

const BLOCKS: ReadonlySet<string> = new Set(['code_block', 'closure_expression', 'switch_case']);

export function swiftBindings(root: Node, lineOf: LineOf, count: () => void = () => {}): SwiftBindings {
  const types = new Spans();
  const values = new Spans();
  const each = (names: readonly string[], from: number, to: number): void => {
    for (const name of names) {
      count();
      values.add(name, from, to);
    }
  };

  /** What `if`, `while` and `guard` bind: from the end of the condition that binds to `to`. */
  const conditions = (node: Node, to: number): void => {
    const list = node.childForFieldName('conditions');
    for (const condition of list?.namedChildren ?? []) {
      if (condition?.type === 'optional_binding_condition') {
        const pattern = condition.childForFieldName('pattern');
        if (pattern) each(bound(pattern, true), condition.endIndex, to);
      } else if (condition?.type === 'case_condition') {
        const pattern = condition.namedChild(0);
        if (pattern) each(bound(pattern, false), condition.endIndex, to);
      }
    }
  };

  const bind = (node: Node, scope: Code): void => {
    for (const name of swiftTypeParameters(node)) {
      types.add(name, node.startIndex, node.endIndex);
      values.add(name, node.startIndex, node.endIndex);
    }
    const type = node.type;
    if (type === 'if_statement' || type === 'if_expression' || type === 'while_statement') {
      const body = bodyOf(node);
      if (body) conditions(node, body.endIndex);
    } else if (type === 'guard_statement') {
      conditions(node, scope.end);
    } else if (type === 'for_statement') {
      const body = node.childForFieldName('body');
      const pattern = node.namedChildren.find((child) => child !== null && (child.type === 'identifier' || child.type.endsWith('pattern')));
      if (body && pattern) {
        const where = node.childForFieldName('condition');
        const names = bound(pattern, true);
        each(names, body.startIndex, body.endIndex);
        if (where) each(names, where.startIndex, where.endIndex);
      }
    } else if (type === 'switch_case' || type === 'catch_clause') {
      for (const item of node.namedChildren) {
        if (item?.type !== 'case_item') continue;
        const pattern = item.childForFieldName('pattern');
        if (pattern) each(bound(pattern, false), pattern.endIndex, node.endIndex);
      }
    } else if (type === 'closure_expression') {
      const signature = node.namedChildren.find((child) => child?.type === 'closure_signature');
      if (signature) closureNames(signature, node.endIndex);
    } else if (type === 'function_declaration' || type === 'initializer_declaration' || type === 'subscript_declaration' || type === 'macro_declaration') {
      const body = node.childForFieldName('body');
      const parameters = node.childForFieldName('parameters') ?? node.namedChildren.find((child) => child?.type === 'parameter_clause');
      if (body && parameters) {
        for (const parameter of parameters.namedChildren) {
          const name = parameter?.childForFieldName('local_name') ?? parameter?.childForFieldName('name');
          if (name) each([swiftName(name)], body.startIndex, body.endIndex);
        }
      }
    } else if (type === 'accessor_declaration') {
      const name = node.namedChildren.find((child) => child?.type === 'identifier');
      if (name) each([swiftName(name)], node.startIndex, node.endIndex);
    }
    if (scope.place.local) local(node, scope);
  };

  const closureNames = (signature: Node, to: number): void => {
    const from = signature.endIndex;
    for (const child of signature.namedChildren) {
      if (child === null) continue;
      if (child.type === 'identifier') each([swiftName(child)], from, to);
      else if (child.type === 'capture_list') {
        for (const item of child.namedChildren) {
          const name = item?.namedChild(0);
          if (name?.type === 'identifier') each([swiftName(name)], from, to);
        }
      } else if (child.type === 'closure_parameter_clause') {
        for (const parameter of child.namedChildren) {
          const name = parameter?.childForFieldName('local_name') ?? parameter?.childForFieldName('name');
          if (name) each([swiftName(name)], from, to);
        }
      }
    }
  };

  /** A declaration written in code: the block knows its name. */
  const local = (node: Node, scope: Code): void => {
    if (scope.end === Infinity) return;
    if (node.type === 'constant_declaration' || node.type === 'variable_declaration') {
      for (const binding of node.namedChildren) {
        const pattern = binding?.type === 'pattern_binding' ? binding.childForFieldName('pattern') : null;
        if (pattern) each(bound(pattern, true), scope.start, scope.end);
      }
      return;
    }
    const isType = SWIFT_TYPE_KINDS.has(node.type) || node.type === 'typealias_declaration';
    if (!isType && node.type !== 'function_declaration') return;
    const name = node.childForFieldName('name');
    if (name === null) return;
    if (isType) types.add(swiftName(name), scope.start, scope.end);
    values.add(swiftName(name), scope.start, scope.end);
  };

  walkScoped<Code>(root, { place: SWIFT_TOP, start: 0, end: Infinity }, (node, scope) => {
    count();
    if (node.type === 'ERROR') return false;
    bind(node, scope);
    const place = swiftEnter(scope.place, node, lineOf) ?? scope.place;
    if (BLOCKS.has(node.type)) return { place, start: node.startIndex, end: node.endIndex };
    return place === scope.place ? undefined : { ...scope, place };
  });

  return { binds: (name, at, position) => types.has(name, at) || (position === 'value' && values.has(name, at)) };
}
