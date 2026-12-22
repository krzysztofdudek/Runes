import { type DetectedDep, type ParsedFile } from './types.mjs';
/**
 * What CSS Modules and Tailwind write: `composes … from`, `@value … from`, `:import()`, `var(--x from …)`, `@reference`, `@config` and `@plugin`. A form a tool refuses or reads another way gives nothing.
 *
 * `@value v: "a.css"` is a name for a later `from v` of the same file, as postcss-modules-values replaces it: the definition in force where the `from` stands counts. A name that is given anything but one string, or is taken from another file, names no address any more.
 */
export declare function cssFromUses(file: ParsedFile): DetectedDep[];
