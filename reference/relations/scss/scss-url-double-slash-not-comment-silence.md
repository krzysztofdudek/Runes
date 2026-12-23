---
id: scss-url-double-slash-not-comment-silence
language: scss
category: trap
expectation: silence
cites: "Semantyka SCSS 70, trial K"
---

## Rule

// inside url() is no comment, and the address is on another host.

## Files

```scss path=app/m.scss
.a { b: url(//x.y/i.png); }
```

## Expect

- silence
- app/m.scss:1 answers absent outside
