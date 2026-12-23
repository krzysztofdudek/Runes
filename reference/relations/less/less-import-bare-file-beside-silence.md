---
id: less-import-bare-file-beside-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "../lib/a";
```

```asset path=lib/a
.a { top: 0 }
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers ambiguous lib/a, lib/a.less
