---
id: swift-generic-argument-and-where-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, GenericParametersAndArguments"
---

## Rule

A type argument and the constraint of a `where` clause are uses of a type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Kinds.swift
struct Item {}
protocol Shape {}
struct Box<T> {}
```

```swift path=Sources/App/b/Use.swift
let b: Array<Item> = []
func f<T>(_ t: T) where T: Shape {}
func g() { _ = Box<Item>() }
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:3 -> node:a
