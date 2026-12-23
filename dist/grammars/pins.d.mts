import type { GrammarManifest, GrammarPin } from './manifest.mjs';
/** The pins of a list of ids, each once, in the manifest's order, and the ids that have none. An id without a pin of its own name stands for the pin of the grammar file its row of the language table names. */
export declare function pinsOfIds(manifest: GrammarManifest, ids: readonly string[]): {
    pins: GrammarPin[];
    unknown: string[];
};
