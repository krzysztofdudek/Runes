---
id: css-import-alias-beside-folder-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5 and esbuild 0.28.2 ask the alias first, webpack the folder"
---

## Rule

A folder beside the sheet and an alias of the same name have two answers.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { 'part': path.resolve(__dirname, './other') } } };
```

```css path=r/app/part/a.css
.a { top: 0 }
```

```css path=other/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "part/a.css";
```

## Expect

silence
r/app/m.css:1 answers ambiguous other/a.css, r/app/part/a.css
