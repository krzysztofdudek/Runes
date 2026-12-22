---
id: typescript-new-url-no-probing-silence
language: typescript
category: trap
expectation: silence
cites: "WHATWG URL Standard (relative reference against a file: base); Node `url.fileURLToPath`"
---

## Rule

An address is not a module specifier: no ending is tried, no index file, no `paths` alias, no package. A folder is no use.

## Files

```ts path=r/pkg/index.ts
export const a = 1;
```

```ts path=r/b/worker.ts

```

```json path=package.json
{ "name": "app", "workspaces": ["r/*"] }
```

```json path=r/pkg/package.json
{ "name": "pkg", "main": "index.ts" }
```

```json path=tsconfig.json
{ "compilerOptions": { "paths": { "@/*": ["./r/*"] } } }
```

```ts path=r/app/use.ts
new URL('../pkg', import.meta.url);
new URL('../pkg/', import.meta.url);
new URL('../pkg/index', import.meta.url);
new URL('../b/worker', import.meta.url);
new URL('../b/worker.js', import.meta.url);
new URL('pkg', import.meta.url);
new URL('@/b/worker.ts', import.meta.url);
new URL('/r/b/worker.ts', import.meta.url);
```

## Expect

- silence      # none of the addresses names a file as written

## Why

A platform that loads the address asks for exactly that file; an edge to another one would be code the program never reaches.
