// How the tests of wide nodes decide that a read is linear. A node with very many direct children: the flat run of ERROR nodes a malformed file parses into, one string literal of millions of escapes, a file of thousands of top-level statements. Tree-sitter keeps neither a child index nor a parent pointer, so `node.child(i)` and `node.namedChild(i)` step from the first child on every call and `node.parent` searches down from the root past the earlier children of every ancestor; an extractor that asks either for each child costs the square of the number of children. Two counts hold that: the steps those accessors take over the full input stay within a multiple of its length, and all the work of the full input stays within a multiple of that of an eighth of it, which also covers what the extractor does beside the tree.
import assert from 'node:assert/strict';
import { withParsedFile, parsedFile } from './tree-sitter.mjs';
import { assertLinear, counted, SMALL, withinTreeSteps } from './work.mjs';

// Counts need no input large enough to be timed: this is some thousands of lines, where a square is thousands of times the linear work.
export const SIZE = 24_000;
// Room for a hundred parent reads at the end of a file, or a few passes over every child; a quadratic read takes thousands of times the file's length.
const STEPS_PER_CHARACTER = 100;
export const repeatTo = (unit, size) => unit.repeat(Math.floor(size / unit.length));
// Unterminated strings, one per line: every grammar reads them as one long flat run of ERROR nodes. A quote on one line closes the one on the line before, so an even and an odd number of lines give different trees, on which Kotlin does sixteen times as much work for a line: both sizes are even, 750 lines and 6 000.
export const malformed = (scale) => repeatTo('"a(\n', SIZE * scale);

const read = async (extractor, filePath, language, code) => {
  let out;
  await withParsedFile(filePath, code, (tree) => {
    const file = parsedFile(filePath, code, tree, language);
    const { value, steps } = counted(() => withinTreeSteps(tree.rootNode, STEPS_PER_CHARACTER * code.length, () => ({ uses: extractor.uses(file), declarations: extractor.declarations(file) })));
    out = { ...value.value, steps };
  });
  return out;
};

// `make(scale)` builds the input at `scale` times its full size; the result is that of the full read. The limit is twice what linear work gives, whatever the size of the small input.
export const readsLinearly = async (extractor, filePath, language, make, scale = SMALL) => {
  const [small, full] = [make(scale), make(1)];
  return assertLinear(() => read(extractor, filePath, language, small), () => read(extractor, filePath, language, full), 2 / scale);
};
