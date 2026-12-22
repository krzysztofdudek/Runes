---
id: scss-use-partial-and-plain-ambiguous-silence
language: scss
category: import
expectation: silence
cites: "trial L02a"
---

## Rule

Two files in one group: Sass refuses to compile.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```scss path=lib/a.scss
```

```scss path=lib/_a.scss
```

## Expect

- app/main.scss:1 answers ambiguous lib/_a.scss, lib/a.scss
- silence
