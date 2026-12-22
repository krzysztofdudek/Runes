---
id: ts-angular-template-url-without-dot-slash-edge
language: typescript
category: import
expectation: edge
cites: "Angular, anatomy-of-components; case 122 of the HTML research (HTML design)"
---

## Rule

`templateUrl` and `styleUrls` count from the folder of the component also without `./`.

## Files

```ts path=r/a/x.component.ts
import { Component } from '@angular/core';
@Component({ templateUrl: "b/x.html", styleUrls: ["b/x.css"] })
export class X {}
```

```asset path=r/a/b/x.html
<p></p>
```

```css path=r/a/b/x.css
p { color: red; }
```

## Expect

- r/a/x.component.ts:2 -> node:b
- r/a/x.component.ts:2 answers resolved r/a/b/x.html
- r/a/x.component.ts:2 answers resolved r/a/b/x.css
