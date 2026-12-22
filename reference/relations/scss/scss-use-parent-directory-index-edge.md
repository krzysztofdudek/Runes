---
id: scss-use-parent-directory-index-edge
language: scss
category: import
expectation: edge
cites: "trials L13j, V"
---

## Rule

`..` names the index of a folder.

## Files

```scss path=r/app/m.scss
@use ".." as l;
```

```scss path=r/_index.scss
```

## Expect

- r/app/m.scss:1 -> node:r
