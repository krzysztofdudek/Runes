---
id: html-srcset-comma-inside-url-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.8.4.3.10; Chromium, Vite, Parcel and webpack read one address here"
---

## Rule

A comma parts two candidates only after a descriptor or at the end of an address before white space. Here there is one address, `../b/x.png,../b/y.png`, and no file has that name.

## Files

```html path=r/app/index.html
<img srcset="../b/x.png,../b/y.png 2x">
```

```asset path=r/b/x.png
x
```

```asset path=r/b/y.png
x
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
