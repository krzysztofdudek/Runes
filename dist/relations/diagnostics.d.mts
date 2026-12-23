/** A fact about the repository that resolution met and that explains an absence of edges: a configuration file it consulted and could not read, or a package entry that names a file the repository does not hold. Delivered through `ResolvePathOptions.onDiagnostic`. */
export interface RelationDiagnostic {
    /** A stable code, a string rather than a union so a later minor can add one. Today `config-unreadable`, `package-entry-missing` and `module-unknown`. */
    code: string;
    /** The repository-relative POSIX path of the file the diagnostic is about. */
    file: string;
    /** The 1-based line of the failure in the file as written, when known. Best effort, not part of the promise. */
    line?: number;
    /** The 1-based column of the failure in the file as written, when known. Best effort, not part of the promise. */
    column?: number;
    /** A sentence for a person. Best effort, not part of the promise. */
    message: string;
}
/** Reports one diagnostic; made by {@link makeDiagnosticSink}. */
export type DiagnosticSink = (code: string, file: string, message: string, offset?: {
    line: number;
    column: number;
}) => void;
/** The code for a configuration file that was consulted and does not parse. */
export declare const CONFIG_UNREADABLE = "config-unreadable";
/** The code for a package.json whose entry names a file that is not in the repository and gives no source: no tsconfig of the package maps it to one, or its tsconfigs map it to different sources. */
export declare const PACKAGE_ENTRY_MISSING = "package-entry-missing";
/** The code for a project whose files no manifest the resolver reads puts in a module; `file` is the project. */
export declare const MODULE_UNKNOWN = "module-unknown";
/**
 * A sink that hands each `(code, file)` pair to `onDiagnostic` once, synchronously, however often resolution consults the file again. One sink belongs to one resolver instance, like the resolver's other caches. Without a callback there is no sink, and the resolvers do not describe a failure (they ask the parsers for no position).
 */
export declare function makeDiagnosticSink(onDiagnostic: ((d: RelationDiagnostic) => void) | undefined): DiagnosticSink | undefined;
/** The 1-based line and column of the character at `offset` of `text`; an offset past the end is the position after the last character. */
export declare function lineColumnAt(text: string, offset: number): {
    line: number;
    column: number;
};
/** Where a failure lies in a file as written; both fields are absent when no position could be found. */
export type Failure = {
    line?: number;
    column?: number;
};
/** Where `JSON.parse` failed on `text`: the offset its message names (the message is read only where it ends in ` in JSON at position N`, so text quoted inside it cannot be mistaken for a position); the end of the text for the whole message "Unexpected end of JSON input"; for "Unexpected token 'X'", which names no position, the first token of `text` that cannot be JSON, but only when the character at that offset is the very one V8 quotes. undefined when none of these finds a place: the diagnostic then carries no position rather than a guessed one. */
export declare function failureOffset(error: unknown, text: string): number | undefined;
/** The failure of parsing `text` as strict JSON (no comments, as `JSON.parse` reads it; one leading byte order mark is skipped, as the readers do, and the position counts from after it, as an editor shows), or undefined when it parses. */
export declare function strictJsonFailure(text: string): Failure | undefined;
/** Reports `file` as unreadable at `at`, in the one wording every reader uses; with no position the file is reported without a line and column. */
export declare function reportUnreadable(sink: DiagnosticSink, file: string, at: Failure, what: string): void;
