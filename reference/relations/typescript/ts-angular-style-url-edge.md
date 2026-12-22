---
id: ts-angular-style-url-edge
language: typescript
category: import
expectation: edge
cites: "Angular, anatomy-of-components; HTML design"
---

## Rule

`styleUrl`, a single string, names a stylesheet from the folder of the component.

## Files

```ts path=r/a/x.component.ts
import { Component } from '@angular/core';
@Component({ styleUrl: "./x.css" })
export class X {}
```

```css path=r/a/x.css owner=b
p { color: red; }
```

## Expect

- r/a/x.component.ts:2 -> node:b
