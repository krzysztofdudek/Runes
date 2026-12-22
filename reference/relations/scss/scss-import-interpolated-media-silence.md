---
id: scss-import-interpolated-media-silence
language: scss
category: trap
expectation: silence
cites: "trial M12"
---

## Rule

Anything after the address makes it plain CSS.

## Files

```scss path=app/m.scss
@import "../lib/a" #{$m};
```

```scss path=lib/a.scss
```

## Expect

- silence
