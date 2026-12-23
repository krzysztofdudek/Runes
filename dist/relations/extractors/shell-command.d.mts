import { type ShellPath } from './shell-path.mjs';
import type { ShellCommand, ShellWord } from './shell.mjs';
/**
 * "What is a use" of docs/languages/shell.md for the commands themselves: `source` and `.`, a script or a program named by its path, shells and interpreters, and the words that run another command.
 */
/** What one command reads or runs: the path it names. */
export interface ShellRun {
    readonly word: ShellWord;
    readonly path: ShellPath;
}
/** The command that runs once the words in front of it are taken off. */
export interface ShellCall {
    /** The word that names it; undefined where the words in front name no command. */
    readonly name: ShellWord | undefined;
    readonly args: readonly ShellWord[];
    /** Whether the shell itself runs it, so that `source`, `.` or `load` of the shell can stand there. */
    readonly inShell: boolean;
    /** Whether only `builtin`, `command` or `time` stand in front, or nothing. */
    readonly behind: ReadonlySet<string>;
}
/** Takes the words that run another command off the front. `bats` says that `run` is one of them. */
export declare function calledBy(words: readonly ShellWord[], bats: boolean): ShellCall;
/** What the command reads or runs. */
export declare function commandUse(command: ShellCommand, bats: boolean): ShellRun | undefined;
