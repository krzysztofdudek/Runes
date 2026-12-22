---
id: scss-import-interpolated-string-silence
language: scss
category: dynamic
expectation: silence
cites: "trials L09o, V"
---

## Rule

`#{` in the path of an `@import` is not followed.

## Files

```scss path=app/m.scss
@import "../lib/#{$t}/b";
```

```scss path=lib/x/b.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
