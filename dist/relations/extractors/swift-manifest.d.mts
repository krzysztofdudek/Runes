/**
 * The targets and the local packages a `Package.swift` writes, read as text: the manifest is a program, and it is never run. What is read is the table "What is read in a manifest" of docs/languages/swift.md. Every walk is one pass with a stack of its own, so the work grows with the text.
 */
export type SwiftTargetKind = 'target' | 'executableTarget' | 'testTarget' | 'macro' | 'plugin' | 'systemLibrary';
export interface SwiftManifestTarget {
    kind: SwiftTargetKind;
    /** The name as written, when it is a plain string. */
    name?: string;
    /** The name an `import` writes. */
    module?: string;
    /** `path:` as written; null when it is written and is no plain string. */
    path?: string | null;
    /** The plain strings of `exclude:`. */
    exclude: string[];
    /** The plain strings of `sources:`; absent when the call has no `sources:`. */
    sources?: string[];
    /** `publicHeadersPath:` as written; null when it is written and is no plain string. */
    publicHeadersPath?: string | null;
    /** False when the name or the path is no plain string, or a label is not one the Package Manager knows. */
    known: boolean;
    /** Whether the call holds a name and nothing else, as a dependency kept in a variable does. */
    bare: boolean;
    line: number;
}
export interface SwiftManifest {
    targets: SwiftManifestTarget[];
    /** Every `.package(path:)`; the path is null when it is no plain string. */
    packages: Array<{
        path: string | null;
        line: number;
    }>;
    /** Every place that holds something the text does not say, in the order of the text. */
    unreadable: Array<{
        line: number;
        column: number;
        what: string;
    }>;
}
/** The targets and local packages written in `text`, the text of a `Package.swift`. */
export declare function parseSwiftManifest(text: string): SwiftManifest;
