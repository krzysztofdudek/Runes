---
id: scss-use-in-string-silence
language: scss
category: trap
expectation: silence
cites: "Sass docs, Strings"
---

## Rule

A string loads nothing.

## Files

```scss path=app/main.scss
.a::after { content: '@use "../lib/a";'; }
```

```scss path=lib/a.scss
```

## Expect

- silence
