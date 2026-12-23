---
id: swift-type-member-and-unapplied-method-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Explicit Member Expression; try of 23 December with swiftc 6.4.4"
---

## Rule

A `static` property, a method named without a call, and a property named in a key path lead to the file that declares them.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Shared.swift
extension Order { static var shared: Order { Order() } }
```

```swift path=Sources/App/c/Save.swift
extension Order { func save() {} }
```

```swift path=Sources/App/d/Total.swift
extension Order { var total: Int { 0 } }
```

```swift path=Sources/App/e/Use.swift
let a = Order.shared
let b = Order.save
let c = \Order.total
```

## Expect

- Sources/App/b/Shared.swift:1 -> node:a
- Sources/App/c/Save.swift:1 -> node:a
- Sources/App/d/Total.swift:1 -> node:a
- Sources/App/e/Use.swift:1 -> node:a
- Sources/App/e/Use.swift:1 -> node:b
- Sources/App/e/Use.swift:2 -> node:a
- Sources/App/e/Use.swift:2 -> node:c
- Sources/App/e/Use.swift:3 -> node:a
- Sources/App/e/Use.swift:3 -> node:d
