---
id: swift-two-imports-same-name-silence
language: swift
category: trap
expectation: silence
cites: "try 05 of the note"
---

## Rule

A bare name that two imported modules give does not compile, and Runes picks neither.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "Other"), .target(name: "App", dependencies: ["Core", "Other"])])
```

```swift path=Sources/Core/Row.swift
public struct Row { public init() {} }
```

```swift path=Sources/Other/Row.swift
public struct Row { public init() {} }
```

```swift path=Sources/App/Use.swift
import Core
import Other
let r = Row()
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:2 -> node:Other
- Sources/App/Use.swift:3 answers ambiguous Sources/Core/Row.swift, Sources/Other/Row.swift
