import type { Start } from './lines.mjs';
import type { StyleAnswer } from './types.mjs';
export declare const SPACE: Set<string>;
/** What may follow the string of a url(): comments and url modifiers, `integrity("…")`. Each branch starts with another character and takes all it can, so the match is linear. */
export declare const AFTER_STRING: RegExp;
/** The escape whose backslash stands before `at`: what it reads as, and where it ends. */
export declare function escapeAt(text: string, at: number): [string, number];
/** The string that opens at the start of `text`: its value and the place behind its closing quote; undefined when it has none on its line. */
export declare function stringAtStart(text: string): [string, number] | undefined;
export declare function unquoted(body: string): string | undefined;
/** Whether a tool puts the value of a name of `@value` into `text`: it replaces a whole word wherever one stands, in a string and in a `url()` too. */
export declare const valueNamed: (names: {
    size: number;
    has(name: string): boolean;
}, text: string) => boolean;
export declare const isQuoted: (text: string) => boolean;
/** Where the character `offset` of `text` stands, `text` being the source from `start` on. */
export declare function placeIn(start: Start, text: string, offset: number): Start;
/** One answer from every reading that finds something: the file they agree on, or all their files. A reading that leaves the repository, or finds a file Runes cannot see, may lead anywhere. */
export declare function agreed(readings: StyleAnswer[]): StyleAnswer;
