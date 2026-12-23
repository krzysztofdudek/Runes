---
id: scss-undeclared-bare-name-silence
language: scss
category: import
expectation: silence
cites: "Discourse"
---

## Rule

A bare name no package.json declares may be a path of some tool.

## Files

```scss path=app/m.scss
@use "lib/viewport";
```

```json path=package.json
{}
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
