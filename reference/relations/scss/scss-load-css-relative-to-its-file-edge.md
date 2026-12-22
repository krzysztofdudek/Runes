---
id: scss-load-css-relative-to-its-file-edge
language: scss
category: trap
expectation: edge
cites: "trial L16e"
---

## Rule

The address counts from the file the call stands in.

## Files

```scss path=app/m.scss
@use "../lib/m"; @include m.go;
```

```scss path=lib/_m.scss
@use "sass:meta";
@mixin go { @include meta.load-css("../oth/a"); }
```

```scss path=oth/a.scss
```

```scss path=lib/a.scss
```

## Expect

- lib/_m.scss:2 -> node:oth
- app/m.scss:1 -> node:lib
