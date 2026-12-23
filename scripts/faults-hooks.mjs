// Loaded into every process of a round of planted faults (NODE_OPTIONS names it, so the programs a test starts load it too): gives the changed modules of dist/ with their faults in them, switches one of them on, and notes which places are reached. Nothing on the disk changes. It prints nothing, because tests read what a program prints.
import { appendFileSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';

const dir = process.env.RUNES_FAULTS;
const { modules, count } = JSON.parse(readFileSync(path.join(dir, 'modules.json'), 'utf8'));

const reached = new Uint8Array(count);
const state = { on: Number(process.env.RUNES_FAULT ?? -1), reached, log: process.env.RUNES_FAULTS_LOG };
globalThis.__faults = state;
globalThis.__held = [];
globalThis.__fault = (n) => {
  if (reached[n] === 0) {
    reached[n] = 1;
    // Written at once: a program that is killed says nothing at its end.
    if (state.log !== undefined) appendFileSync(state.log, `${n}\n`);
  }
  return n === state.on;
};

registerHooks({
  load(url, context, next) {
    const name = modules[url.split('?')[0]];
    return name === undefined ? next(url, context) : { format: 'module', source: readFileSync(path.join(dir, name), 'utf8'), shortCircuit: true };
  },
});
