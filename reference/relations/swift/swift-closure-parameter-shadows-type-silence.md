---
id: swift-closure-parameter-shadows-type-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Expressions, Closure Expression; swift-nio, SALChannelTests.swift"
---

## Rule

A parameter of a closure written without a type may have the name of a type, and hides it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Registration.swift
protocol Registration {}
```

```swift path=Sources/App/b/Use.swift
let f: (Int, Int) -> Int = { event, Registration in Registration + event }
```

## Expect

- silence
