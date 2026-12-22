---
id: css-import-data-url-silence
language: css
category: builtin
expectation: silence
cites: "CSS Values 4 §4.5"
---

## Rule

The content of a `data:` address is in the address.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "data:text/css,.a{top:0}";
```

## Expect

silence
