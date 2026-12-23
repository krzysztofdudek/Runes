---
id: swift-extension-of-type-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Declarations, Extension Declaration; try 19 of the note"
---

## Rule

An extension depends on the file that declares the type it extends.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/OrderTotal.swift
extension Order { var total: Int { 1 } }
```

## Expect

- Sources/App/b/OrderTotal.swift:1 -> node:a
