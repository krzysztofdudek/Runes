---
id: swift-enclosing-type-past-library-supertype-edge
language: swift
category: nested
expectation: edge
cites: "ASTScopeLookup.cpp; a trial over a Swift application"
---

## Rule

A supertype of a library does not end the search: the type around it is asked before the file level.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Place.swift
struct Place {}
```

```swift path=Sources/App/b/CardPlace.swift
extension Card { struct Place: Equatable {} }
```

```swift path=Sources/App/c/Card.swift
struct Card {
  struct Found: Equatable { var p: Place? }
}
```

## Expect

- Sources/App/b/CardPlace.swift:1 -> node:c
- Sources/App/c/Card.swift:2 -> node:b
