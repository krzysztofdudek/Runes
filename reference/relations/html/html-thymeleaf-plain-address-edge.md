---
id: html-thymeleaf-plain-address-edge
language: html
category: import
expectation: edge
cites: "Thymeleaf, Natural templating"
---

## Rule

A template that opens as a page writes the file in `src` beside what Thymeleaf puts there: the plain address is read as in a page.

## Files

```html path=r/templates/index.html
<img src="../static/x.png" th:src="@{/x.png}">
```

```asset path=r/static/x.png
x
```

## Expect

- r/templates/index.html:1 -> node:static
