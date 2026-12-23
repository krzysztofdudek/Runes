---
id: scss-dependency-link-trailing-slash-edge
language: scss
category: import
expectation: edge
cites: "carbon-design-system/carbon 2b16d355, packages/themes/examples/sass-modules, compiled by Dart Sass 2.3.0"
---

## Rule

A package declared by a path with a slash at its end, `link:../../`, whose `package.json` names its sheet.

## Files

```scss path=themes/examples/plain/m.scss
@use "@x/themes";
```

```json path=themes/examples/plain/package.json
{"dependencies":{"@x/themes":"link:../../"}}
```

```json path=themes/package.json
{"name":"@x/themes","sass":"index.scss"}
```

```scss path=themes/index.scss
```

## Expect

- themes/examples/plain/m.scss:1 -> node:themes
