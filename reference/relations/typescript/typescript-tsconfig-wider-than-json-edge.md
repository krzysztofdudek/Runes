---
id: typescript-tsconfig-wider-than-json-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 read a hexadecimal number, a number opening with its dot and a tab in a string"
---

## Rule

A tsconfig holding `0x1F`, `.5` or a tab inside a string is read, as tsc reads it.

## Files

```json path=tsconfig.json
{ "x": 0x1F, "y": .5, "z": "a	b", "compilerOptions": { "paths": { "@x/*": ["./lib/*"] } } }
```

```ts path=lib/m.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/m';
```

## Expect

- app/use.ts:1 -> node:lib
