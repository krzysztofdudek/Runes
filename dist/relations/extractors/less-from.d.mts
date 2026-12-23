import { type DetectedDep, type ParsedFile } from './types.mjs';
/**
 * What CSS Modules and Tailwind write: `composes … from`, `@value … from`, `:import()`, `var(--x from …)`, `@reference`, `@config`.
 *
 * Less writes these out and the tools read its output, so a variable in the address is one Less works out, and a string behind `~` loses its quotes and names no file.
 */
export declare function lessFromUses(file: ParsedFile): DetectedDep[];
