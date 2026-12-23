---
id: swift-protocol-alias-in-expression-edge
language: swift
category: nested
expectation: edge
cites: "TypeCheckNameLookup.cpp; the check of this design"
---

## Rule

In an expression an alias of an adopted protocol comes before a type of the module; in the place of a type it comes after it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Theme.swift
struct Theme { static let one = 1 }
```

```swift path=Sources/App/b/Shape.swift
protocol Shape {}
struct Other { static let two = 1 }
extension Shape { typealias Theme = Other }
```

```swift path=Sources/App/c/Square.swift
struct Square: Shape {
  func f() -> Int { Theme.two }
  var t: Theme?
}
```

## Expect

- Sources/App/c/Square.swift:1 -> node:b
- Sources/App/c/Square.swift:2 -> node:b
- Sources/App/c/Square.swift:3 -> node:a
