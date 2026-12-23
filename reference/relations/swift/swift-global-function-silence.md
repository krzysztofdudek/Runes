---
id: swift-global-function-silence
language: swift
category: usage-site
expectation: silence
cites: "The Swift Programming Language, Declarations, Top-Level Code; try 01 of the note"
---

## Rule

A function of a file is picked by the types of its arguments, among those of libraries too, so a call of it gives no edge.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Make.swift
func makeOrder() -> Int { 1 }
```

```swift path=Sources/App/b/Use.swift
let x = makeOrder()
```

## Expect

- silence
