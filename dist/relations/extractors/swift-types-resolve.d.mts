import type { SwiftFileFacts, SwiftKind, SwiftMemberKind, SwiftWritten } from './swift-facts.mjs';
/** What a written name stands for: one type, or why none. */
export type SwiftBound = {
    type: SwiftType;
} | {
    why: 'outside' | 'unfollowed';
} | {
    why: 'ambiguous';
    files: string[];
};
/** A supertype from outside as `file` writes it, `''` where the source gives no name. */
export interface SwiftStranger {
    written: SwiftWritten | '';
    file: string;
}
/** What the types cannot tell from records alone. */
export interface SwiftWorld {
    /** The module of a file, undefined for a file in no target. */
    moduleOf(file: string): string | undefined;
    packageOf(file: string): string | undefined;
    /** How `file` sees the module `module`, which is not its own: by an import of its own or one passed on by `@_exported`, `testable` with `@testable`; undefined when it does not import it. */
    sight(file: string, module: string): 'public' | 'testable' | undefined;
    /** Whether the module of `file` loads `module`: any of its files imports it, or a module it loads does. The members of a type are seen through such an import of another file too. */
    loads(file: string, module: string): boolean;
    /**
     * The order of lookup for `written`, in the place of a type, at `within` of `file` (`''` at the top). It asks `types` back, which is called while `makeSwiftTypes` is still binding extensions, so it keeps no answer of its own. It binds an alias to the alias itself, not to what it stands for.
     */
    bind(written: SwiftWritten, file: string, within: string, types: SwiftTypes): SwiftBound;
}
/** One type, or what else one name in one place declares: every declaration of it (one per branch of an `#if`), none of its extensions. */
export interface SwiftType {
    readonly id: string;
    readonly name: string;
    /** The module that declares it: for a type an extension adds, the module of the extension. */
    readonly module: string | undefined;
    readonly kind: SwiftKind;
    /** The files that declare it, sorted. */
    readonly files: string[];
}
/** A member that is no type, where one is declared. */
export interface SwiftValue {
    file: string;
    kind: SwiftMemberKind;
}
export interface SwiftMemberAnswer {
    type?: SwiftType;
    /** The members of that name that are no types, when `values` were asked for. */
    values: SwiftValue[];
    /** The files of two or more types that fit; `type` is then absent. */
    ambiguous?: string[];
    /** A supertype from outside may hold the name too, unseen. */
    outside?: true;
    /** The supertypes from outside that `outside` comes from. */
    strangers?: SwiftStranger[];
    /** Something unread may hold the name: a damaged body, or a supertype that cannot be told. A search stops here unless `type` or `values` answer. */
    unfollowed?: true;
}
/** How a member is asked for: `protocols` looks into the protocols a type adopts (inside a protocol they are always looked into), `values` counts members that are no types. An expression asks for both, the place of a type for neither. */
export interface SwiftAsk {
    protocols: boolean;
    values: boolean;
    /** What the member is named on. A type (`Order.total`): a property of a value does not fit, a function does, because `Order.save` without a call is the function itself. A value, as in a key path (`\\Order.total`): nothing of the type itself fits. Without it every member does. */
    on?: 'type' | 'value';
}
/** The types a type stands for: itself, or what an alias leads to, several for `A & B` and for the branches of an `#if`. `library` names those from outside. */
export interface SwiftRefs {
    types: SwiftType[];
    library: SwiftWritten[];
    ambiguous?: string[];
    outside?: true;
    strangers?: SwiftStranger[];
    unfollowed?: true;
}
/** One type around a place, the innermost first. */
export interface SwiftAround {
    /** The key of this level in the file. */
    key: string;
    /** The type, or for an extension the types it extends; empty when the extended type is not the repository's. */
    types: SwiftType[];
    /** Its type parameters, for an extension those of the extended type and of the types around that one. */
    params: Set<string>;
    /** The extended type when it comes from outside, without the module: `Swift.Array` and `Array` are one. */
    library?: SwiftWritten;
    /** What `Self` must be in the extension. */
    self?: SwiftRefs;
    /** The type, or the extended type, cannot be told. */
    unfollowed?: true;
}
export interface SwiftTypes {
    /** The files whose record could not be read: they may declare anything. */
    readonly unknown: ReadonlySet<string>;
    /** The type `name` at the top of `module` that `file` may see. */
    top(module: string | undefined, name: string, file: string): SwiftType | undefined;
    /** The files of `module` that declare a function or a variable `name` at their top that `file` may see, or only the one of the two that `kind` says. */
    values(module: string | undefined, name: string, file: string, kind?: 'func' | 'value'): string[];
    /** The same for a macro `name`. */
    macros(module: string | undefined, name: string, file: string): string[];
    /** Whether a damaged file of `module` that `file` may see may declare `name` at its top. */
    unseen(module: string | undefined, name: string, file: string): boolean;
    /** The member `name` of `type`: its own, from any of its extensions, from its superclasses and, where asked, from its protocols. */
    member(type: SwiftType, name: string, file: string, ask: SwiftAsk): SwiftMemberAnswer;
    /** The member `name` the repository's extensions add to a type from outside that `file` writes as `written`. */
    library(written: SwiftWritten, name: string, file: string, on?: 'type' | 'value'): SwiftMemberAnswer;
    deref(type: SwiftType): SwiftRefs;
    /** The types around `within` of `file`, innermost first. A segment `local <line>` is no type. */
    around(file: string, within: string): SwiftAround[];
    /** How many declarations, members and candidates were looked at: what the work of a lookup is counted in. */
    readonly steps: number;
}
/**
 * An extension is bound as soon as its name leads to a type, and one bound later may bring a nearer type of that name. Such an extension moved: the types are put together again with it bound last, and if it moves again it cannot be told.
 */
export declare function makeSwiftTypes(records: ReadonlyMap<string, SwiftFileFacts | undefined>, world: SwiftWorld): SwiftTypes;
