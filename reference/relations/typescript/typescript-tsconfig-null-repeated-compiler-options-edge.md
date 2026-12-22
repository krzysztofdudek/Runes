---
id: typescript-tsconfig-null-repeated-compiler-options-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

Of a `compilerOptions` written twice, the one that is `null` sets nothing and the options of the other hold.

## Files

```json path=tsconfig.json
{"compilerOptions": {"paths": {"@x/*": ["./lib/*"]}}, "compilerOptions": null}
```

```ts path=lib/b.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/b';
```

## Expect

- app/use.ts:1 -> node:lib
