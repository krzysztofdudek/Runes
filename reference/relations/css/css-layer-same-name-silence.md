---
id: css-layer-same-name-silence
language: css
category: trap
expectation: silence
cites: "CSS Cascade 5 §6.4"
---

## Rule

Layers of one name add up, and name no file.

## Files

```css path=r/base/t.css
@layer base { .a { top: 0 } }
```

```css path=r/app/m.css
@layer base { .b { top: 0 } }
```

## Expect

silence
