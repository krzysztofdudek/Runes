---
id: css-import-directory-style-field-ambiguous-silence
language: css
category: trap
expectation: silence
cites: "postcss-import 17 and Vite 8.4.5 read the style field of a folder"
---

## Rule

A folder whose package.json names another stylesheet than its index.css has two answers.

## Files

```json path=r/lib/package.json
{"style": "s.css"}
```

```css path=r/lib/s.css
.a { top: 0 }
```

```css path=r/lib/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../lib";
```

## Expect

silence
r/app/m.css:1 answers ambiguous r/lib/index.css, r/lib/s.css
