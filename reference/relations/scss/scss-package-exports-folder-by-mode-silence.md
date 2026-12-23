---
id: scss-package-exports-folder-by-mode-silence
language: scss
category: trap
expectation: silence
cites: "webpack 5.114.2 with sass-loader takes ./src in development and ./scss in production"
---

## Rule

`exports` that lead to one folder in development and to another in a build.

## Files

```scss path=app/m.scss
@use "@x/kit/scss/carousel";
```

```json path=package.json
{"workspaces":["kit"]}
```

```json path=kit/package.json
{"name":"@x/kit","exports":{"./scss/*":{"development":"./src/*","default":"./scss/*"}}}
```

```scss path=kit/scss/carousel/_index.scss
```

```scss path=kit/src/carousel/_index.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
