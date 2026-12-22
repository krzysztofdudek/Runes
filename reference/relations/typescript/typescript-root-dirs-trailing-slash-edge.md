---
id: typescript-root-dirs-trailing-slash-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 --traceResolution"
---

## Rule

`rootDirs` written with a trailing slash, the config's own directory `./` among them, name the same directories as without it.

## Files

```json path=tsconfig.json
{"compilerOptions": {"rootDirs": ["./", "./gen/"]}}
```

```ts path=gen/app/types.ts owner=gen
export const m = 1;
```

```ts path=app/use.ts
import { m } from './types';
```

## Expect

- app/use.ts:1 -> node:gen
