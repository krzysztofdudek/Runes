---
id: scss-url-relative-in-partial-silence
language: scss
category: trap
expectation: silence
cites: "Semantyka SCSS 71, trial W"
---

## Rule

Without a tool that says otherwise, a url() of a partial may be read from the starting sheet.

## Files

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
.u { b: url(i.png); }
```

```asset path=lib/i.png
x
```

```asset path=app/i.png
x
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed
