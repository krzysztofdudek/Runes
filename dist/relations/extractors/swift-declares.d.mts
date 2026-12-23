/**
 * The record of one Swift file: what it declares, extends and imports, and which names an error may hide (docs/languages/swift.md, "What declares a name" and "Damaged files"). It reads the tree alone.
 *
 * WHAT IS RECORDED. Every type, alias and associated type, under the key of its place; every extension, with its members and the types in it; functions, variables and macros of the file; methods, properties and `enum` cases as members. A type declared in code is recorded under the line it starts on. Nothing is taken from under an `ERROR` node or from a branch of `#if false`.
 *
 * ACCESS is the one that holds: what the declaration writes, else what its extension writes, its protocol or, for a case, its `enum` has, else `internal`.
 *
 * DAMAGE. What the file declares at its top after the first error is only possible, with everything inside it: after an error a member of a type can read as a declaration of the file. So is a declaration with an error before its name. Those names go to `unseen` and are not declared. A type or an extension with an error holds every name of its text in its own `unseen`. That text is scanned once for each damaged type around it, so the types inside damaged types share a budget of a few times the file; a type past it is not recorded and its name stays unseen.
 */
import type { Node } from 'web-tree-sitter';
import type { LineOf } from './lines.mjs';
import type { SwiftFileFacts } from './swift-facts.mjs';
/** Called for each node visited, and with the length of each text scanned for names: what the work is counted in. */
export type SwiftCount = (steps?: number) => void;
export declare function swiftFileFacts(root: Node, lineOf: LineOf, count?: SwiftCount): SwiftFileFacts;
