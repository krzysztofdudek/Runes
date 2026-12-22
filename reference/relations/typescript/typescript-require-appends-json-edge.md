---
id: typescript-require-appends-json-edge
language: typescript
category: import
expectation: edge
cites: "Node 24 require.resolve: `.json` is appended, before any `.mjs`, and `index.json` is a directory index"
---

## Rule

`require` in a JavaScript file names `d.json` for `./d`, also beside `d.mjs`, and the `index.json` of a directory.

## Files

```json path=one/d.json
{}
```

```json path=two/d.json
{}
```

```mjs path=mjs/d.mjs
export default 1;
```

```json path=three/index.json
{}
```

```js path=app/use.js
require('../one/d');
require('../two/d');
require('../three');
```

## Expect

- app/use.js:1 -> node:one
- app/use.js:2 -> node:two
- app/use.js:3 -> node:three
