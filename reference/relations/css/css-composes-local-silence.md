---
id: css-composes-local-silence
language: css
category: trap
expectation: silence
cites: "composition.md, CSS Modules"
---

## Rule

`composes` without `from` names a class of the same sheet.

## Files

```css path=r/base/a.module.css
.x { top: 0 }
.y { left: 0 }
```

```css path=r/app/m.module.css
.x { top: 0 }
.b { composes: x; }
```

## Expect

silence
