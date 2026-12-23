---
id: scss-load-path-beside-importer-silence
language: scss
category: dynamic
expectation: silence
cites: "Vite 8.4.5"
---

## Rule

An importer of the project's own is asked before the load paths and may take any name.

## Files

```ts path=vite.config.ts
import { importers } from "./importers";
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"], importers } } } };
```

```scss path=app/m.scss
@use "a";
```

```scss path=lp/_a.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
