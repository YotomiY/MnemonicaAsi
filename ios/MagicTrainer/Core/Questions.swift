import Foundation

/// Raw values match the web app, so exported histories can be moved between the two.
enum Kind: String, Codable, CaseIterable, Hashable {
    case identify = "bf_identify"
    case numberToCard = "mn_num2card", cardToNumber = "mn_card2num"
    case next = "mn_next", previous = "mn_prev", missing = "mn_missing", difference = "mn_diff"
    case position = "ac_position", breakPoint = "ac_break", handling = "ac_handling"

    var module: ModuleID { rawValue.hasPrefix("bf") ? .butterfly : rawValue.hasPrefix("mn") ? .mnemonica : .acaan }
    var stage: Int? { [.position: 1, .breakPoint: 2, .handling: 3][self] }
    var label: Phrase {
        switch self {
        case .identify: Phrase("Identify the marked card", "Identificar la carta marcada")
        case .numberToCard: Phrase("Number → card", "Número → carta")
        case .cardToNumber: Phrase("Card → number", "Carta → número")
        case .next: Phrase("Next card", "Carta siguiente")
        case .previous: Phrase("Previous card", "Carta anterior")
        case .missing: Phrase("Missing card", "Carta que falta")
        case .difference: Phrase("Position difference", "Diferencia de posiciones")
        case .position: Phrase("1 · Position", "1 · Posición")
        case .breakPoint: Phrase("2 · Break", "2 · Break")
        case .handling: Phrase("3 · Handling", "3 · Manejo")
        }
    }
}

/// The minimum needed to ask a question again.
struct QuestionSpec: Hashable {
    var kind: Kind
    var card: String
    var other: String? = nil
    var num: Int? = nil
}

struct Question: Identifiable, Equatable {
    enum Input: Equatable {
        case card(specials: [String])
        case number(ClosedRange<Int>)
        case cards([String])
        case options([AcaanConfig.Option])
        case flash
    }
    enum Display: Equatable {
        case back(exposure: Double?)
        case card
        case number(Int)
        case pair(String, String)
        case sequence([Int])
        /// Difficulty decides whether the card stays visible and the position is repeated.
        case acaan(number: Int, showCard: Bool, showPosition: Bool)
    }
    let id = UUID()
    let spec: QuestionSpec
    let prompt: Phrase
    let display: Display
    let input: Input
    /// The first answer is the one shown as the solution.
    let accepted: [String]
    let solution: String
    let pos: Int?
    /// Explains a solution with more than one answer.
    var note: String? = nil
    /// Set when the solution is a card that can be shown.
    var solutionCard: String? { Card.standard.contains(accepted[0]) || Card.specials.contains(accepted[0]) ? accepted[0] : nil }

    /// Canonical answer, or nil when it can't be used and must not be recorded.
    func normalize(_ raw: String) -> String? {
        switch input {
        case .number(let r): Int(raw).flatMap { r.contains($0) ? String($0) : nil }
        case .card(let specials): Card.standard.contains(raw) || specials.contains(raw) ? raw : nil
        case .cards(let c): c.contains(raw) ? raw : nil
        case .options(let o): o.contains { $0.id == raw } ? raw : nil
        case .flash: ["known", "missed"].contains(raw) ? raw : nil
        }
    }
    func isCorrect(_ answer: String) -> Bool { input == .flash ? answer == "known" : accepted.contains(answer) }
}

struct QuestionBuilder {
    enum Style { case typed, choice, flash }
    var stack: Stack
    var acaanConfig: AcaanConfig
    var engine: AcaanEngine
    var difficulty: Difficulty
    var style: Style = .typed
    var diffMode: DiffMode = .forward
    var disabled: Set<String> = []

    static let exposure: [Difficulty: Double] = [.normal: 8, .hard: 2.5]

    /// Wrong positions for multiple choice: near neighbours when hard, anything when easy.
    static func distractors(_ pos: Int, _ d: Difficulty) -> [Int] {
        let spread = d == .easy ? 25 : d == .hard ? 3 : 10
        return Array(Set((1...spread).flatMap { [Stack.wrap(pos + $0), Stack.wrap(pos - $0)] }).subtracting([pos]).shuffled().prefix(3))
    }

