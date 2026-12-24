// swift-tools-version:5.9
// Lets the training logic be tested with `swift test`, without Xcode or a simulator.
// The app itself is built from MagicTrainer.xcodeproj.
import PackageDescription

let package = Package(
    name: "TrainerCore",
    platforms: [.macOS(.v14), .iOS(.v17)],
    targets: [
        .target(name: "TrainerCore", path: "MagicTrainer/Core"),
        .testTarget(name: "TrainerCoreTests", dependencies: ["TrainerCore"]),
    ]
)
