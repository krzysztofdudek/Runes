---
id: scss-workspace-package-sass-field-edge
language: scss
category: import
expectation: edge
cites: "Sass modules, resolving package root values; Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

The field sass names the sheet of a package.

## Files

```scss path=app/m.scss
@use "@x/base";
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/base/package.json
{"name":"@x/base","sass":"i.scss"}
```

```scss path=packages/base/i.scss
```

## Expect

- app/m.scss:1 answers resolved packages/base/i.scss
- app/m.scss:1 -> node:base
