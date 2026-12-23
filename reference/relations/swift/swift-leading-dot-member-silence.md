---
id: swift-leading-dot-member-silence
language: swift
category: dynamic
expectation: silence
cites: "The Swift Programming Language, Expressions, Implicit Member Expression; try 14 of the note"
---

## Rule

A member behind a dot alone takes its type from the context, which the source does not write.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Color.swift
enum Color { case red }
struct Paint { init(_ c: Color) {} }
func paint() -> (Color) -> Void { { _ in } }
```

```swift path=Sources/App/b/Use.swift
func f() { paint()(.red) }
```

## Expect

- silence
