---
id: typescript-tsconfig-extends-dot-directory-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 resolve `extends` `.` as a directory"
---

## Rule

An `extends` of `.` in a referenced config at the repository root takes the tsconfig.json beside it.

## Files

```json path=tsconfig.json
{"compilerOptions": {"paths": {"@x/*": ["./lib/*"]}}, "files": [], "references": [{"path": "./tsconfig.app.json"}]}
```

```json path=tsconfig.app.json
{"extends": ".", "files": ["./app/use.ts"]}
```

```ts path=lib/m.ts
export const m = 1;
```

```ts path=app/use.ts
import { m } from '@x/m';
```

## Expect

- app/use.ts:1 -> node:lib
