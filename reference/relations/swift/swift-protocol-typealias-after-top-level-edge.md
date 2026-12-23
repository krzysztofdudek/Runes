---
id: swift-protocol-typealias-after-top-level-edge
language: swift
category: trap
expectation: edge
cites: "TypeCheckNameLookup.cpp; try 35 of the note"
---

## Rule

In the place of a type the type of the module comes before a `typealias` of an extension of an adopted protocol.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Theme.swift
struct Theme {}
```

```swift path=Sources/App/b/Shape.swift
protocol Shape {}
extension Shape { typealias Theme = Int }
```

```swift path=Sources/App/c/Square.swift
struct Square: Shape {
  func f(_ t: Theme?) {}
}
```

## Expect

- Sources/App/c/Square.swift:1 -> node:b
- Sources/App/c/Square.swift:2 -> node:a
