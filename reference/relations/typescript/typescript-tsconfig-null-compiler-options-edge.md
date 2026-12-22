---
id: typescript-tsconfig-null-compiler-options-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A config with `"compilerOptions": null` sets no option of its own and has those of its base.

## Files

```json path=tsconfig.base.json
{"compilerOptions":{"paths":{"@x/*":["./lib/*"]}}}
```

```json path=tsconfig.json
{"extends":"./tsconfig.base.json","compilerOptions":null}
```

```ts path=lib/b.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/b';
```

## Expect

- app/use.ts:1 -> node:lib
