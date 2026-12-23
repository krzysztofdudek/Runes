---
id: swift-instance-member-on-type-silence
language: swift
category: builtin
expectation: silence
cites: "The Swift Programming Language, Properties, Type Properties; try of 23 December with swiftc 6.4.4"
---

## Rule

A member named on a type is a member of the type itself. A property of a value that an extension adds to a type of a library is not the library's `static` member of that name.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Seconds.swift
extension Duration { var seconds: Int { 1 } }
```

```swift path=Sources/App/b/Use.swift
let a = Duration.seconds(60)
```

## Expect

- silence
