---
id: scss-folder-manifest-no-tool-silence
language: scss
category: trap
expectation: silence
cites: "Dart Sass 1.109.0"
---

## Rule

Sass alone reads no package.json.

## Files

```scss path=app/m.scss
@use "../lib/a";
```

```json path=lib/a/package.json
{"sass":"main.scss"}
```

```scss path=lib/a/main.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
