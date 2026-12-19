// swift-tools-version:5.9
import PackageDescription

// Build TeqliCore.xcframework first with scripts/build-swift.sh.
let package = Package(
    name: "Teqli",
    platforms: [.iOS(.v15), .macOS(.v13)],
    products: [.library(name: "Teqli", targets: ["Teqli"])],
    targets: [
        .binaryTarget(name: "TeqliCore", path: "TeqliCore.xcframework"),
        .target(name: "Teqli", dependencies: ["TeqliCore"]),
        .testTarget(name: "TeqliTests", dependencies: ["Teqli"]),
    ]
)
