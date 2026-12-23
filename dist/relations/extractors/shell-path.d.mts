/**
 * What a word of a script is as a path: its text without quotes, and where it starts ("Where a path starts" in docs/languages/shell.md). Pure: what a variable or a `$( … )` is worth comes from the caller.
 */
/**
 * Where a value starts. `text`: it is its own text, relative to the folder the shell stands in unless it begins with `/`. `home`, `start` (the folder the shell was started in), `script` (the folder of the script) and `root`: a folder, with `up` levels above it and the text below, which is empty or begins with `/`. `file`: the script itself, the text being its name. `unknown`: a variable nobody knows; the text is what follows it. `nothing`: another program's output, or a form the text does not settle. It is carried on by every value made from it.
 */
export type ShellBase = 'text' | 'home' | 'start' | 'script' | 'file' | 'root' | 'unknown' | 'nothing';
export interface ShellValue {
    readonly base: ShellBase;
    readonly up: number;
    readonly text: string;
}
export type ShellCallForm = 'script-file' | 'script-root' | 'script-process' | 'script-part' | 'computed';
export interface ShellPath {
    readonly specifier: string;
    readonly callForm: ShellCallForm;
}
export declare const shellValue: (base: ShellBase, text?: string, up?: number) => ShellValue;
export declare const UNKNOWN: ShellValue;
export declare const NOTHING: ShellValue;
export declare const EMPTY: ShellValue;
export declare const SCRIPT_FOLDER: ShellValue;
/** The text without the `char` that ends it, down to `keep` characters. A regular expression anchored at the end reads a long run of `char` in the middle once from each of its places. */
export declare function trimEnd(text: string, char: string, keep?: number): string;
/** One value glued behind another. */
export declare function glue(a: ShellValue, b: ShellValue): ShellValue;
/** The value as the shell reads it in `folder`: a relative text goes under it. */
export declare function readFrom(folder: ShellValue, value: ShellValue): ShellValue;
/** The folder a `cd` to `value` leads to. */
export declare function folderAfter(folder: ShellValue, value: ShellValue): ShellValue;
/** What `realpath`, `readlink -f` and `pwd` print. Symbolic links are not followed. */
export declare function absolute(folder: ShellValue, value: ShellValue): ShellValue;
/** What `dirname` prints: the text without its last part. */
export declare function dirnameOf(v: ShellValue): ShellValue;
/** `${x%/}`. */
export declare function withoutEndSlash(v: ShellValue): ShellValue;
/**
 * The path a word names when the shell stands in `folder`, and where it starts. `written` is the word as the script has it, which is the specifier when nothing can be said.
 */
export declare function pathFrom(folder: ShellValue, value: ShellValue, written: string): ShellPath;
/** What the reader of a word asks of the script around it. */
export interface WordContext {
    /** The value of `$name`; `name` is a name, a digit or one of the special marks. */
    variable(name: string): ShellValue;
    /** The `$( … )` or backquotes that begin at this place of the word, with the place behind them. */
    substitution(at: number): {
        value: ShellValue;
        end: number;
    } | undefined;
    readonly zsh: boolean;
    /** What a bare `~` stands for. */
    readonly home: ShellValue;
}
/**
 * The value of one word as bash reads it: quotes and backslashes taken off, pieces glued together. `assigned` says the word is the value of an assignment, where nothing is split or matched against files.
 */
export declare function wordValue(raw: string, context: WordContext, assigned?: boolean): ShellValue;
