---
id: scss-package-exports-folder-manifest-main-silence
language: scss
category: trap
expectation: silence
cites: "a build of the same files with Vite 8.4.5, and with webpack 5.114.2 and sass-loader"
---

## Rule

Only webpack reads `main` in the `package.json` of the folder. Vite takes the index.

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
{"main":"main.scss"}
```

```scss path=kit/scss/carousel/main.scss
```

```scss path=kit/scss/carousel/index.scss
```

## Expect

- app/m.scss:1 answers ambiguous kit/scss/carousel/index.scss, kit/scss/carousel/main.scss
- silence
