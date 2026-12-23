/**
 * The names one Swift file binds by itself around a node: type parameters, values, types of a function (docs/languages/swift.md, "No use"). A name bound there is never a use of another file's. It reads the tree alone.
 *
 * WHERE A NAME HOLDS is a span of the file's text. A type parameter holds in all of the declaration that writes it. A function or a type written in code holds in the whole block. So does a constant or a variable, which costs a use: before its declaration, and in its own value (`let Order = Order.load()`), the compiler takes the one of another file. What a condition binds holds after the condition, in the body it opens, and not in the value it is taken from; what `guard` binds holds after it, to the end of its block; a parameter holds in the body, a captured name and a parameter of a closure after its signature.
 *
 * Only a type parameter and a type written in code hide a name in the place of a type.
 */
import type { Node } from 'web-tree-sitter';
import type { LineOf } from './lines.mjs';
/** The forms of a use, as `callForm` carries them. */
export type SwiftForm = 'swift-type' | 'swift-value' | 'swift-key-path' | 'swift-extended' | 'swift-attribute' | 'swift-macro' | 'swift-declaration' | 'swift-module' | 'swift-environment';
/** A use as a reader finds it: the node is the one whose line it has. */
export interface SwiftFound {
    form: SwiftForm;
    written: string;
    node: Node;
}
/** A visit of a node: `field` is the name of the field it has in its parent. */
export type SwiftVisit<S> = (node: Node, scope: S, field: string | null, parent: Node | undefined) => S | false;
/** Visits `root` and every node below it in document order, without recursion. The visitor gives the scope of the node's children, or `false` to pass them over. */
export declare function walkFields<S>(root: Node, initial: S, visit: SwiftVisit<S>): void;
/** `for case …`: its pattern is that of a `case`, where only a name under `let` or `var` is bound. */
export declare const swiftForCase: (node: Node) => boolean;
export interface SwiftBindings {
    /** Whether the file binds `name` itself at the text index `at`, in the place of a type or in an expression. */
    binds(name: string, at: number, position: 'type' | 'value'): boolean;
}
export declare function swiftBindings(root: Node, lineOf: LineOf, count?: () => void): SwiftBindings;
