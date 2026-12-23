import type { Node } from 'web-tree-sitter';
import { type ShellRun } from './shell-command.mjs';
import { type ShellPath } from './shell-path.mjs';
import type { ShellCommand, ShellWord } from './shell.mjs';
/** The `source=` in force at a place of the file: that of the innermost command below such a line. The stretches, in the order of their starts, are nested or apart. */
export declare function sourceLines(root: Node, content: string): (at: number) => string | undefined;
/** The path a `source=` line names, counted from the folder the shell stands in. */
export declare function sourcePath(command: ShellCommand, source: string): ShellPath;
/** Whether the command reads a file with `source` or `.` of the shell itself. */
export declare function isSource(command: ShellCommand, bats: boolean): boolean;
/** `load x` of bats: the word, and its two readings, `x.bash` and then `x`. */
export declare function loadUse(command: ShellCommand, bats: boolean): {
    word: ShellWord;
    paths: readonly ShellPath[];
} | undefined;
/** `install=x` of a PKGBUILD: the script of the package, beside the PKGBUILD. */
export declare function installUses(command: ShellCommand): ShellRun[];
