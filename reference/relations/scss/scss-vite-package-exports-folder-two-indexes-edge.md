---
id: scss-vite-package-exports-folder-two-indexes-edge
language: scss
category: import
expectation: edge
cites: "a build of the same files with Vite 8.4.5"
---

## Rule

Where Vite alone is configured, its order holds: `index.scss` goes before `_index.scss`.

## Files

```js path=vite.config.js
export default {};
```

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

```scss path=kit/scss/carousel/_index.scss owner=other
```

## Expect

- app/m.scss:1 -> node:carousel
