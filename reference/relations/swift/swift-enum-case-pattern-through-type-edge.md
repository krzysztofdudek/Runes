---
id: swift-enum-case-pattern-through-type-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Patterns, Enumeration Case Pattern |"
---

## Rule

A pattern that writes the type before the case names the type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Part.swift
enum Part { case list(Int) }
```

```swift path=Sources/App/b/Use.swift
func f(_ a: Any) {
  if case Part.list(let n)? = a as? Part { _ = n }
}
```

## Expect

- Sources/App/b/Use.swift:2 -> node:a
