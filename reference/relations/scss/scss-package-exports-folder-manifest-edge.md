---
id: scss-package-exports-folder-manifest-edge
language: scss
category: import
expectation: edge
cites: "a build of the same files with Vite 8.4.5, and with webpack 5.114.2 and sass-loader"
---

## Rule

A `package.json` in the folder names the sheet in `sass` or `style`, and goes before the index.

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

```json path=kit/scss/carousel/package.json
{"sass":"theme/main.scss"}
```

```scss path=kit/scss/carousel/_index.scss
```

```scss path=kit/scss/carousel/theme/main.scss
```

## Expect

- app/m.scss:1 -> node:theme
