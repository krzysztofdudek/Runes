// Two numbers of a WebAssembly function decide how much memory V8 takes to optimize it, and both are read from the bytes, so no busy computer and no version of Node changes them.
//
// How many jumps lead to one place: V8 (Turboshaft, in Node 24) keeps at such a place one slot per jump for every value the jumps bring, and a lexer brings a few with each, so the memory grows with the square of the jumps, whatever the size of the function: at 47 KB of code, 12 MiB with 400 jumps to one place and 58 MiB with 1,600.
//
// The share of its instructions that read or write memory: tree-sitter turns the compiler's optimizer off for a lexer of more than 300 states, and such a lexer keeps its variables in memory. Of the instructions of a lexer built so, 20 to 25 in 100 touch memory, and of any other at most 5. The jumps alone do not tell the two apart: C# had 740 without the optimizer, Less has 996 and C++ 991 with it.

/** The most jumps one place of a function may take. Less has the most of the optimized lexers, 996, and C++ 991; before, CSS had 2,510 and cost V8 670 MiB, Kotlin 2,192 and 579, C++ 1,823 and 488. */
const MOST_JUMPS = 1100;

/** A function with this many jumps to one place is taken for a lexer; a small function may touch memory often and cost nothing. */
const JUMPS_OF_A_LEXER = 100;
const UNOPTIMIZED_SHARE = 0.1;

/** Files their authors build without the optimizer and Runes takes as they are, with the most jumps each may have: bash has 1,102 and costs V8 155 MiB, c has 660 and costs 53. */
const BUILT_UNOPTIMIZED = { bash: 1200, c: 800 };

/** What is wrong with the lexers of a grammar file, one line each; an empty list when V8 can optimize them in little memory. */
export function lexerFaults(language, bytes) {
  const lexers = functionsOf(bytes).filter((f) => f.jumps >= JUMPS_OF_A_LEXER);
  const unoptimized = lexers.filter((f) => f.memoryShare > UNOPTIMIZED_SHARE);
  const known = Object.hasOwn(BUILT_UNOPTIMIZED, language);
  const most = known ? BUILT_UNOPTIMIZED[language] : MOST_JUMPS;
  const faults = lexers.filter((f) => f.jumps > most).map((f) => `${f.jumps} jumps lead to one place of a function, more than ${most}: V8 takes hundreds of MiB to optimize it`);
  if (!known) faults.push(...unoptimized.map((f) => `a lexer of ${f.size} bytes was built with the compiler's optimizer off: give the pin's source optimizedLexer`));
  else if (unoptimized.length === 0) faults.push('its lexers are optimized now: take it out of BUILT_UNOPTIMIZED');
  return faults;
}

const PLAIN = (op) => op <= 0x01 || op === 0x05 || op === 0x1a || op === 0x1b || op === 0xd1 || (op >= 0x45 && op <= 0xc4);
const ONE_NUMBER = (op) => op === 0x10 || (op >= 0x20 && op <= 0x26) || (op >= 0x3f && op <= 0x42) || op === 0xd0 || op === 0xd2;

/** Every function of a WebAssembly file: its size, the most jumps that lead to one place in it (`br`, `br_if`, every entry of a `br_table`, `return`), and the share of its instructions that read or write memory. */
export function functionsOf(bytes) {
  let at = 8;
  const found = [];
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
      let jumps = 0;
      let instructions = 0;
      let memory = 0;
      const jump = (depth) => { jumps = Math.max(jumps, ++open[open.length - 1 - depth]); };
      while (at < end) {
        const op = bytes[at++];
        instructions++;
        if (op >= 0x28 && op <= 0x3e) memory++;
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
      found.push({ size: length, jumps, memoryShare: memory / instructions });
    }
  }
  return found;
}
