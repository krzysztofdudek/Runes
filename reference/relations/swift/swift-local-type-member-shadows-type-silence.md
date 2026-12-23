---
id: swift-local-type-member-shadows-type-silence
language: swift
category: trap
expectation: silence
cites: "ASTScopeLookup.cpp; vapor, RequestTests.swift"
---

## Rule

A class declared in a function has members like any other, so its alias hides a type of the repository.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Response.swift
struct Response {}
```

```swift path=Sources/App/b/Use.swift
func f() { class Delegate { typealias Response = Int; func g(_ r: Response) {} } }
```

## Expect

- silence
