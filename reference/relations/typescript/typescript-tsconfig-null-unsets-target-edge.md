---
id: typescript-tsconfig-null-unsets-target-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A config that sets `target` to `null` drops the `target` of its base: `module` is no longer the `commonjs` that `es5` implies, and an import reads the `import` branch.

## Files

```json path=tsconfig.base.json
{"compilerOptions":{"target":"es5"}}
```

```json path=tsconfig.json
{"extends":"./tsconfig.base.json","compilerOptions":{"target":null}}
```

```json path=lib/package.json
{"name":"lib","exports":{"import":"./esm/i.ts","require":"./cjs/i.ts"}}
```

```ts path=lib/esm/i.ts
export const m = 1;
```

```ts path=lib/cjs/i.ts
export const m = 1;
```

```json path=app/package.json
{"name":"app","dependencies":{"lib":"file:../lib"}}
```

```ts path=app/use.ts
import { m } from 'lib';
```

## Expect

- app/use.ts:1 -> node:esm
