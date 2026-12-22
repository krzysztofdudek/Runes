// The Rust questions the resolver asks of the pass's symbol table are answered in time that does not grow with the package. Nearly every file declares some keys (`mods:all`, and the item a common `use` brings in), so a question that searched the list of such a key would make the pass grow with the square of the package's files. Two things hold that, neither by the clock: the files the resolver reads out of the table's lists, and out of the repository, stay within a multiple of the package's files; and the processor time of the full package stays within a multiple of the time of an eighth of it.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeResolvePathToFile, SymbolTable, listedFileView } from '@chrisdudek/runes/relations';
import { assertCpuRatio, cheapest, cpu, SMALL } from '../../helpers/work.mjs';

const FILES = 16_000;
const PER_DIR = 100;
// A package of about `count` files: `src/lib.rs` brings in `Arc`, each directory's `mod.rs` declares its files and defines `helper` beside a leftover `helper.rs` it does not declare, and every file brings in `Arc` and `Missing`, which the root does not bind. Each file asks for the three, as the extractor's declarations would let the resolver answer them.
const build = (count) => {
  const table = new SymbolTable();
  const paths = ['Cargo.toml', 'src/lib.rs'];
  const asks = [];
  const declare = (file, ...keys) => keys.forEach((k) => table.declare('rust', k, file));
  declare('src/lib.rs', 'mods:all', 'item:Arc');
  for (let d = 0; paths.length < count; d++) {
    const dir = `src/d${d}`;
    declare('src/lib.rs', `mod:d${d}`, `modfile:d${d}`);
    paths.push(`${dir}/mod.rs`, `${dir}/helper.rs`);
    declare(`${dir}/mod.rs`, 'mods:all', 'item:helper');
    declare(`${dir}/helper.rs`, 'mods:all');
    for (let f = 0; f < PER_DIR - 2 && paths.length < count; f++) {
      const file = `${dir}/f${f}.rs`;
      paths.push(file);
      declare(`${dir}/mod.rs`, `mod:f${f}`, `modfile:f${f}`);
      declare(file, 'mods:all', 'item:Arc', 'item:Missing', `item:Item${f}`);
      asks.push([file, `${dir}/mod.rs`]);
    }
  }
  const files = new Map(paths.map((p) => [p, p === 'Cargo.toml' ? '[package]\nname = "big"\nedition = "2021"\n' : '']));
  return { table, files, asks };
};

const timed = (count) => {
  const { table, files, asks } = build(count);
  let read = 0;
  const filesFor = table.filesFor.bind(table);
  table.filesFor = (language, key) => {
    const found = filesFor(language, key);
    read += found.length;
    // Fails at once, so a quadratic pass does not run to its end.
    assert.ok(read <= 4 * count, `over ${4 * count} files read out of the table's lists for a package of ${count}`);
    return found;
  };
  const view = listedFileView(files.keys(), (p) => { read++; assert.ok(read <= 4 * count, `over ${4 * count} files read for a package of ${count}`); return files.get(p); });
  const resolve = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: view });
  return cpu(() => {
    for (const [file, parent] of asks) {
      assert.equal(resolve('crate::Arc', file, 'rust', false, table), 'src/lib.rs');
      assert.equal(resolve('super::helper', file, 'rust', false, table), parent);
      assert.equal(resolve('crate::Missing', file, 'rust', false, table), undefined);
    }
  });
};

describe('the Rust questions of a pass grow linearly with the package', () => {
  it(`a package of ${FILES} Rust files is resolved in work linear in its files`, async () => {
    const small = await cheapest(() => timed(FILES * SMALL));
    const full = await cheapest(() => timed(FILES));
    assertCpuRatio(small, full);
  });
});
