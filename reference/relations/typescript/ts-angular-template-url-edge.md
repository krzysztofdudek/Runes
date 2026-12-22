---
id: ts-angular-template-url-edge
language: typescript
category: import
expectation: edge
cites: "Angular, anatomy-of-components; case 121 of the HTML research (HTML design)"
---

## Rule

`templateUrl` of an Angular `@Component` names the template of the component, from the folder of the component.

## Files

```ts path=r/a/x.component.ts
import { Component } from '@angular/core';
@Component({ templateUrl: "../b/x.component.html" })
export class X {}
```

```asset path=r/b/x.component.html
<p></p>
```

## Expect

- r/a/x.component.ts:2 -> node:b
