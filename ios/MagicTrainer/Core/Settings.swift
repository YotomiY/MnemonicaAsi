import Foundation

enum ModuleID: String, Codable, CaseIterable, Hashable {
    case butterfly, mnemonica, acaan, custom
    static let trainers: [ModuleID] = [.butterfly, .mnemonica, .acaan]
}
enum MnemonicaMode: String, Codable, CaseIterable { case typed, flashcard, choice, timed, challenge }
enum Direction: String, Codable, CaseIterable { case n2c, c2n, mixed }
enum AcaanMode: String, Codable, CaseIterable { case practice, speed, accuracy, challenge, review }
enum Theme: String, Codable, CaseIterable { case system, dark, light }

struct ButterflyOptions: Codable, Equatable {
    var count = 20
    var difficulty = Difficulty.easy
    var sequential = false
    var includeSpecials = false
}
struct MnemonicaOptions: Codable, Equatable {
    var count = 20
    var difficulty = Difficulty.normal
    var mode = MnemonicaMode.typed
    var direction = Direction.mixed
    var order = Order.shuffle
    var range = "1-52"
    var limitSeconds = 8
    var prioritize = false
    var challenges: [Kind] = [.next, .previous, .missing, .difference]
    var diffMode = DiffMode.forward
}
struct AcaanOptions: Codable, Equatable {
    var count = 10
    var difficulty = Difficulty.normal
    var mode = AcaanMode.practice
    var stages = [1, 2, 3]
    var sequential = false
    var include = "1-52"
    var exclude = ""
    var numMin = 1
    var numMax = 52
    /// Seconds per exercise in Speed and Challenge. 0 = none (Challenge uses the configured limit).
    var maxSeconds = 0
    var answersAtEnd = false
}
struct Settings: Codable, Equatable {
    var name = ""
    var lang = Lang.en
    var theme = Theme.dark
    var sound = true
    var haptics = true
    var animations = true
    var timer = true
    var autoAdvance = false
    var autoSubmit = false
    var showStats = true
    var goals: [String: Int] = ["butterfly": 20, "mnemonica": 30, "acaan": 10]
    var custom: [String: Int] = ["bf_identify": 5, "mn_num2card": 5, "mn_card2num": 5, "mn_diff": 3, "acaan": 3]
    var butterfly = ButterflyOptions()
    var mnemonica = MnemonicaOptions()
    var acaan = AcaanOptions()
}
struct Config: Codable, Equatable {
    var stack = Stack.mnemonica.cards
    var disabledCards: [String] = []
    var acaan = AcaanConfig.book
}

enum Merge {
    /// Decodes over the default value, so options added in later versions keep their default.
    static func decode<T: Codable>(_ data: Data, over base: T) -> T? {
        guard let saved = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let baseData = try? JSONEncoder().encode(base),
              let defaults = try? JSONSerialization.jsonObject(with: baseData) as? [String: Any],
              let merged = try? JSONSerialization.data(withJSONObject: merge(defaults, saved)) else { return nil }
        return try? JSONDecoder().decode(T.self, from: merged)
    }
    private static func merge(_ a: [String: Any], _ b: [String: Any]) -> [String: Any] {
        a.merging(b) { x, y in
            if let x = x as? [String: Any], let y = y as? [String: Any] { return merge(x, y) }
            return y
        }
    }
}
