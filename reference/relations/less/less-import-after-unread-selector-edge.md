---
id: less-import-after-unread-selector-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What the grammar does not read"
---

## Rule

The grammar does not read this selector and Less does, so the import behind it counts.

## Files

```less path=app/m.less
.x:not ([tabindex]) {
  top: 0;
}
@import "../lib/a";
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

app/m.less:4 -> node:lib
app/m.less:4 answers resolved lib/a.less
