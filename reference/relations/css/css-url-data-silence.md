---
id: css-url-data-silence
language: css
category: builtin
expectation: silence
cites: "CSS Values 4 §4.5"
---

## Rule

The content of a data: address is in the address.

## Files

```css path=r/app/m.css
.a { background: url("data:image/svg+xml,<svg><path fill='url(%23a)'/></svg>") }
```

## Expect

silence
