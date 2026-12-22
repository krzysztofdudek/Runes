---
id: scss-use-scss-and-sass-ambiguous-silence
language: scss
category: import
expectation: silence
cites: "trial L01c"
---

## Rule

`.scss` and `.sass` are one group.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```scss path=lib/a.scss
```

```asset path=lib/a.sass
```

## Expect

- app/main.scss:1 answers ambiguous lib/a.sass, lib/a.scss
- silence
