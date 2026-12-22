---
id: ts-template-url-outside-component-silence
language: typescript
category: trap
expectation: silence
cites: "AngularJS, `$routeProvider`; case 123 of the HTML research (HTML design)"
---

## Rule

`templateUrl` outside `@Component` is no use: in an AngularJS route the address counts from the page, not from the file.

## Files

```js path=r/a/routes.js
app.config(($routeProvider) => {
  $routeProvider.when("/", { templateUrl: "b/x.html" });
});
```

```asset path=r/a/b/x.html
<p></p>
```

## Expect

- silence
