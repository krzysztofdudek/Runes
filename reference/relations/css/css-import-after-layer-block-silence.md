---
id: css-import-after-layer-block-silence
language: css
category: trap
expectation: silence
cites: "CSS Cascade 5 §2"
---

## Rule

A `@layer` with a block is a rule that counts.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@layer x { .a { top: 0 } }
@import "../base/a.css";
```

## Expect

silence
