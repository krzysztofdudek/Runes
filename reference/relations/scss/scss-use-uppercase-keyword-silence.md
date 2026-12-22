---
id: scss-use-uppercase-keyword-silence
language: scss
category: trap
expectation: silence
cites: "dart-sass, stylesheet.dart, atRule"
---

## Rule

The keyword counts in lower case only.

## Files

```scss path=app/main.scss
@USE "../lib/a";
```

```scss path=lib/a.scss
```

## Expect

- silence
