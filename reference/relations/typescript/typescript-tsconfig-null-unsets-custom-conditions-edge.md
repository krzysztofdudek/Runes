---
id: typescript-tsconfig-null-unsets-custom-conditions-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A config that sets `customConditions` to `null` drops those of its base, so the branch they name is passed over.

## Files

```json path=tsconfig.base.json
{"compilerOptions":{"module":"esnext","moduleResolution":"bundler","customConditions":["source"]}}
```

```json path=tsconfig.json
{"extends":"./tsconfig.base.json","compilerOptions":{"customConditions":null}}
```

```json path=lib/package.json
{"name":"lib","exports":{"source":"./src/i.ts","default":"./plain/i.ts"}}
```

```ts path=lib/src/i.ts
export const m = 1;
```

```ts path=lib/plain/i.ts
export const m = 1;
```

```json path=app/package.json
{"name":"app","dependencies":{"lib":"file:../lib"}}
```

```ts path=app/use.ts
import { m } from 'lib';
```

## Expect

- app/use.ts:1 -> node:plain
