---
id: typescript-tsconfig-null-unsets-module-resolution-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 --traceResolution"
---

## Rule

A config that sets `moduleResolution` to `null` drops that of its base: the resolution follows from `module`, and under `esnext` it passes the `node` branch over.

## Files

```json path=tsconfig.base.json
{"compilerOptions":{"module":"esnext","moduleResolution":"node16"}}
```

```json path=tsconfig.json
{"extends":"./tsconfig.base.json","compilerOptions":{"moduleResolution":null}}
```

```json path=lib/package.json
{"name":"lib","exports":{"node":"./node/i.ts","default":"./plain/i.ts"}}
```

```ts path=lib/node/i.ts
export const m = 1;
```

```ts path=lib/plain/i.ts
export const m = 1;
```

```json path=app/package.json
{"name":"app","dependencies":{"lib":"file:../lib"}}
```

```ts path=app/use.ts
import { m } from 'lib';
```

## Expect

- app/use.ts:1 -> node:plain
