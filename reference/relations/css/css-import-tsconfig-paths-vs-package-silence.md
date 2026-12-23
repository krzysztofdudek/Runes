---
id: css-import-tsconfig-paths-vs-package-silence
language: css
category: trap
expectation: silence
cites: "esbuild 0.28.2 takes the path, Vite 8.4.5 and Tailwind 4.3.5 the package"
---

## Rule

Without a configuration of Vite or webpack nothing says which tool reads the sheet.

## Files

```json path=tsconfig.json
{"compilerOptions": {"paths": {"ui/*": ["./src/*"]}}}
```

```css path=src/a.css
.a { top: 0 }
```

```json path=packages/ui/package.json
{"name": "ui"}
```

```css path=packages/ui/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui/a.css";
```

## Expect

silence
r/app/m.css:1 answers ambiguous packages/ui/a.css, src/a.css
