---
id: typescript-require-json-over-directory-edge
language: typescript
category: import
expectation: edge
cites: "Node 24 require.resolve: the file with `.json` before the directory"
---

## Rule

`require("./d")` in a JavaScript file takes `d.json` before the directory `d/`, and a `main` of `lib` takes `lib.json` before `lib/index.js`, as Node does.

## Files

```json path=data/d.json
{}
```

```js path=data/d/index.js
module.exports = {};
```

```json path=k/package.json
{"main": "lib"}
```

```json path=k/lib.json
{}
```

```js path=k/lib/index.js
module.exports = {};
```

```js path=app/use.js
require('../data/d');
require('../k');
```

## Expect

- app/use.js:1 -> node:data
- app/use.js:2 -> node:k
