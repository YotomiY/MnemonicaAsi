import Foundation

enum Lang: String, Codable, CaseIterable { case en, es }

/// A text in both interface languages.
struct Phrase: Hashable {
    let en: String, es: String
    init(_ en: String, _ es: String) { self.en = en; self.es = es }
    func callAsFunction(_ lang: Lang) -> String { lang == .es ? es : en }
}

enum Suit: String, CaseIterable {
    case spades = "S", hearts = "H", diamonds = "D", clubs = "C"
    var symbol: String { ["S": "♠\u{FE0E}", "H": "♥\u{FE0E}", "D": "♦\u{FE0E}", "C": "♣\u{FE0E}"][rawValue]! }
    var icon: String { ["S": "suit.spade.fill", "H": "suit.heart.fill", "D": "suit.diamond.fill", "C": "suit.club.fill"][rawValue]! }
    var isRed: Bool { self == .hearts || self == .diamonds }
    var name: Phrase {
        switch self {
        case .spades: Phrase("Spades", "Picas")
        case .hearts: Phrase("Hearts", "Corazones")
        case .diamonds: Phrase("Diamonds", "Diamantes")
        case .clubs: Phrase("Clubs", "Tréboles")
        }
    }
}

/// Card codes are the same as in the web app and the image names: "AS", "10D", "Joker_2".
enum Card {
    static let values = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
    static let standard: [String] = Suit.allCases.flatMap { s in values.map { $0 + s.rawValue } }
    static let specials = ["Blank", "Joker", "Joker_2"]

    static func parse(_ code: String) -> (value: String, suit: Suit)? {
        guard let last = code.last, let suit = Suit(rawValue: String(last)) else { return nil }
        let value = String(code.dropLast())
        return values.contains(value) ? (value, suit) : nil
    }
    static func label(_ code: String, _ lang: Lang = .en) -> String {
        if let c = parse(code) { return c.value + c.suit.symbol }
        if code == "Blank" { return lang == .es ? "Blanca" : "Blank" }
        return code.replacingOccurrences(of: "_", with: " ")
    }
    /// What VoiceOver says.
    static func spoken(_ code: String, _ lang: Lang) -> String {
        guard let c = parse(code) else { return label(code, lang) }
        return "\(c.value) \(lang == .es ? "de" : "of") \(c.suit.name(lang))"
    }
    /// Search by "10d", "10 of diamonds", "10 de diamantes", "K".
    static func matches(_ code: String, _ query: String) -> Bool {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        guard !q.isEmpty, let c = parse(code) else { return false }
        let v = c.value.lowercased()
        if v == q || code.lowercased() == q { return true }
        let forms = [Lang.en, .es].flatMap { l -> [String] in
            let n = c.suit.name(l).lowercased()
            return [n, "\(v) \(l == .es ? "de" : "of") \(n)", "\(v) \(n)"]
        }
        return forms.contains { $0 == q || (q.count > 2 && $0.hasPrefix(q)) }
    }
}
