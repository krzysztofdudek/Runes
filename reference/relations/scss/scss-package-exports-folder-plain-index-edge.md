---
id: scss-package-exports-folder-plain-index-edge
language: scss
category: import
expectation: edge
cites: "a build of the same files with Vite 8.4.5, and with webpack 5.114.2 and sass-loader"
---

## Rule

The folder may name its index without a `_`.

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

```scss path=kit/scss/carousel/index.scss
```

## Expect

- app/m.scss:1 -> node:carousel
