---
id: scss-import-interpolated-string-cut-at-hash-silence
language: scss
category: trap
expectation: silence
cites: "trial V; decided by the lead"
---

## Rule

Sass cuts the path at the `#` and loads a file the author did not mean, so Runes says nothing.

## Files

```scss path=app/m.scss
@import "../lib/a#{$t}";
```

```scss path=lib/_a.scss
```

```scss path=lib/_adark.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
