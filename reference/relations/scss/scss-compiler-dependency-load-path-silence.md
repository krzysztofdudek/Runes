---
id: scss-compiler-dependency-load-path-silence
language: scss
category: trap
expectation: silence
cites: "Bulma, --load-path=.."
---

## Rule

The compiler holds no sheets, so its name says nothing about the address.

## Files

```scss path=app/m.scss
@use "sass/utilities";
```

```json path=package.json
{"devDependencies":{"sass":"1"}}
```

```scss path=sass/utilities/_index.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
