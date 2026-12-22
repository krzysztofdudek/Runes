---
id: scss-load-css-own-mixin-silence
language: scss
category: trap
expectation: silence
cites: "trial M06"
---

## Rule

A mixin of that name in the file is not Sass's.

## Files

```scss path=app/m.scss
@mixin load-css($u) {}
@include load-css("../lib/a");
```

```scss path=lib/a.scss
```

## Expect

- silence
