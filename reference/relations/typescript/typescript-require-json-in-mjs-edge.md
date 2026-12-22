---
id: typescript-require-json-in-mjs-edge
language: typescript
category: import
expectation: edge
cites: "Node 24 createRequire(import.meta.url).resolve"
---

## Rule

The `require` an `.mjs` file makes with `createRequire` looks files up as any other: `d.json` before the directory `d/`.

## Files

```json path=data/d.json
{}
```

```js path=data/d/index.js
module.exports = {};
```

```js path=app/use.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../data/d');
```

## Expect

- app/use.mjs:3 -> node:data
