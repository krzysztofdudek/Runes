---
id: swift-own-function-hides-imported-type-silence
language: swift
category: trap
expectation: silence
cites: "UnqualifiedLookup.cpp; try 60 of the note"
---

## Rule

In an expression a function of the own module hides a type of an imported module. A function gives no edge, and the type of the imported module is never named.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Label.swift
public struct Label { public init(_ s: String) {} }
```

```swift path=Sources/App/a/Label.swift
func Label(_ s: String) -> Int { 1 }
```

```swift path=Sources/App/b/Use.swift
import Core
let t = Label("a")
```

## Expect

- Sources/App/b/Use.swift:1 -> node:Core
- Sources/App/b/Use.swift:2 answers absent unfollowed
