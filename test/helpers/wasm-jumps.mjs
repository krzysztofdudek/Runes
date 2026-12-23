// What decides how much memory V8 takes to optimize a WebAssembly function: how many jumps lead to one place in it. V8 (Turboshaft, in Node 24) keeps at such a place one slot per jump for every value the jumps bring, and a lexer brings a few with each, so the memory grows with the square of the jumps, whatever the size of the function: at 47 KB of code, 12 MiB with 400 jumps to one place and 58 MiB with 1,600. A number read from the bytes, so no busy computer and no version of Node changes it.

/** The most jumps one place of a function may take. The highest of the pins, bash with 1,102, costs 155 MiB for a moment; CSS as tree-sitter builds it by itself has 2,510 and cost 670 MiB, Kotlin 2,192 and 579, C++ 1,823 and 488. */
export const MAX_JUMPS_TO_ONE_PLACE = 1200;

const PLAIN = (op) => op <= 0x01 || op === 0x05 || op === 0x1a || op === 0x1b || op === 0xd1 || (op >= 0x45 && op <= 0xc4);
const ONE_NUMBER = (op) => op === 0x10 || (op >= 0x20 && op <= 0x26) || (op >= 0x3f && op <= 0x42) || op === 0xd0 || op === 0xd2;

/** The most jumps that lead to one place, over all functions of a WebAssembly file: `br`, `br_if`, every entry of a `br_table`, `return`. */
export function mostJumpsToOnePlace(bytes) {
  let at = 8;
  let most = 0;
  const number = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at++];
      value += (byte & 127) * 2 ** shift;
      if (byte < 128) return value;
    }
  };
  while (at < bytes.length) {
    const section = bytes[at++];
    const size = number();
    if (section !== 10) { at += size; continue; }
    for (let functions = number(); functions > 0; functions--) {
      const length = number();
      const end = at + length;
      for (let locals = number(); locals > 0; locals--) { number(); at++; }
      const open = [0];
      const jump = (depth) => { most = Math.max(most, ++open[open.length - 1 - depth]); };
      while (at < end) {
        const op = bytes[at++];
        if (op >= 0x02 && op <= 0x04) { number(); open.push(0); }
        else if (op === 0x0b) open.pop();
        else if (op === 0x0c || op === 0x0d) jump(number());
        else if (op === 0x0e) for (let entries = number() + 1; entries > 0; entries--) jump(number());
        else if (op === 0x0f) jump(open.length - 1);
        else if (op === 0x11 || (op >= 0x28 && op <= 0x3e)) { number(); number(); }
        else if (op === 0x1c) for (let types = number(); types > 0; types--) at++;
        else if (op === 0x43) at += 4;
        else if (op === 0x44) at += 8;
        else if (op === 0xfc) {
          const wide = number();
          if (wide >= 8) number();
          if (wide === 8 || wide === 10 || wide === 12 || wide === 14) number();
        } else if (ONE_NUMBER(op)) number();
        else if (!PLAIN(op)) throw new Error(`byte ${at - 1}: the instruction 0x${op.toString(16)} is not one this reader knows`);
      }
      if (at !== end || open.length !== 0) throw new Error(`byte ${at}: a function was not read to its end`);
    }
  }
  return most;
}
