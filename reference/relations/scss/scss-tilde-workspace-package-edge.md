---
id: scss-tilde-workspace-package-edge
language: scss
category: import
expectation: edge
cites: "sass-loader 17.2.0"
---

## Rule

webpack takes one ~ off.

## Files

```scss path=app/m.scss
@use "~@x/base/colors";
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/base/package.json
{"name":"@x/base"}
```

```scss path=packages/base/_colors.scss
```

## Expect

- app/m.scss:1 -> node:base
