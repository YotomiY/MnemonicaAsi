import Foundation

enum Difficulty: String, Codable, CaseIterable { case easy, normal, hard }

/// ACAAN rules. The JSON is interchangeable with the web app's export.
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
    /// The routine as its author describes it, the same rules as the web app.
    /// The tests check them by shifting a real deck.
    static let book: AcaanConfig = {
        var c = AcaanConfig()
        c.source = "Asi Wind, Repertoire, \"A.W.A.C.A.A.N.\", pp. 20-27"
        c.breakRules = [
            Rule(when: "num == pos", accept: ["0"]),
            Rule(when: "num < pos", accept: ["pos - num"]),
            // The slide card moves to the bottom, which costs one card here. The book describes
            // this as a low position with a high number; these are exactly the cases it affects.
            Rule(when: "num - pos >= 26 and num < 52", accept: ["51 - (num - pos)", "52 - (num - pos)"],
                 note: "First number with the slide card, second without it. | El primer número, con la carta deslizante; el segundo, sin ella."),
            Rule(accept: ["52 - (num - pos)"]),
        ]
        c.handlingOptions = [
            Option(id: "right", label: "Box in the right hand, left hand takes the cards out | Caja en la mano derecha; la izquierda saca las cartas"),
            Option(id: "left", label: "Box goes to the left hand, right hand takes the cards out | La caja pasa a la izquierda; la derecha saca las cartas"),
            Option(id: "none", label: "No shift, take the cards out as they are | Sin salto; se sacan las cartas tal cual"),
        ]
        c.handlingRules = [
            Rule(when: "num == pos", accept: ["none"]),
            // The book separates breaks below and above 26 and leaves 26 itself open.
            Rule(when: "abs(pos - num) == 26", accept: ["right", "left"]),
            Rule(when: "brk < 26", accept: ["right"]),
            Rule(accept: ["left"]),
        ]
        return c
    }()

    /// Picks a language from "English | Español". Text without the bar serves both.
    static func pick(_ text: String, _ lang: Lang) -> String {
        let parts = text.components(separatedBy: " | ")
        return lang == .es && parts.count > 1 ? parts[1] : parts[0]
    }
    func localized(_ lang: Lang) -> AcaanConfig {
        var c = self
        for i in c.handlingOptions.indices { c.handlingOptions[i].label = Self.pick(c.handlingOptions[i].label, lang) }
        return c
    }

    var hasRules: Bool { !breakRules.isEmpty || !handlingRules.isEmpty }
}

struct AcaanEngine {
    static let breakVars: Set<String> = ["pos", "num", "deck", "value", "suit", "red"]
    struct Solution: Equatable { var breaks: [Double]?; var handling: [String]?; var note: String? }

    /// Problems that stop the rules being used, e.g. a typo in a formula.
    private(set) var errors: [String] = []
    private var breakRules: [(when: Expression, accept: [Expression], note: String?)] = []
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
            if let w { breakRules.append((w, a, r.note?.isEmpty == false ? r.note : nil)) }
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
        let rule = breakRules.first { $0.when(v) != 0 }
        let breaks = rule?.accept.map { $0(v) }
        v["brk"] = breaks?.first ?? .nan
        return Solution(breaks: breaks, handling: handlingRules.first { $0.when(v) != 0 }?.accept, note: rule?.note)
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
