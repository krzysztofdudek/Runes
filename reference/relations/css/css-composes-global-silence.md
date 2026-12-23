---
id: css-composes-global-silence
language: css
category: trap
expectation: silence
cites: "composition.md, CSS Modules"
---

## Rule

`from global` names no file.

## Files

```css path=r/app/part/global.css
.x { top: 0 }
```

```css path=r/app/m.module.css
.b { composes: x from global; }
```

## Expect

silence
