---
id: less-css-import-value-name-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

The tools put the value of a name of `@value` in its place, so this `@import` names `lib/q.css`. An `@import` Less loads itself is read before that.

## Files

```less path=app/m.module.less
@value a: q;
@import "../lib/a.css";
```

```css path=lib/a.css
.a { top: 0 }
```

```css path=lib/q.css
.a { top: 0 }
```

## Expect

silence
