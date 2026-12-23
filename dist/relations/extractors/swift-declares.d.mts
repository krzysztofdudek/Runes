/**
 * The record of one Swift file: what it declares, extends and imports, and which names an error may hide (docs/languages/swift.md, "What declares a name" and "Damaged files"). It reads the tree alone.
 *
 * WHAT IS RECORDED. Every type, alias and associated type, under the key of its place; every extension, with its members and the types in it; functions, variables and macros of the file; methods, properties and `enum` cases as members. A type declared in code is recorded under the line it starts on. Nothing is taken from under an `ERROR` node or from a branch of `#if false`.
 *
 * ACCESS is the one that holds: what the declaration writes, else what its extension writes, its protocol or, for a case, its `enum` has, else `internal`.
 *
 * DAMAGE. What the file declares at its top after the first error is only possible, with everything inside it: after an error a member of a type can read as a declaration of the file. It is not declared, and its name goes to the `unseen` of the file. A type or an extension with an error holds every name of its text in its own `unseen`. That text is scanned once for each damaged type around it, so the types inside damaged types share a budget of a few times the file, and a type past it is not recorded.
 *
 * A type nested too deep (`swiftTooDeep`) is not read, and the file counts as damaged.
 *
 * The parser tells of a brace or a quote too few or too many only where they stop fitting, long after the place. After a `}` too few the next declarations read as parts of the one before, and after a `"""` too few as the text of a string, so in a damaged file each name that follows a declaring keyword anywhere in the text is `unseen`. After a `}` too many the rest of a type reads as declarations of the file, up to a `}` that closes nothing. So where the braces of a damaged body do not fit, or a `}` at the top closes nothing, only what stands ahead of the end of the first body in it is certain.
 */
import type { Node } from 'web-tree-sitter';
import type { LineOf } from './lines.mjs';
import type { SwiftFileFacts } from './swift-facts.mjs';
/** Called for each node visited, and with the length of each text scanned for names: what the work is counted in. */
export type SwiftCount = (steps?: number) => void;
export declare function swiftFileFacts(root: Node, lineOf: LineOf, count?: SwiftCount): SwiftFileFacts;
