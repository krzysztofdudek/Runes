---
id: typescript-tsconfig-null-extends-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A config with `"extends": null` has no base. The compiler reports it (TS5024) and applies the options the config sets itself.

## Files

```json path=tsconfig.json
{"extends":null,"compilerOptions":{"paths":{"@x/*":["./lib/*"]}}}
```

```ts path=lib/b.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/b';
```

## Expect

- app/use.ts:1 -> node:lib
