---
id: css-import-installed-package-outside-silence
language: css
category: builtin
expectation: silence
cites: "postcss-import 17, Vite 8.4.5"
---

## Rule

A name that nothing of the repository holds is an installed package.

## Files

```css path=r/app/m.css
@import "bootstrap/dist/css/bootstrap.css";
```

## Expect

silence
r/app/m.css:1 answers absent outside
