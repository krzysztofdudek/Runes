---
id: scss-package-pattern-partial-edge
language: scss
category: import
expectation: edge
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

A path of exports is asked with a _ too.

## Files

```scss path=app/m.scss
@use "@x/base/colors";
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/base/package.json
{"name":"@x/base","exports":{"./*":"./src/*.scss"}}
```

```scss path=packages/base/src/_colors.scss
```

```scss path=packages/base/colors.scss
```

## Expect

- app/m.scss:1 answers resolved packages/base/src/_colors.scss
- app/m.scss:1 -> node:src
