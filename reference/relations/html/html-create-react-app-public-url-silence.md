---
id: html-create-react-app-public-url-silence
language: html
category: import
expectation: silence
cites: "Create React App, Using the Public Folder"
---

## Rule

`%PUBLIC_URL%` is a value of a build, so the address is not followed.

## Files

```json path=package.json
{ "dependencies": { "react-scripts": "5.0.1" } }
```

```html path=public/index.html
<link rel="icon" href="%PUBLIC_URL%/x.ico">
```

```asset path=public/x.ico
x
```

## Expect

- silence
- public/index.html:1 answers absent unfollowed
