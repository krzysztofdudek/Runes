---
id: css-import-workspace-folder-style-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5, webpack 5.114.2 and Tailwind 4.3.5 take style, esbuild 0.28.2 the index"
---

## Rule

A folder in a package is read as a folder beside the sheet.

## Files

```json path=packages/ui/package.json
{"name": "ui"}
```

```json path=packages/ui/lib/package.json
{"style": "s.css"}
```

```css path=packages/ui/lib/s.css
.a { top: 0 }
```

```css path=packages/ui/lib/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui/lib";
```

## Expect

silence
r/app/m.css:1 answers ambiguous packages/ui/lib/index.css, packages/ui/lib/s.css
