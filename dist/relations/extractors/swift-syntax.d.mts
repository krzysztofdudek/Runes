/**
 * What a node of a Swift tree writes: names without backticks, type names by segments, module selectors, attributes, access, imports, and the key of the place a node stands in. The reader of declarations and the reader of uses share it, so that both write a name and a place in one way (swift-facts.mts holds the text of both).
 */
import type { Node } from 'web-tree-sitter';
import type { LineOf } from './lines.mjs';
import type { SwiftAccess, SwiftImport, SwiftSegment, SwiftWritten } from './swift-facts.mjs';
/** One segment of a written type, with the node that writes it, so that a use gets its line. */
export interface SwiftNamePart {
    name: string;
    node: Node;
}
/** A type as a file writes it: `M::A.B<C>` is module `M`, segments `A` and `B`. */
export interface SwiftTypePath {
    module?: string;
    names: SwiftNamePart[];
}
/** Where a node stands. `key` holds the segments around it; `local` is true inside code (a function, a closure, a block), where a type gets a `local <line>` segment; `lost` is true below an extension whose type no name can say, where nothing is recorded. */
export interface SwiftPlace {
    readonly key: readonly SwiftSegment[];
    readonly local: boolean;
    readonly lost?: true;
    readonly depth?: number;
}
export declare const SWIFT_TOP: SwiftPlace;
/** The declarations whose body holds members and nested types, by node type. */
export declare const SWIFT_TYPE_KINDS: ReadonlyMap<string, 'struct' | 'class' | 'enum' | 'actor' | 'protocol'>;
export declare const swiftName: (node: Node) => string;
export declare const swiftTooDeep: (place: SwiftPlace, node: Node) => boolean;
/** The segments of the place a declaration called `name` has, `node` being the declaration. */
export declare function swiftDeclaredAt(place: SwiftPlace, node: Node, name: string, lineOf: LineOf): SwiftSegment[];
/**
 * The place the children of `node` stand in, when it differs from the place of `node`: inside a type the type, inside an extension the extension, inside anything that is not a container of declarations code. Both the record and `within` of a use are `swiftKey(place.key)`.
 */
export declare function swiftEnter(place: SwiftPlace, node: Node, lineOf: LineOf): SwiftPlace | undefined;
export declare const swiftWithin: (place: SwiftPlace) => SwiftWritten;
/** A branch of `#if false` (or `#elseif false`): the compiler reads none of it. */
export declare function swiftDeadBranch(node: Node): boolean;
/** The names of the attributes of a declaration, without `@` (`testable`, `_exported`). */
export declare function swiftAttributes(node: Node): string[];
/** The access a declaration writes for itself, undefined when it writes none. `private(set)` says only who writes, so it is no access here. */
export declare function swiftAccess(node: Node): SwiftAccess | undefined;
/** Whether a member is one of the type itself: `static`, or `class`, which a subclass may override. */
export declare function swiftStatic(node: Node): boolean;
/** A type that names one thing by segments: `A`, `M::A.B`, `A<C>.B`, `(A).B`; `[C].B` is `Swift.Array.B`. Undefined for any other type. */
export declare function swiftTypePath(type: Node): SwiftTypePath | undefined;
/** The written names a type stands for: each part of `A & B`, what `any`, `some` and attributes wrap; none for a tuple, a function, a metatype or a suppressed `~P`. */
export declare function swiftTypesNamed(type: Node): SwiftWritten[];
/** The written name of the type an `extension` extends, undefined when it names no one type. */
export declare function swiftExtendedName(node: Node): SwiftWritten | undefined;
/** What `where Self: Q` says `Self` must be. `Self == S` is none: the compiler looks no name up in `S` for it. */
export declare function swiftSelfTypes(node: Node): SwiftWritten[];
/** What a type declaration or an extension inherits from: the list after the colon, and in a protocol `where Self: P`. */
export declare function swiftSupers(node: Node): SwiftWritten[];
/** The type parameters a declaration writes. */
export declare function swiftTypeParameters(node: Node): string[];
/** An `import`: its path, the kind it asks for, and its attributes. */
export declare function swiftImport(node: Node): SwiftImport | undefined;
