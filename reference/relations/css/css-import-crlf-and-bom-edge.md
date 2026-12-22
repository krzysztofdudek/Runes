---
id: css-import-crlf-and-bom-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §3.2, §3.3"
---

## Rule

A byte order mark and CRLF line ends change nothing.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
﻿/* c */
@import "../base/a.css";
```

## Expect

r/app/m.css:2 -> node:base
