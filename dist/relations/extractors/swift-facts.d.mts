/**
 * What one Swift file states, as the text of one key: `declarations()` writes `file\t<record>` and the resolver reads it back (docs/architecture.md, "Swift"). The one place that knows the text.
 *
 * A written name (`SwiftWritten`) is what a file writes where it names a type: the segments joined by `.`, after `<module>::` where the file writes a module selector. A key is where a declaration stands: segments joined by `+`, the outermost first. A segment is a type's name, `extension <written name>`, the same with what `Self` must be in that extension (`extension P where Q R`), or `local <line>` for what is declared in a function (`Card+local 12+Row`). A name is written without backticks and may hold any character Swift allows in one, so `+`, `.`, `:` and the space are written after a backslash, which no Swift name can hold.
 */
export type SwiftKind = 'struct' | 'class' | 'enum' | 'actor' | 'protocol' | 'typealias' | 'associatedtype' | 'macro' | 'func' | 'value';
/** Who sees a declaration: the file (`private`, `fileprivate`), the module, the package, everyone who imports the module. The reader writes the access that holds, with what an extension, a protocol or an `enum` gives. */
export type SwiftAccess = 'private' | 'internal' | 'package' | 'public';
export type SwiftMemberKind = 'value' | 'func' | 'case';
export type SwiftWritten = string;
/** A member that is no type: a property or `static let` (`value`), a method (`func`), an `enum` case. */
export interface SwiftMember {
    name: string;
    kind: SwiftMemberKind;
    access: SwiftAccess;
    static?: true;
}
export interface SwiftDeclaration {
    key: string;
    kind: SwiftKind;
    access: SwiftAccess;
    /** What a `typealias` stands for, each part of `A & B` by itself; empty for any other kind, and for an alias of no written name. */
    alias: SwiftWritten[];
    supers: SwiftWritten[];
    /** The names of its type parameters. */
    params: string[];
    members: SwiftMember[];
    /** Names its body may declare unseen, where the body has an error. */
    unseen: string[];
}
/** One `extension`: the types declared in it are declarations of the file, under the segment `extension <name>`. */
export interface SwiftExtension {
    name: SwiftWritten;
    /** What `where Self: Q` names, each part of `Q & R` by itself. Its names are seen in this extension alone, so the segment of the extension holds it too. */
    selfTypes: SwiftWritten[];
    supers: SwiftWritten[];
    members: SwiftMember[];
    unseen: string[];
}
export type SwiftImportKind = 'struct' | 'class' | 'enum' | 'protocol' | 'typealias' | 'func' | 'let' | 'var';
/** `import path`, or `import <kind> path`. `attributes` without `@` (`testable`, `_exported`). */
export interface SwiftImport {
    path: SwiftWritten;
    kind?: SwiftImportKind;
    attributes: string[];
}
export interface SwiftFileFacts {
    /** The file has an `ERROR` or a missing token. */
    damaged: boolean;
    /** Names it may declare unseen at its top. */
    unseen: string[];
    imports: SwiftImport[];
    declarations: SwiftDeclaration[];
    extensions: SwiftExtension[];
}
export declare function swiftWritten(names: readonly string[], module?: string): SwiftWritten;
export declare function swiftWrittenParts(written: SwiftWritten): {
    module?: string;
    names: string[];
};
export type SwiftSegment = string | {
    extension: SwiftWritten;
    selfTypes?: readonly SwiftWritten[];
} | {
    local: number;
};
export declare const swiftExtensionSegment: ({ name, selfTypes }: Pick<SwiftExtension, 'name' | 'selfTypes'>) => SwiftSegment;
export declare function swiftKey(segments: readonly SwiftSegment[]): string;
export declare function swiftKeySegments(key: string): SwiftSegment[];
export declare function encodeSwiftFacts(facts: SwiftFileFacts): string;
/** What `encodeSwiftFacts` wrote, or undefined for any other text: such a file is unknown, never read in part. */
export declare function decodeSwiftFacts(record: string): SwiftFileFacts | undefined;
