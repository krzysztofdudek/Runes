---
id: ts-angular-style-url-other-ending-silence
language: typescript
category: trap
expectation: silence
cites: "Angular, anatomy-of-components; HTML design"
---

## Rule

A stylesheet URL names the file as written: `./x.css` with only `x.scss` there names no file.

## Files

```ts path=r/a/x.component.ts
import { Component } from '@angular/core';
@Component({ styleUrl: "./x.css" })
export class X {}
```

```scss path=r/a/x.scss owner=b
p { color: red; }
```

## Expect

- silence
- r/a/x.component.ts:2 answers absent unfollowed

## Why

Angular reads the file at the address. Trying endings, as an `import` does, would point at code the component never loads.
