---
id: swift-string-interpolation-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, LexicalStructure, String Literals"
---

## Rule

What stands in `\(…)` inside a string is ordinary code.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { static let count = 1 }
```

```swift path=Sources/App/b/Use.swift
let s = "orders: \(Order.count)"
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
