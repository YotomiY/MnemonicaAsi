import Foundation

enum DiffMode: String, Codable, CaseIterable { case forward, absolute }

/// A 52-card stack. Positions are 1 (top) to 52 (face).
struct Stack: Equatable {
    var cards: [String]

    /// Juan Tamariz's Mnemonica. The tests rebuild this order from a new deck by faro shuffles.
    static let mnemonica = Stack(cards: """
        4C 2H 7D 3C 4H 6D AS 5H 9S 2S QH 3D QC 8H 6S 5S 9H KC 2D JH 3S 8S 6H 10C 5D KD \
        2C 3H 8D 5C KS JD 8C 10S KH JC 7S 10H AD 4S 7H 4D AC 9C JS QD 7C QS 10D 6C AH 9D
        """.split(separator: " ").map(String.init))

    func card(at pos: Int) -> String { cards[pos - 1] }
    func position(of card: String) -> Int? { cards.firstIndex(of: card).map { $0 + 1 } }
    var isValid: Bool { cards.count == 52 && Set(cards) == Set(Card.standard) }

    /// The stack is cyclic: 53 is 1 again and 0 is 52.
    static func wrap(_ n: Int) -> Int { ((n - 1) % 52 + 52) % 52 + 1 }

    static func difference(_ a: Int, _ b: Int, _ mode: DiffMode) -> Int {
        mode == .absolute ? abs(a - b) : (b - a + 52) % 52
    }

    /// Reads the web app's export, or 52 codes separated by spaces, commas or lines.
    static func parse(_ text: String) -> Stack? {
        struct File: Decodable { let stack: [String] }
        let data = Data(text.utf8)
        let raw = (try? JSONDecoder().decode(File.self, from: data))?.stack
            ?? (try? JSONDecoder().decode([String].self, from: data))
            ?? text.split { " ,;\n\t\r".contains($0) }.map(String.init)
        let s = Stack(cards: raw.map { $0.uppercased() })
        return s.isValid ? s : nil
    }
}
