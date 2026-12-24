import Foundation

enum Difficulty: String, Codable, CaseIterable { case easy, normal, hard }

/// ACAAN rules. The JSON is interchangeable with the web app's export.
///
/// PLACEHOLDER: the break rule and the handling rules are NOT included. They have
/// to come from the routine's own instructions, which were not supplied, and must
/// not be invented. Stage 1 works; stages 2 and 3 stay locked until rules are
/// entered in Settings → ACAAN rules. See docs/ACAAN_RULES.md.
struct AcaanConfig: Codable, Equatable {
    struct Rule: Codable, Equatable, Identifiable {
        var id = UUID()
        /// Condition; empty = always. The first rule that matches decides.
        var when = ""
        /// Break rules: formulas. Handling rules: option ids. The first is shown as the solution.
        var accept: [String] = []
        var note: String? = nil
        private enum CodingKeys: String, CodingKey { case when, accept, note }
        static func == (a: Rule, b: Rule) -> Bool { a.when == b.when && a.accept == b.accept && a.note == b.note }
    }
    struct Option: Codable, Equatable, Identifiable { var id: String; var label: String }

    /// Where the rules came from. Required before they can be used.
    var source = ""
    var breakQuestion = ""
    var breakRules: [Rule] = []
    var handlingQuestion = ""
    var handlingOptions: [Option] = []
    var handlingRules: [Rule] = []
    var challengeSeconds = Seconds()
    struct Seconds: Codable, Equatable {
        var easy = 45, normal = 25, hard = 12
        subscript(d: Difficulty) -> Int { d == .easy ? easy : d == .hard ? hard : normal }
    }
    var hasRules: Bool { !breakRules.isEmpty || !handlingRules.isEmpty }
}

struct AcaanEngine {
    static let breakVars: Set<String> = ["pos", "num", "deck", "value", "suit", "red"]
    struct Solution: Equatable { var breaks: [Double]?; var handling: [String]? }

    /// Problems that stop the rules being used, e.g. a typo in a formula.
    private(set) var errors: [String] = []
    private var breakRules: [(when: Expression, accept: [Expression])] = []
    private var handlingRules: [(when: Expression, accept: [String])] = []
    private let optionCount: Int
    var breakReady: Bool { errors.isEmpty && !breakRules.isEmpty }
    var handlingReady: Bool { errors.isEmpty && !handlingRules.isEmpty && optionCount > 1 }

    init(_ c: AcaanConfig) {
        optionCount = c.handlingOptions.count
        var errors: [String] = []
        func compile(_ s: String, _ vars: Set<String>, _ place: String) -> Expression? {
            do { return try Expression(s, variables: vars) } catch {
                errors.append("\(place): \((error as? Expression.Failure)?.message ?? "\(error)")")
                return nil
            }
        }
        func condition(_ s: String, _ vars: Set<String>, _ place: String) -> Expression? {
            compile(s.allSatisfy(\.isWhitespace) ? "1" : s, vars, place)
        }
        for (i, r) in c.breakRules.enumerated() {
            let answers = r.accept.filter { !$0.allSatisfy(\.isWhitespace) }
            if answers.isEmpty { errors.append("Break rule \(i + 1): no answer given") }
            let w = condition(r.when, Self.breakVars, "Break rule \(i + 1) condition")
            let a = answers.compactMap { compile($0, Self.breakVars, "Break rule \(i + 1) answer") }
            if let w { breakRules.append((w, a)) }
        }
        let ids = Set(c.handlingOptions.map(\.id))
        if ids.count != c.handlingOptions.count { errors.append("Handling options: two options share an id") }
        if c.handlingOptions.contains(where: { $0.label.allSatisfy(\.isWhitespace) }) { errors.append("Handling options: an option has no text") }
        for (i, r) in c.handlingRules.enumerated() {
            if r.accept.isEmpty { errors.append("Handling rule \(i + 1): no option selected") }
            for id in r.accept where !ids.contains(id) { errors.append("Handling rule \(i + 1): unknown option \"\(id)\"") }
            let vars = c.breakRules.isEmpty ? Self.breakVars : Self.breakVars.union(["brk"])
            if let w = condition(r.when, vars, "Handling rule \(i + 1) condition") { handlingRules.append((w, r.accept)) }
        }
        self.errors = errors
    }

    func solve(_ stack: Stack, card: String, number: Int) -> Solution {
        guard errors.isEmpty, let pos = stack.position(of: card), let c = Card.parse(card) else { return Solution() }
        var v: Expression.Vars = [
            "pos": Double(pos), "num": Double(number), "deck": 52, "red": c.suit.isRed ? 1 : 0,
            "value": Double(Card.values.firstIndex(of: c.value)! + 1), "suit": Double(Suit.allCases.firstIndex(of: c.suit)! + 1),
        ]
        let breaks = breakRules.first { $0.when(v) != 0 }?.accept.map { $0(v) }
        v["brk"] = breaks?.first ?? .nan
        return Solution(breaks: breaks, handling: handlingRules.first { $0.when(v) != 0 }?.accept)
    }
}

/// Result of trying every card with every number.
struct Coverage {
    var errors: [String] = [], problems: [String] = [], problemCount = 0, checked = 0
    var isValid: Bool { errors.isEmpty && problemCount == 0 }

    static func check(_ c: AcaanConfig, _ stack: Stack) -> Coverage {
        let engine = AcaanEngine(c)
        var r = Coverage(errors: engine.errors)
        if !c.handlingRules.isEmpty, c.handlingOptions.count < 2 { r.errors.append("Handling needs at least two options") }
        guard r.errors.isEmpty else { return r }
        func add(_ card: String, _ n: Int, _ why: String) {
            r.problemCount += 1
            if r.problems.count < 6 { r.problems.append("\(Card.label(card)), \(n): \(why)") }
        }
        for card in stack.cards {
            for n in 1...52 {
                r.checked += 1
                let s = engine.solve(stack, card: card, number: n)
                if !c.breakRules.isEmpty {
                    if let b = s.breaks {
                        if b.contains(where: { !(0...52).contains($0) || $0 != $0.rounded() }) { add(card, n, "break must be a whole number from 0 to 52") }
                    } else { add(card, n, "no break rule matches") }
                }
                if !c.handlingRules.isEmpty, s.handling == nil { add(card, n, "no handling rule matches") }
            }
        }
        return r
    }
}
