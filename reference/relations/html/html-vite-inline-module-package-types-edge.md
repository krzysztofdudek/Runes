---
id: html-vite-inline-module-package-types-edge
language: html
category: import
expectation: edge
cites: "Vite 8"
---

## Rule

Of a package whose `exports` names one file for the types and another to run, a script of a page loads the one that runs.

## Files

```javascript path=vite.config.js
export default {};
```

```json path=package.json
{"name":"root","private":true,"workspaces":["packages/*","app"]}
```

```json path=app/package.json
{"name":"app","dependencies":{"@acme/b":"*"}}
```

```json path=packages/b/package.json owner=b
{"name":"@acme/b","exports":{"types":"./src.ts","default":"./index.js"}}
```

```html path=app/index.html
<script type="module">
import "@acme/b";
</script>
```

```javascript path=packages/b/index.js owner=b
export const a = 1;
```

```typescript path=packages/b/src.ts owner=c
export const a = 1;
```

## Expect

- app/index.html:2 -> node:b
