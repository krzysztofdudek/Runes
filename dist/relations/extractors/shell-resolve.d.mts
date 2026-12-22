/**
 * The file a path of a shell script names, by the steps of "Which file a path names" in docs/languages/shell.md.
 *
 * `specifier` is the path from where it starts and `callForm` says where that is: `'script-file'`, `'script-root'`, `'script-process'`, `'script-part'` or `'computed'`. A use without one of these has no known start and is never followed.
 */
export interface ShellFiles {
    /** Whether the project holds this file under exactly this case. */
    isFile(repoRelPosix: string): boolean;
    /** True when the caller excludes this repo-relative POSIX path. */
    isExcluded?(repoRelPosix: string): boolean;
    /** Every file of the project with this last name, sorted. */
    filesNamed(name: string): readonly string[];
}
type Miss = 'outside' | 'unfollowed' | {
    split: string[];
};
export declare function resolveShellPath(specifier: string, fromFile: string, callForm: string | undefined, files: ShellFiles): string | undefined;
/** Why a path bound no file, asked only after {@link resolveShellPath} answered undefined for the same arguments. `{ split }` holds the files, sorted, that the path fits. */
export declare function explainShellMiss(specifier: string, fromFile: string, callForm: string | undefined, files: ShellFiles): Miss;
export {};
