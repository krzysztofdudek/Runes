---
id: scss-load-css-other-module-silence
language: scss
category: trap
expectation: silence
cites: "trial M06b"
---

## Rule

`meta` of another module is not `sass:meta`.

## Files

```scss path=app/m.scss
@use "meta";
@include meta.load-css("../lib/a");
```

```scss path=app/_meta.scss
```

```scss path=lib/a.scss
```

## Expect

- silence
