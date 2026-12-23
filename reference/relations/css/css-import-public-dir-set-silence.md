---
id: css-import-public-dir-set-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5, publicDir"
---

## Rule

A Vite configuration that sets publicDir moves the start of /.

## Files

```json path=package.json
{}
```

```ts path=vite.config.ts
import path from 'node:path';
export default { publicDir: 'static' };
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=src/m.css
@import "/styles/a.css";
```

## Expect

silence
src/m.css:1 answers absent unfollowed
