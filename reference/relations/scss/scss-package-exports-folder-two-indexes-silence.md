---
id: scss-package-exports-folder-two-indexes-silence
language: scss
category: trap
expectation: silence
cites: "a build of the same files with Vite 8.4.5, and with webpack 5.114.2 and sass-loader"
---

## Rule

With `index.scss` and `_index.scss` in the folder Vite takes the first and webpack the second.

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

```scss path=kit/scss/carousel/_index.scss
```

## Expect

- app/m.scss:1 answers ambiguous kit/scss/carousel/_index.scss, kit/scss/carousel/index.scss
- silence
