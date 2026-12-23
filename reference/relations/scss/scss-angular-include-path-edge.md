---
id: scss-angular-include-path-edge
language: scss
category: import
expectation: edge
cites: "Angular workspace schema, includePaths"
---

## Rule

includePaths of angular.json is a load path.

## Files

```json path=angular.json
{"projects":{"a":{"root":"","architect":{"build":{"options":{"stylePreprocessorOptions":{"includePaths":["src/styles"]}}}}}}}
```

```scss path=src/app/m.scss
@use "vars";
```

```scss path=src/styles/_vars.scss
```

## Expect

- src/app/m.scss:1 -> node:styles
