---
id: swift-value-does-not-shadow-type-position-edge
language: swift
category: trap
expectation: edge
cites: "try 54 of the note"
---

## Rule

In the place of a type a property of the same name does not hide the type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Text.swift
struct Text {}
```

```swift path=Sources/App/b/Row.swift
struct Row { let Text: Text }
```

## Expect

- Sources/App/b/Row.swift:1 -> node:a
