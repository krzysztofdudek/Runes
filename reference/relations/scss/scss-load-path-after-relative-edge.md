---
id: scss-load-path-after-relative-edge
language: scss
category: import
expectation: edge
cites: "trial L06a"
---

## Rule

The folder of the file comes before every load path.

## Files

```json path=angular.json
{"projects":{"a":{"root":"","architect":{"build":{"options":{"stylePreprocessorOptions":{"includePaths":["src/styles"]}}}}}}}
```

```scss path=src/app/m.scss
@use "vars";
```

```css path=src/app/_vars.css
```

```scss path=src/styles/_vars.scss
```

## Expect

- src/app/m.scss:1 answers resolved src/app/_vars.css
- silence
