---
id: css-import-relative-file-vs-package-silence
language: css
category: trap
expectation: silence
cites: "Tailwind 4.3.5 takes the package, postcss-import 17 and Vite 8.4.5 the file"
---

## Rule

A bare name that is both a file beside the sheet and a package of the repository has two answers.

## Files

```css path=r/app/ui.css
.a { top: 0 }
```

```json path=packages/ui/package.json
{"name": "ui", "style": "ui.css"}
```

```css path=packages/ui/ui.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui";
```

## Expect

silence
r/app/m.css:1 answers ambiguous packages/ui/ui.css, r/app/ui.css
