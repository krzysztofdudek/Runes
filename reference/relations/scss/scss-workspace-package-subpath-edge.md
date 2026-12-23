---
id: scss-workspace-package-subpath-edge
language: scss
category: import
expectation: edge
cites: "trial W 25"
---

## Rule

A path into a package of the repository.

## Files

```scss path=app/m.scss
@use "@x/base/colors";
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
