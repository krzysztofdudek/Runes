---
id: swift-inherited-nested-type-edge
language: swift
category: nested
expectation: edge
cites: "try 07 of the note"
---

## Rule

A type nested in a superclass of another file hides the type of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Style.swift
struct Style {}
```

```swift path=Sources/App/b/Base.swift
class Base { struct Style {} }
```

```swift path=Sources/App/c/Sub.swift
class Sub: Base {
  var s: Style?
}
```

## Expect

- Sources/App/c/Sub.swift:1 -> node:b
- Sources/App/c/Sub.swift:2 -> node:b
