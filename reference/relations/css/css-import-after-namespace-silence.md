---
id: css-import-after-namespace-silence
language: css
category: trap
expectation: silence
cites: "CSS Namespaces 3 §2.1"
---

## Rule

An `@import` after `@namespace` is dropped.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@namespace "http://a";
@import "../base/a.css";
```

## Expect

silence
