---
id: swift-library-macro-body-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Macro-Expansion Expression"
---

## Rule

A macro of a library is outside the repository, but its arguments and its closure are ordinary code, as in `#Preview { OrderView() }`.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/OrderView.swift
struct OrderView {}
```

```swift path=Sources/App/b/Preview.swift
#Preview("Dark") {
  OrderView()
}
```

## Expect

- Sources/App/b/Preview.swift:2 -> node:a
