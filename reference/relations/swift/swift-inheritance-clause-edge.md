---
id: swift-inheritance-clause-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Types, Type Inheritance Clause"
---

## Rule

A superclass and a protocol in the list after the colon are types, each on the line its name starts on.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Base.swift
class Base {}
```

```swift path=Sources/App/b/Shape.swift
protocol Shape {}
```

```swift path=Sources/App/c/Sub.swift
final class Sub: Base,
  Shape {}
```

## Expect

- Sources/App/c/Sub.swift:1 -> node:a
- Sources/App/c/Sub.swift:2 -> node:b
