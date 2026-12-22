---
id: typescript-scheme-specifier-silence
language: typescript
category: trap
expectation: silence
cites: "RFC 3986 scheme; Node `node:` imports; Deno and Bun `npm:`, `jsr:`, `bun:` specifiers"
---

## Rule

A specifier with a URL scheme names nothing of the repository unless an alias or a `paths` entry gives it a file. A file of the same name without the scheme is none.

## Files

```json path=tsconfig.json
{ "compilerOptions": { "baseUrl": "./r", "paths": { "*": ["./r/shim/*"] } } }
```

```ts path=r/fs/index.ts
export const a = 1;
```

```ts path=r/app/use.ts
import fs from 'node:fs';
import 'npm:shim';
import 'https://x.dev/fs.js';
require('bun:sqlite');
```

## Expect

- silence      # every specifier leaves the repository

## Why

The runtime or a loader reads a scheme itself.
