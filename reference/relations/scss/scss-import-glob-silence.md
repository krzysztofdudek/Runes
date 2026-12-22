---
id: scss-import-glob-silence
language: scss
category: dynamic
expectation: silence
cites: "an importer of GitLab; the note, section 9"
---

## Rule

A pattern names no file.

## Files

```scss path=app/m.scss
@import "../lib/*";
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
