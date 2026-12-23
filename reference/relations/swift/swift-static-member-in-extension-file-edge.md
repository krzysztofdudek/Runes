---
id: swift-static-member-in-extension-file-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Declarations, Extension Declaration"
---

## Rule

A member that an extension declares leads to the file of the extension too, beside the file of the type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/OrderEmpty.swift
extension Order { static let empty = Order() }
```

```swift path=Sources/App/c/Use.swift
let o = Order.empty
```

## Expect

- Sources/App/c/Use.swift:1 -> node:a
- Sources/App/c/Use.swift:1 -> node:b
- Sources/App/b/OrderEmpty.swift:1 -> node:a
