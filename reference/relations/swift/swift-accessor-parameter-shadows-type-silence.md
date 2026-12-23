---
id: swift-accessor-parameter-shadows-type-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Declarations, Getters and Setters; try 59 of the note"
---

## Rule

A parameter of `set`, `willSet` or `didSet` hides a type like any other parameter.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { static let count = 1 }
```

```swift path=Sources/App/b/Use.swift
struct S { var a: String { get { "" } set(Order) { _ = Order.count } } }
```

## Expect

- silence
