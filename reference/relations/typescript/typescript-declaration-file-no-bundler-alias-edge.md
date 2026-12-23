---
id: typescript-declaration-file-no-bundler-alias-edge
language: typescript
category: import
expectation: edge
cites: "TypeScript: self-referencing a package by its name through `exports`, the `types` condition; no bundler reads a declaration file"
---

## Rule

An import in a declaration file (`.d.ts`, `.d.mts`, `.d.cts`, `.d.<ending>.ts`) is not looked up in the aliases of a bundler, which never reads that file. TypeScript reads it, so the `paths` of a tsconfig and the package's own `exports` answer. An import of the same name in a source file takes the alias.

## Files

```json path=package.json
{ "name": "slides", "exports": { ".": { "types": "./dist/slides.d.ts", "import": "./dist/slides.mjs" } } }
```

```ts path=vite.config.ts
export default { resolve: { alias: { slides: '/js' } } };
```

```ts path=js/index.ts owner=source
export default 1;
```

```ts path=dist/slides.d.ts owner=types
declare const slides: number;
export default slides;
```

```ts path=dist/plugin/math.d.ts
import type Slides from 'slides';
export declare const math: typeof Slides;
```

```ts path=demo/main.ts
import slides from 'slides';
export const all = slides;
```

## Expect

- dist/plugin/math.d.ts:1 -> node:types
- demo/main.ts:1 -> node:source

## Why

A library that serves its own demo aliases its name to its sources. Its built types still name the built types, and an edge from them to the sources is a dependency that no tool has.
