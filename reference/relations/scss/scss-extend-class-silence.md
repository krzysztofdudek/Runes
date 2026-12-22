---
id: scss-extend-class-silence
language: scss
category: trap
expectation: silence
cites: "the note, section 4"
---

## Rule

`@extend` names a class, not a file.

## Files

```scss path=app/m.scss
.r { @extend .btn; }
```

```scss path=lib/a.scss
.btn {}
```

```scss path=oth/b.scss
.btn {}
```

## Expect

- silence
