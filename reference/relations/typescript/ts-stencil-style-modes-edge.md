---
id: ts-stencil-style-modes-edge
language: typescript
category: import
expectation: edge
cites: "Stencil, styleUrls; HTML design"
---

## Rule

Stencil writes a stylesheet for each platform as an object in `styleUrls`; each plain string names a file.

## Files

```tsx path=r/a/x.tsx
import { Component } from "@stencil/core";
@Component({
  tag: "x-a",
  styleUrls: { ios: "./a.scss", md: "./b.scss" },
})
export class X {}
```

```scss path=r/a/a.scss owner=b
p { color: red; }
```

```scss path=r/a/b.scss owner=c
p { color: red; }
```

## Expect

- r/a/x.tsx:4 -> node:b
- r/a/x.tsx:4 -> node:c
