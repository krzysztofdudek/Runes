---
id: swift-generic-parameter-shadows-type-silence
language: swift
category: trap
expectation: silence
cites: "ASTScopeLookup.cpp, lookInMyGenericParameters; try 21 of the note"
---

## Rule

A type parameter hides a type of the module with the same name.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Row.swift
struct Row {}
```

```swift path=Sources/App/b/Gen.swift
struct Gen<Row> { var r: Row }
func h<Row>(_ r: Row) {}
```

## Expect

- silence
