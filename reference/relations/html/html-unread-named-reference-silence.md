---
id: html-unread-named-reference-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.2.5.72"
---

## Rule

A named character reference Runes does not read, before `?` or `#`, leaves the address unfollowed: taken as written it could name another file.

## Files

```html path=r/app/index.html
<img src="../b/a&copy;b.png">
<img src="../b/b&num;/../x.png">
```

```asset path=r/b/a&copy;b.png
x
```

```asset path=r/b/x.png
x
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
- r/app/index.html:2 answers absent unfollowed
