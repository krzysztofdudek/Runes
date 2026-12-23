---
id: swift-two-imports-type-position-silence
language: swift
category: trap
expectation: silence
cites: "the same; try 05 of the note"
---

## Rule

In the place of a type the compiler refuses a name two imports give. It does not compile, on purpose.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Tokens"), .target(name: "Models"), .target(name: "App", dependencies: ["Tokens", "Models"])])
```

```swift path=Sources/Tokens/Tone.swift
public enum Tone { case gold }
```

```swift path=Sources/Models/Tone.swift
public struct Tone {}
```

```swift path=Sources/App/Use.swift
import Tokens
import Models
let a: Tone? = nil
```

## Expect

- Sources/App/Use.swift:1 -> node:Tokens
- Sources/App/Use.swift:2 -> node:Models
- Sources/App/Use.swift:3 answers ambiguous Sources/Models/Tone.swift, Sources/Tokens/Tone.swift
