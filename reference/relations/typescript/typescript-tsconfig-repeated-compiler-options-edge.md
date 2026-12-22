---
id: typescript-tsconfig-repeated-compiler-options-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 join a repeated `compilerOptions`"
---

## Rule

A tsconfig that writes `compilerOptions` twice sets the options of both, so its own `paths` stand over those of its base.

## Files

```json path=base.json
{"compilerOptions": {"paths": {"@x/*": ["./other/*"]}}}
```

```json path=tsconfig.json
{ "extends": "./base.json", "compilerOptions": { "paths": { "@x/*": ["./lib/*"] } }, "compilerOptions": { "strict": true } }
```

```ts path=lib/m.ts
export const m = 1;
```

```ts path=other/m.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/m';
```

## Expect

- app/use.ts:1 -> node:lib
