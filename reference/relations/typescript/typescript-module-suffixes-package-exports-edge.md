---
id: typescript-module-suffixes-package-exports-edge
language: typescript
category: import
expectation: edge
cites: "tsc 7.1.2 --traceResolution; tsc 6.0.3 gives the same for a `.js` target and names the plain file for a `.ts` one"
---

## Rule

`moduleSuffixes` holds for a target of a package's `exports` and `imports` too: `./i.js` names `i.ios.ts` before `i.ts`.

## Files

```json path=tsconfig.json
{"compilerOptions": {"module": "esnext", "moduleResolution": "bundler", "moduleSuffixes": [".ios", ""]}}
```

```json path=package.json
{"name": "r", "dependencies": {"kit": "file:./kit"}, "imports": {"#own": "./own/o.js"}}
```

```json path=kit/package.json
{"name": "kit", "exports": "./i.js"}
```

```ts path=kit/i.ts owner=plain
export const m = 1;
```

```ts path=kit/i.ios.ts owner=ios
export const m = 1;
```

```ts path=own/o.ts owner=plain
export const m = 1;
```

```ts path=own/o.ios.ts owner=ios
export const m = 1;
```

```ts path=app/use.ts
import { m } from 'kit';
import { m as n } from '#own';
```

## Expect

- app/use.ts:1 -> node:ios
- app/use.ts:2 -> node:ios
