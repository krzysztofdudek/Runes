---
id: typescript-module-suffixes-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 try each of `moduleSuffixes` in order"
---

## Rule

With `moduleSuffixes` `[".ios", ""]`, a relative import and a `paths` alias name the `.ios.ts` file before the plain one.

## Files

```json path=tsconfig.json
{"compilerOptions": {"moduleSuffixes": [".ios", ""], "paths": {"@x/*": ["./lib/*"]}}}
```

```ts path=ios/b.ios.ts
export const m = 1;
```

```ts path=lib/m.ios.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '../ios/b';
import { m as n } from '@x/m';
```

## Expect

- app/use.ts:1 -> node:ios
- app/use.ts:2 -> node:lib
