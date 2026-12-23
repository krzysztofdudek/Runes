---
id: scss-dependency-bare-path-edge
language: scss
category: import
expectation: edge
cites: "npm 11.21.3, yarn 1.22.22, yarn 4.19.0 and pnpm 10.34.10 install `\"dep\": \"../x\"` from that folder"
---

## Rule

A sheet of a package that a `package.json` declares by a bare path, `../x`.

## Files

```scss path=app/m.scss
@use "theme/colors";
```

```json path=app/package.json
{"name":"app","dependencies":{"theme":"../shared/blue"}}
```

```json path=shared/blue/package.json
{"name":"theme"}
```

```scss path=shared/blue/_colors.scss
```

```json path=old/grey/package.json
{"name":"theme"}
```

```scss path=old/grey/_colors.scss
```

## Expect

- app/m.scss:1 -> node:blue
