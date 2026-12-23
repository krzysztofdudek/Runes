---
id: swift-key-path-member-of-value-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Key-Path Expression and Key-Path String Expression; SE-0438; try of 23 December with swiftc 6.4.4"
---

## Rule

A key path names the member of a value, and after Type the one of the type itself, where both have the name. So does #keyPath.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
class Order {}
```

```swift path=Sources/App/b/Value.swift
extension Order { @objc var total: Int { 0 } }
```

```swift path=Sources/App/c/Static.swift
extension Order { static var total: Int { 1 } }
```

```swift path=Sources/App/d/Use.swift
let a = \Order.total
let b = \Order.Type.total
let c = #keyPath(Order.total)
```

## Expect

- Sources/App/b/Value.swift:1 -> node:a
- Sources/App/c/Static.swift:1 -> node:a
- Sources/App/d/Use.swift:1 -> node:a
- Sources/App/d/Use.swift:1 -> node:b
- Sources/App/d/Use.swift:2 -> node:a
- Sources/App/d/Use.swift:2 -> node:c
- Sources/App/d/Use.swift:3 -> node:a
- Sources/App/d/Use.swift:3 -> node:b
