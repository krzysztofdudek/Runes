---
id: swift-if-live-condition-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Statements; try 09 of the note"
---

## Rule

A condition Runes does not know is not decided: both branches count.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
struct Bill {}
```

```swift path=Sources/App/b/Use.swift
#if DEBUG
let a = Order()
#else
let a = Bill()
#endif
```

## Expect

- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:4 -> node:a
