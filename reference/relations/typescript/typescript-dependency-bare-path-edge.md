---
id: typescript-dependency-bare-path-edge
language: typescript
category: import
expectation: edge
cites: "npm 11.21.3, yarn 1.22.22, yarn 4.19.0 and pnpm 10.34.10 install `\"dep\": \"./x\"` and `\"../x\"` from that folder"
---

## Rule

A dependency written as a bare path, `./x` or `../x`, is the package in that folder, as with `file:` before it. It needs no workspace, and it goes before another package of the same name.

## Files

```json path=package.json
{ "name": "root", "devDependencies": { "css-plugin": "./tools/plugin" } }
```

```json path=tools/plugin/package.json
{ "name": "css-plugin", "main": "plugin.js" }
```

```js path=tools/plugin/plugin.js
export default 1;
```

```json path=examples/sample/package.json
{ "name": "css-plugin", "main": "other.js" }
```

```js path=examples/sample/other.js
export default 2;
```

```ts path=src/build.ts
import plugin from 'css-plugin';
console.log(plugin);
```

## Expect

- src/build.ts:1 -> node:plugin
