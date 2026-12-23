---
id: swift-payload-label-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Patterns, Enumeration Case Pattern; try 59 of the note"
---

## Rule

A label in a tuple, in an associated value or in a pattern is no use of a type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Use.swift
enum E { case a(Order: Int) }
func f(_ e: E) -> Int { let t = (Order: 1, b: 2); switch e { case .a(Order: let x): return x + t.Order } }
```

## Expect

- silence
