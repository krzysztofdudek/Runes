---
id: typescript-tsconfig-null-unsets-base-url-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A config that sets `baseUrl` to `null` drops the `baseUrl` of its base, so the `paths` of the base start at the directory of the config that writes them.

## Files

```json path=config/base.json
{"compilerOptions":{"baseUrl":"../other","paths":{"@x/*":["./lib/*"]}}}
```

```json path=tsconfig.json
{"extends":"./config/base.json","compilerOptions":{"baseUrl":null}}
```

```ts path=config/lib/b.ts owner=beside
export const m = 1;
```

```ts path=other/lib/b.ts owner=under
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/b';
```

## Expect

- app/use.ts:1 -> node:beside
