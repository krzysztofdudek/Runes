---
id: typescript-tsconfig-null-unsets-paths-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 --traceResolution"
---

## Rule

A config that sets `paths` to `null` drops the aliases of its base and keeps its own other settings: `@x/b` names nothing, and `./c` is found under another root directory.

## Files

```json path=tsconfig.base.json
{"compilerOptions": {"paths": {"@x/*": ["./lib/*"]}}}
```

```json path=tsconfig.json
{"extends": "./tsconfig.base.json", "compilerOptions": {"paths": null, "rootDirs": ["app", "gen"]}}
```

```ts path=lib/b.ts owner=alias
export const m = 1;
```

```ts path=gen/c.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/b';
import { m as n } from './c';
```

## Expect

- app/use.ts:2 -> node:gen
