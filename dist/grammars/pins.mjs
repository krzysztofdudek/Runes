import { LANGUAGES } from './languages.mjs';
/** The pins of a list of ids, each once, in the manifest's order, and the ids that have none. An id without a pin of its own name stands for the pin of the grammar file its row of the language table names. */
export function pinsOfIds(manifest, ids) {
    const found = new Set();
    const unknown = [];
    for (const id of ids) {
        const wasmFile = Object.hasOwn(LANGUAGES, id) ? LANGUAGES[id]?.wasmFile : undefined;
        const pin = manifest.grammars.find((g) => g.language === id) ?? manifest.grammars.find((g) => g.wasmFile === wasmFile);
        if (pin === undefined)
            unknown.push(id);
        else
            found.add(pin);
    }
    return { pins: manifest.grammars.filter((g) => found.has(g)), unknown: [...new Set(unknown)] };
}
