---
id: scss-pkg-url-workspace-edge
language: scss
category: import
expectation: edge
cites: "Sass modules, Node Package Importer"
---

## Rule

A pkg: address of a package of the repository.

## Files

```scss path=app/m.scss
@use "pkg:@x/base/colors";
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
