import type { Node } from 'web-tree-sitter';
import type { DependencyExtractor } from './types.mjs';
import { type ShellValue } from './shell-path.mjs';
/**
 * A walk of a script in the order it runs, keeping the values of its variables and the current folder, and handing out every command it meets. What a command uses is not decided here.
 */
/** One word of a command: the text as written, what it is worth where the command runs, and the line it starts on. */
export interface ShellWord {
    readonly node: Node;
    readonly text: string;
    readonly value: ShellValue;
    readonly line: number;
}
export interface ShellAssignment {
    readonly name: string;
    readonly word: ShellWord;
}
export interface ShellCommand {
    readonly node: Node;
    /** The name first, then the arguments. A command that only assigns has none. */
    readonly words: readonly ShellWord[];
    readonly assignments: readonly ShellAssignment[];
    /** The folder the shell stands in when it runs the command. */
    readonly folder: ShellValue;
    /** The folder bats counts `load` from: the script's in a `.bats` file and in `setup_suite.bash`, unknown anywhere else. */
    readonly testFolder: ShellValue;
    /** The names of the functions the file defines. */
    readonly functions: ReadonlySet<string>;
}
export interface ShellScript {
    readonly path: string;
    readonly content: string;
    readonly language: string;
}
/**
 * Walks the script and calls `onCommand` for every command the shell can run, those of functions and of tests of bats after the top level. No step recurses: nesting of any depth costs no stack.
 */
export declare function walkShellScript(root: Node, script: ShellScript, onCommand: (command: ShellCommand) => void): void;
export declare const shellExtractor: DependencyExtractor;
