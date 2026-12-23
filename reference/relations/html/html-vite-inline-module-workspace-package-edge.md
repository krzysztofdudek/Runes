---
id: html-vite-inline-module-workspace-package-edge
language: html
category: import
expectation: edge
cites: "Vite 8"
---

## Rule

Under Vite a name of a package of the workspace names that package.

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

```json path=packages/b/package.json
{"name":"@acme/b","main":"index.js"}
```

```html path=app/index.html
<script type="module">
import "@acme/b";
</script>
```

```javascript path=packages/b/index.js
export const a = 1;
```

## Expect

- app/index.html:2 -> node:b
