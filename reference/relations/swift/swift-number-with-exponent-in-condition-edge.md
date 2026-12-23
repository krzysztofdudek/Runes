---
id: swift-number-with-exponent-in-condition-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, LexicalStructure, Floating-Point Literals; a trial over a Swift application"
---

## Rule

A number such as `1e-6` in the head of an `if` leaves the rest of the file readable.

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
func f(_ d: Double) -> Order? {
  if d < 1e-6 { return Order() }
  return nil
}
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
- Sources/App/b/Use.swift:2 -> node:a
