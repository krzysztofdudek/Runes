---
id: scss-use-in-comment-silence
language: scss
category: trap
expectation: silence
cites: "trial K"
---

## Rule

A comment loads nothing.

## Files

```scss path=app/main.scss
// @use "../lib/a";
/* @use "../lib/a"; */
```

```scss path=lib/a.scss
```

## Expect

- silence
