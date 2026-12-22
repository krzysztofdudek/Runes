---
id: typescript-tsconfig-null-unsets-option-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 --traceResolution"
---

## Rule

A config that sets `moduleSuffixes` or `rootDirs` to `null` drops the value of its base: `./b` names `b.ts`, and a file under another root directory is not found.

## Files

```json path=tsconfig.base.json
{"compilerOptions": {"moduleSuffixes": [".ios", ""], "rootDirs": ["app", "gen"]}}
```

```json path=tsconfig.json
{"extends": "./tsconfig.base.json", "compilerOptions": {"moduleSuffixes": null, "rootDirs": null}}
```

```ts path=lib/b.ts owner=plain
export const m = 1;
```

```ts path=lib/b.ios.ts owner=ios
export const m = 1;
```

```ts path=gen/c.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '../lib/b';
import { m as n } from './c';
```

## Expect

- app/use.ts:1 -> node:plain
