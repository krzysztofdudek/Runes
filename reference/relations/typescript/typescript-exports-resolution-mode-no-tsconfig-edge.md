---
id: typescript-exports-resolution-mode-no-tsconfig-edge
language: typescript
category: import
expectation: edge
cites: "TypeScript 6.0.3 getModeForUsageLocation: on a type-only import or export declaration the `resolution-mode` import attribute overrides the mode of the file (TypeScript 5.3 release notes, \"resolution-mode in import types and type-only imports\")"
---

## Rule

A file that no tsconfig covers reads the branch its `resolution-mode` attribute names as a covered one does: `'import'` in a `.cts` file binds the `import` branch's file, and `'require'` in a `.mts` file the `require` branch's file.

## Files

```json path=packages/lib/package.json
{
  "name": "lib",
  "version": "1.0.0",
  "exports": {
    ".": {
      "import": "./esm/index.mts",
      "require": "./cjs/index.cts"
    }
  }
}
```

```ts path=packages/lib/esm/index.mts
export const value = 1;
export type T = number;
```

```ts path=packages/lib/cjs/index.cts
export const value = 2;
export type T = number;
```

```json path=packages/app/package.json
{ "name": "app", "dependencies": { "lib": "file:../lib" } }
```

```ts path=packages/app/use.cts
import type { T } from 'lib' with { 'resolution-mode': 'import' };
export type U = T;
```

```ts path=packages/app/use.mts
import type { T } from 'lib' with { 'resolution-mode': 'require' };
export type U = T;
```

## Expect

- packages/app/use.cts:1 -> node:esm      # the attribute names `import`, in a file that requires
- packages/app/use.mts:1 -> node:cjs      # the attribute names `require`, in a file that imports

## Why

Without a tsconfig the format comes from the file alone, by another path than a covered file takes, and the attribute overrides it there too. Read as if the attribute were not there, the `.cts` file bound the `require` branch and the `.mts` file the `import` branch.
