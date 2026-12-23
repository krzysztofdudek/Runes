---
id: scss-url-data-silence
language: scss
category: builtin
expectation: silence
cites: "Semantyka SCSS 69"
---

## Rule

data: holds its content.

## Files

```scss path=app/m.scss
.a { b: url(data:image/png;base64,AA); }
```

## Expect

- silence
