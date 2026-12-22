---
id: typescript-tsconfig-null-unsets-module-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A config that sets `module` to `null` drops the `module` of its base: the compiler takes its defaults, and an import reads the `import` branch, which `node16` would not in a package without a `type`.

## Files

```json path=tsconfig.base.json
{"compilerOptions":{"module":"node16"}}
```

```json path=tsconfig.json
{"extends":"./tsconfig.base.json","compilerOptions":{"module":null}}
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
