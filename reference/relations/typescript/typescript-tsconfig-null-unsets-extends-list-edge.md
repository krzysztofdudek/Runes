---
id: typescript-tsconfig-null-unsets-extends-list-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A `null` in a later config of an `extends` list also drops what an earlier one of the list set.

## Files

```json path=a.json
{"compilerOptions":{"module":"esnext","moduleResolution":"bundler","customConditions":["source"]}}
```

```json path=b.json
{"compilerOptions":{"customConditions":null}}
```

```json path=tsconfig.json
{"extends":["./a.json","./b.json"]}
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
