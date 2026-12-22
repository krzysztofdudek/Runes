---
id: scss-unknown-function-is-css-silence
language: scss
category: trap
expectation: silence
cites: "trials N05d, N05g"
---

## Rule

A function name gives no edge.

## Files

```scss path=app/m.scss
.r { x: f(1); }
```

```scss path=lib/_a.scss
@function f($a) { @return 1; }
```

## Expect

- silence
