---
id: scss-use-file-beats-index-edge
language: scss
category: import
expectation: edge
cites: "trial L03a"
---

## Rule

A file comes before the index of a folder of the same name.

## Files

```scss path=r/app/main.scss
@use "../lib";
```

```scss path=r/lib.scss
```

```scss path=r/lib/_index.scss
```

## Expect

- r/app/main.scss:1 -> node:r
