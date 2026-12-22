---
id: css-import-no-partial-underscore-silence
language: css
category: trap
expectation: silence
cites: "CSS has no partials; postcss-import 17, Vite 8.4.5"
---

## Rule

A _ is never added to a CSS name.

## Files

```css path=r/base/_a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
