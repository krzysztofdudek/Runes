---
id: css-value-definition-path-silence
language: css
category: trap
expectation: silence
cites: "postcss-modules-values"
---

## Rule

An `@value` that holds a path loads nothing until a `from` names it.

## Files

```css path=r/base/v.css
@value a: red;
@value b: blue;
```

```css path=r/app/m.module.css
@value p: "../base/v.css";
.b { color: red; }
```

## Expect

silence
