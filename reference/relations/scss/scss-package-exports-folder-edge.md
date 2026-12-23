---
id: scss-package-exports-folder-edge
language: scss
category: import
expectation: edge
cites: "carbon-design-system/carbon 2b16d355, `@carbon/utilities/scss/carousel`; a build of the same files with Vite 8.4.5, and with webpack 5.114.2 and sass-loader"
---

## Rule

A path of `exports` that leads to a folder is the `_index.scss` of that folder.

## Files

```scss path=app/m.scss
@use "@x/kit/scss/carousel";
```

```json path=package.json
{"workspaces":["kit"]}
```

```json path=kit/package.json
{"name":"@x/kit","exports":{"./scss/*":"./scss/*"}}
```

```scss path=kit/scss/carousel/_index.scss
```

## Expect

- app/m.scss:1 -> node:carousel
