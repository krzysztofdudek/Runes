import { type DetectedDep, type ParsedFile } from './types.mjs';
/** Every name `@value` gives in a sheet. */
export declare function valueNames(file: ParsedFile): ReadonlySet<string>;
/**
 * What CSS Modules and Tailwind write: `composes … from`, `@value … from`, `:import()`, `var(--x from …)`, `@reference`, `@config` and `@plugin`.
 *
 * `@value v: "a.css"` is a name for a `from v` of the same file, as postcss-modules-values replaces it: `@value … from v` takes the definition in force where it stands, and every other place the last one of the file, wherever it stands. A name that is given anything but one string or another such name, or is taken from another file, names no address.
 */
export declare function cssFromUses(file: ParsedFile): DetectedDep[];
