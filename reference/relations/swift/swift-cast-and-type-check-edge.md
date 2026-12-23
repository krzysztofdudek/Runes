---
id: swift-cast-and-type-check-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Type-Casting Operators; Patterns, Type-Casting Patterns"
---

## Rule

The type after `as?` and `is`, and in a type-casting pattern of `case` and `catch`, is a use of it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Kinds.swift
struct Item {}
struct Failure: Error {}
```

```swift path=Sources/App/b/Use.swift
func f(_ a: Any) throws {
  _ = a as? Item
  _ = a is Item
  switch a { case let i as Item: _ = i; default: break }
  do { try f(a) } catch let e as Failure { _ = e }
}
```

## Expect

- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:3 -> node:a
- Sources/App/b/Use.swift:4 -> node:a
- Sources/App/b/Use.swift:5 -> node:a
