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
    /** The words taken off. */
    readonly behind: ReadonlySet<string>;
}
/** The text of a word as the shell looks a command up: quotes and backslashes aside. */
export declare const unquoted: (text: string) => string;
/** Takes the words that run another command off the front. `bats` says that `run` is one of them. A function of the file goes before a program or a builtin of its name, unless `builtin`, `command` or another program looks the name up: such a call names no command. */
export declare function calledBy({ words, functions }: ShellCommand, bats: boolean): ShellCall;
/** What the command reads or runs. */
export declare function commandUse(command: ShellCommand, bats: boolean): ShellRun | undefined;
