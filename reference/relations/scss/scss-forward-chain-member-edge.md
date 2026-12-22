---
id: scss-forward-chain-member-edge
language: scss
category: usage-site
expectation: edge
cites: "trial N09m"
---

## Rule

Names give no edge: the file depends on what it loads, and that one on what it forwards.

## Files

```scss path=app/m.scss
@use "../mid/i"; .r { x: i.$x; }
```

```scss path=mid/_i.scss
@forward "../lib/a";
```

```scss path=lib/_a.scss
$x: 1;
```

## Expect

- app/m.scss:1 -> node:mid
- mid/_i.scss:1 -> node:lib
