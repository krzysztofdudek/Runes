---
id: css-import-tsconfig-paths-edge
language: css
category: import
expectation: edge
cites: "esbuild 0.28.2"
---

## Rule

Without a Vite or webpack configuration the paths of a tsconfig apply.

## Files

```json path=tsconfig.json
{"compilerOptions": {"paths": {"@app/*": ["./src/*"]}}}
```

```css path=src/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "@app/base/a.css";
```

## Expect

r/app/m.css:1 -> node:base
