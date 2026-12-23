---
id: swift-private-type-not-visible-edge
language: swift
category: trap
expectation: edge
cites: "try 17 of the note"
---

## Rule

A `private` type at the top of a file is seen in that file alone, so another file of the same name neither hides nor competes with it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/A.swift
private struct S {}
struct A { private var s = S() }
```

```swift path=Sources/App/b/B.swift
private struct S {}
struct B { private var s = S(); var a: A? }
```

## Expect

- Sources/App/b/B.swift:2 -> node:a
