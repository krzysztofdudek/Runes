---
id: typescript-root-dirs-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 look a relative specifier up under each of `rootDirs`"
---

## Rule

A relative import that names nothing in its own root directory is looked up at the same place under the other `rootDirs`.

## Files

```json path=tsconfig.json
{"compilerOptions": {"rootDirs": ["src", "gen"]}}
```

```ts path=gen/views/b.ts
export const m = 1;
```

```ts path=src/views/app/use.ts
import { m } from '../b';
```

## Expect

- src/views/app/use.ts:1 -> node:views
