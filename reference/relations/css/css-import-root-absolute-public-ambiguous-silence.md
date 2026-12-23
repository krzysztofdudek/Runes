---
id: css-import-root-absolute-public-ambiguous-silence
language: css
category: trap
expectation: silence
cites: "Vite checkPublicFile, webpack rootContext"
---

## Rule

A file both in the root and in public/ has two answers.

## Files

```json path=package.json
{}
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=public/styles/a.css
.a { top: 0 }
```

```css path=src/m.css
@import "/styles/a.css";
```

## Expect

silence
src/m.css:1 answers ambiguous public/styles/a.css, styles/a.css