    /// nil when the question can't be asked, e.g. an ACAAN stage without rules.
    func build(_ s: QuestionSpec) -> Question? {
        if s.kind == .identify {
            guard !disabled.contains(s.card) else { return nil }
            return Question(spec: s, prompt: Phrase("Which card is this?", "¿Qué carta es?"),
                            display: .back(exposure: Self.exposure[difficulty]),
                            input: .card(specials: Card.specials.filter { !disabled.contains($0) }),
                            accepted: [s.card], solution: Card.label(s.card), pos: nil)
        }
        guard let pos = stack.position(of: s.card) else { return nil }

        func askCard(_ p: Int, _ prompt: Phrase, _ display: Question.Display) -> Question {
            let c = stack.card(at: p)
            let input: Question.Input = switch style {
            case .flash: .flash
            case .choice: .cards(([p] + Self.distractors(p, difficulty)).shuffled().map(stack.card(at:)))
            case .typed: .card(specials: [])
            }
            return Question(spec: s, prompt: prompt, display: display, input: input, accepted: [c], solution: Card.label(c), pos: pos)
        }
        func askNumber(_ n: Int, _ prompt: Phrase, _ display: Question.Display, _ range: ClosedRange<Int>) -> Question {
            var input = Question.Input.number(range)
            if style == .flash { input = .flash }
            if style == .choice, s.kind == .cardToNumber {
                input = .options(([n] + Self.distractors(n, difficulty)).shuffled().map { .init(id: String($0), label: String($0)) })
            }
            return Question(spec: s, prompt: prompt, display: display, input: input, accepted: [String(n)], solution: String(n), pos: pos)
        }

        switch s.kind {
        case .identify: return nil
        case .numberToCard: return askCard(pos, Phrase("Which card is at this position?", "¿Qué carta está en esta posición?"), .number(pos))
        case .cardToNumber: return askNumber(pos, Phrase("What position is this card?", "¿En qué posición está esta carta?"), .card, 1...52)
        case .next: return askCard(Stack.wrap(pos + 1), Phrase("Which card comes next?", "¿Qué carta va después?"), .card)
        case .previous: return askCard(Stack.wrap(pos - 1), Phrase("Which card comes before it?", "¿Qué carta va antes?"), .card)
        case .missing: return askCard(pos, Phrase("Which card is missing?", "¿Qué carta falta?"), .sequence((-2...2).map { Stack.wrap(pos + $0) }))
        case .difference:
            guard let o = s.other, let q = stack.position(of: o) else { return nil }
            return askNumber(Stack.difference(pos, q, diffMode),
                             diffMode == .forward ? Phrase("How many positions forward, wrapping after 52?", "¿Cuántas posiciones hacia delante? Tras la 52 sigue la 1.")
                                                  : Phrase("How many positions apart?", "¿Cuántas posiciones las separan?"),
                             .pair(s.card, o), 0...51)
        case .position, .breakPoint, .handling:
            guard let num = s.num else { return nil }
            let first = s.kind == .position
            let display = Question.Display.acaan(number: num, showCard: first || difficulty != .hard, showPosition: !first && difficulty == .easy)
            if first {
                return Question(spec: s, prompt: Phrase("What is this card's position in the stack?", "¿Cuál es la posición de la carta?"),
                                display: display, input: .number(1...52), accepted: [String(pos)], solution: String(pos), pos: pos)
            }
            let solved = engine.solve(stack, card: s.card, number: num)
            if s.kind == .breakPoint {
                // The stack may have changed since the rules were checked.
                guard engine.breakReady, let found = solved.breaks, found.allSatisfy({ (0...52).contains($0) }) else { return nil }
                let b = found.map { String(Int($0)) }
                let q = acaanConfig.breakQuestion
                return Question(spec: s, prompt: q.isEmpty ? Phrase("Where must the break be?", "¿Dónde hay que obtener la break?") : Phrase(q, q),
                                display: display, input: .number(0...52), accepted: b, solution: b.joined(separator: " / "), pos: pos, note: solved.note)
            }
            guard engine.handlingReady, let h = solved.handling else { return nil }
            let q = acaanConfig.handlingQuestion
            let names = h.map { id in acaanConfig.handlingOptions.first { $0.id == id }?.label ?? id }
            return Question(spec: s, prompt: q.isEmpty ? Phrase("How must the deck be taken?", "¿De qué manera hay que coger el mazo?") : Phrase(q, q),
                            display: display, input: .options(acaanConfig.handlingOptions), accepted: h, solution: names.joined(separator: " / "), pos: pos)
        }
    }
}

/// Chooses what a session asks. ACAAN returns one inner array per exercise.
enum Plans {
    static func butterfly(_ o: ButterflyOptions, disabled: Set<String>) -> [QuestionSpec] {
        var g = SystemRandomNumberGenerator()
        let pool = (Card.standard + (o.includeSpecials ? Card.specials : [])).filter { !disabled.contains($0) }
        return Draw.from(pool, count: o.count, order: o.sequential ? .asc : .shuffle, using: &g).map { QuestionSpec(kind: .identify, card: $0) }
    }
    static func mnemonica(_ o: MnemonicaOptions, _ stack: Stack, weight: ((Int) -> Double)? = nil) -> [QuestionSpec] {
        var g = SystemRandomNumberGenerator()
        let pool = Ranges.select(o.range) ?? []
        let kinds: [Kind] = o.mode == .challenge ? o.challenges
            : o.direction == .n2c ? [.numberToCard] : o.direction == .c2n ? [.cardToNumber] : [.numberToCard, .cardToNumber]
        guard !kinds.isEmpty else { return [] }
        return Draw.from(pool, count: o.count, order: o.order, weight: o.prioritize ? weight : nil, using: &g).map { p in
            let kind = kinds.randomElement()!
            var s = QuestionSpec(kind: kind, card: stack.card(at: p))
            if kind == .difference { s.other = stack.card(at: (pool.count > 1 ? pool : Array(1...52)).filter { $0 != p }.randomElement()!) }
            return s
        }
    }
    static func acaan(_ o: AcaanOptions, _ stack: Stack, stages: [Int]) -> [[QuestionSpec]] {
        var g = SystemRandomNumberGenerator()
        let pool = Ranges.select(o.include, except: o.exclude) ?? []
        let kinds: [Kind] = [.position, .breakPoint, .handling].filter { stages.contains($0.stage!) }
        return Draw.from(pool, count: o.count, order: o.sequential ? .asc : .shuffle, using: &g).map { p in
            let n = Int.random(in: min(o.numMin, o.numMax)...max(o.numMin, o.numMax))
            return kinds.map { QuestionSpec(kind: $0, card: stack.card(at: p), num: n) }
        }
    }
    /// Missed stages of one ACAAN exercise are asked together again.
    static func group(_ specs: [QuestionSpec]) -> [[QuestionSpec]] {
        var out: [[QuestionSpec]] = [], index: [String: Int] = [:]
        for s in specs {
            if s.kind.module == .acaan {
                let key = "\(s.card)|\(s.num ?? 0)"
                if let i = index[key] { out[i].append(s); continue }
                index[key] = out.count
            }
            out.append([s])
        }
        return out.map { $0.sorted { ($0.kind.stage ?? 0) < ($1.kind.stage ?? 0) } }
    }
}
