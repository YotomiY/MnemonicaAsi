import XCTest
@testable import TrainerCore

final class CoreTests: XCTestCase {
    let stack = Stack.mnemonica

    /// New deck → four out-faros → reverse the top 26 → faro 18 cards → cut 9.
    func testMnemonicaMatchesItsFaroConstruction() {
        func up(_ s: String) -> [String] { Card.values.map { $0 + s } }
        func weave(_ a: ArraySlice<String>, _ b: ArraySlice<String>) -> [String] { zip(a, b).flatMap { [$0, $1] } }
        var d = up("S") + up("H") + up("D").reversed() + up("C").reversed()
        for _ in 0..<4 { d = weave(d[0..<26], d[26..<52]) }
        d = d[0..<26].reversed() + d[26..<52]
        d = weave(d[0..<18], d[18..<36]) + d[36..<52]
        d = Array(d[9...] + d[..<9])
        XCTAssertEqual(stack.cards, d)
        XCTAssertTrue(stack.isValid)
    }
    func testStackImport() {
        XCTAssertEqual(Stack.parse(stack.cards.joined(separator: ", ").lowercased()), stack)
        XCTAssertNil(Stack.parse("4C 4C"))
        XCTAssertEqual([53, 0, 52].map(Stack.wrap), [1, 52, 52])
        XCTAssertEqual(Stack.difference(50, 3, .forward), 5)
        XCTAssertEqual(Stack.difference(50, 3, .absolute), 47)
    }
    func testRanges() {
        XCTAssertEqual(Ranges.parse("1-3, 7, 11–10"), [1, 2, 3, 7, 10, 11])
        XCTAssertEqual(Ranges.parse(""), [])
        XCTAssertEqual(Ranges.parse("4, "), [4])
        for bad in ["0-3", "50-53", "a", "1-2-3", "-5", "5-"] { XCTAssertNil(Ranges.parse(bad), bad) }
        XCTAssertEqual(Ranges.select("1-5", except: "2,4"), [1, 3, 5])
    }
    func testDrawing() {
        var g = SystemRandomNumberGenerator()
        XCTAssertEqual(Draw.from([1, 2, 3], count: 4, order: .asc, using: &g), [1, 2, 3, 1])
        XCTAssertEqual(Draw.from([1, 2, 3], count: 3, order: .desc, using: &g), [3, 2, 1])
        let s = Draw.from(Array(1...52), count: 104, order: .shuffle, using: &g)
        XCTAssertEqual(Set(s[..<52]).count, 52)
        let t = Draw.from([1, 2, 3], count: 600, order: .shuffle, using: &g)
        XCTAssertFalse(zip(t, t.dropFirst()).contains { $0 == $1 })
        let w = Draw.from([1, 2], count: 4000, order: .random, weight: { $0 == 2 ? 9 : 1 }, using: &g).filter { $0 == 2 }.count
        XCTAssertEqual(Double(w) / 4000, 0.9, accuracy: 0.05)
        XCTAssertTrue(Draw.from([Int](), count: 3, order: .random, using: &g).isEmpty)
    }
    func testExpressions() throws {
        let cases: [(String, Double)] = [("1 + 2 * 3", 7), ("(1+2)*3", 9), ("10 - 3 - 2", 5), ("mod(-3, 52)", 49), ("-3 % 52", -3),
            ("2 > 1 && 1 > 2", 0), ("not 0 or 0", 1), ("1 ? 5 : 6", 5), ("0 ? 1 : 0 ? 2 : 3", 3), ("max(1, 4, 2)", 4), ("1 + 1 == 2", 1), ("--2", 2)]
        for (s, v) in cases { XCTAssertEqual(try Expression(s, variables: [])([:]), v, s) }
        XCTAssertEqual(try Expression("POS - num", variables: ["pos", "num"])(["pos": 9, "num": 4]), 5)
        for bad in ["", "1 +", "foo", "1 2", "mod(1)", "(1", "a = 1", "1; 2", "1.2.3"] { XCTAssertThrowsError(try Expression(bad, variables: []), bad) }
    }

    /// Arbitrary arithmetic for testing the engine. NOT the routine's method.
    var fake: AcaanConfig {
        var c = AcaanConfig()
        c.breakRules = [.init(when: "pos == num", accept: ["0"]), .init(when: "", accept: ["mod(pos + num, 52)", "52 - mod(pos + num, 52)"])]
        c.handlingOptions = [.init(id: "a", label: "A"), .init(id: "b", label: "B")]
        c.handlingRules = [.init(when: "brk > 26", accept: ["a"]), .init(when: "", accept: ["b"])]
        return c
    }
    func testAcaanStagesNeedRules() {
        let e = AcaanEngine(AcaanConfig())
        XCTAssertFalse(e.breakReady || e.handlingReady)
        XCTAssertNil(builder().build(.init(kind: .breakPoint, card: "AS", num: 5)))
        XCTAssertNil(builder().build(.init(kind: .handling, card: "AS", num: 5)))
    }
    /// Shifts a real deck for every card and number. The slide card, 9D, ends up at the bottom.
    func testBookRulesPutTheCardAtItsNumber() {
        let book = AcaanConfig.book, e = AcaanEngine(book), d = stack.cards
        XCTAssertTrue(Coverage.check(book, stack).isValid)
        for card in d {
            for num in 1...52 {
                let b = e.solve(stack, card: card, number: num).breaks!.map { Int($0) }
                XCTAssertEqual(Array(d[b.last!...] + d[..<b.last!])[num - 1], card)
                if b.count == 2 { XCTAssertEqual(Array(d[b[0]..<51] + d[..<b[0]] + d[51...])[num - 1], card) }
            }
        }
        let cases: [(String, Int, [Double], [String])] = [
            ("5D", 17, [8], ["right"]), ("5D", 37, [40], ["left"]), ("7D", 41, [13, 14], ["right"]), ("9C", 11, [33], ["left"]),
            ("5D", 25, [0], ["none"]), ("4C", 27, [25, 26], ["right", "left"]), ("2C", 1, [26], ["right", "left"]), ("7D", 52, [3], ["right"])]
        for (card, num, b, h) in cases {
            let s = e.solve(stack, card: card, number: num)
            XCTAssertEqual(s.breaks, b, "\(card) \(num)")
            XCTAssertEqual(s.handling, h, "\(card) \(num)")
        }
        XCTAssertTrue(book.localized(.es).handlingOptions[0].label.hasPrefix("Caja"))
    }
    func testAcaanRules() {
        let e = AcaanEngine(fake)
        XCTAssertEqual(e.solve(stack, card: "4C", number: 1), .init(breaks: [0], handling: ["b"]))
        XCTAssertEqual(e.solve(stack, card: "4C", number: 30), .init(breaks: [31, 21], handling: ["a"]))
        let c = Coverage.check(fake, stack)
        XCTAssertTrue(c.isValid)
        XCTAssertEqual(c.checked, 2704)
        var gap = fake
        gap.breakRules = [.init(when: "num > 1", accept: ["pos"])]
        XCTAssertEqual(Coverage.check(gap, stack).problemCount, 52)
        gap.breakRules = [.init(when: "", accept: ["pos - 2"])]
        XCTAssertFalse(Coverage.check(gap, stack).isValid)
        gap.breakRules = [.init(when: "", accept: ["pos +"])]
        XCTAssertFalse(AcaanEngine(gap).breakReady)
    }
    func testAcaanJSONFromTheWebApp() throws {
        let web = #"{"source":"x","breakRules":[{"when":"","accept":["pos"],"note":""}],"handlingOptions":[{"id":"a","label":"A"}],"challengeSeconds":{"hard":9}}"#
        let c = try XCTUnwrap(Merge.decode(Data(web.utf8), over: AcaanConfig()))
        XCTAssertEqual(c.breakRules.first?.accept, ["pos"])
        XCTAssertEqual([c.challengeSeconds.hard, c.challengeSeconds.easy], [9, 45])
    }

    func builder(_ style: QuestionBuilder.Style = .typed, _ d: Difficulty = .normal) -> QuestionBuilder {
        QuestionBuilder(stack: stack, acaanConfig: AcaanConfig(), engine: AcaanEngine(AcaanConfig()), difficulty: d, style: style)
    }
    func testQuestions() {
        let cases: [(QuestionSpec, String)] = [
            (.init(kind: .numberToCard, card: "AS"), "AS"), (.init(kind: .cardToNumber, card: "AS"), "7"), (.init(kind: .next, card: "9D"), "4C"),
            (.init(kind: .previous, card: "4C"), "9D"), (.init(kind: .missing, card: "AS"), "AS"), (.init(kind: .difference, card: "9D", other: "2H"), "2"),
            (.init(kind: .position, card: "9D", num: 3), "52"), (.init(kind: .identify, card: "Joker_2"), "Joker_2")]
        for (s, a) in cases { XCTAssertEqual(builder().build(s)?.accepted, [a], "\(s)") }
        for d in Difficulty.allCases {
            for _ in 0..<20 {
                guard case .cards(let c)? = builder(.choice, d).build(.init(kind: .numberToCard, card: "9D"))?.input else { return XCTFail() }
                XCTAssertEqual(Set(c).count, 4)
                XCTAssertTrue(c.contains("9D"))
            }
        }
        let q = builder().build(.init(kind: .cardToNumber, card: "AS"))!
        XCTAssertEqual(["7", "07", "0", "53", "x", ""].map(q.normalize), ["7", "7", nil, nil, nil, nil])
    }

    func questions(_ kinds: [Kind]) -> [Question] { kinds.map { k in
        let c = fake
        return QuestionBuilder(stack: stack, acaanConfig: c, engine: AcaanEngine(c), difficulty: .normal).build(.init(kind: k, card: "4C", num: 30))! } }

    func testEngineSingleQuestion() {
        var e = Engine([[builder().build(.init(kind: .cardToNumber, card: "AS"))!]], rules: .init())
        e.answer("8", seconds: 0.5)
        XCTAssertEqual(e.phase, .feedback)
        e.answer("7", seconds: 1)
        XCTAssertEqual(e.attempts.map(\.ms), [500])
        XCTAssertFalse(e.attempts[0].ok)
        e.advance()
        XCTAssertEqual(e.phase, .done)
        XCTAssertEqual(Engine([[]], rules: .init()).phase, .done)
    }
    func testEngineStagesAndSharedLimit() {
        var e = Engine([questions([.position, .breakPoint, .handling])], rules: .init(exerciseLimit: 1))
        e.answer("1", seconds: 0.4)
        e.advance()
        XCTAssertEqual(e.limit!, 0.6, accuracy: 0.001)
        e.answer(nil, seconds: 0.63)
        XCTAssertEqual(e.phase, .exercise)
        XCTAssertEqual(e.attempts.map(\.ms), [400, 600, 0])
        XCTAssertEqual(e.attempts.map(\.given), ["1", nil, nil])
        var late = Engine([questions([.position, .breakPoint])], rules: .init(immediate: false))
        late.answer("9", seconds: 1)
        XCTAssertEqual(late.phase, .question)
        XCTAssertEqual(late.q, 1)
        late.answer("31", seconds: 1)
        XCTAssertEqual(late.phase, .exercise)
    }
    func testEngineRetries() {
        var e = Engine([[builder().build(.init(kind: .cardToNumber, card: "AS"))!]], rules: .init(retryWrong: true)), n = 0
        while e.phase != .done { e.answer("1", seconds: 1); e.advance(); n += 1 }
        XCTAssertEqual(n, 4)
    }

    func attempt(_ card: String, _ ok: Bool, _ ms: Int = 1000, _ kind: Kind = .cardToNumber) -> Attempt {
        Attempt(kind: kind, card: card, module: kind.module, pos: kind == .identify ? nil : stack.position(of: card), given: ok ? "1" : "2", expected: "1", ok: ok, ms: ms)
    }
    func session(_ daysAgo: Int, _ a: [Attempt], _ m: ModuleID = .mnemonica) -> TrainingSession {
        TrainingSession(module: m, mode: "typed", startedAt: Calendar.current.date(byAdding: .day, value: -daysAgo, to: .now)!, attempts: a, speedScore: false)!
    }
    func testStatistics() {
        let mixed = session(0, [attempt("AS", true, 500), attempt("AS", false, 1500, .identify)], .custom)
        XCTAssertEqual(Summary([mixed]).accuracy, 0.5)
        XCTAssertEqual(Summary(Stats.slice([mixed], .butterfly)).exercises, 1)
        XCTAssertNil(Summary([]).accuracy)
        let h = [session(1, [attempt("AS", false), attempt("4C", false)]), session(0, [attempt("AS", true)])]
        XCTAssertEqual(Stats.mistakes(h).map(\.card), ["4C"])
        XCTAssertEqual(Stats.streak(h), 2)
        XCTAssertEqual(Stats.streak([session(1, [attempt("AS", true)])]), 1)
        XCTAssertEqual(Stats.streak([session(2, [attempt("AS", true)])]), 0)
        XCTAssertEqual(Stats.byDay(h).count, 2)
        XCTAssertEqual(Stats.recommend([session(0, [attempt("AS", false), attempt("4C", true), attempt("4C", true)])]).first?.spec.card, "AS")
        let w = Stats.positionWeights([session(0, [attempt("AS", false), attempt("4C", true), attempt("4C", true)])])
        XCTAssertGreaterThan(w(7), w(20))
        XCTAssertGreaterThan(w(20), w(1))
    }
    func testScore() {
        XCTAssertEqual(Scoring.score([attempt("AS", true, 1000)], withSpeed: true), 100)
        XCTAssertEqual(Scoring.score([attempt("AS", false, 1)], withSpeed: true), 0)
        XCTAssertEqual(Scoring.score([attempt("AS", true, 99999), attempt("AS", false)], withSpeed: false), 50)
    }
    func testTransfer() throws {
        let web = #"[{"id":"w","module":"mnemonica","mode":"typed","startedAt":"2026-01-02T03:04:05.123456+00:00","durationMs":5,"total":1,"correct":0,"avgMs":5,"score":0,"attempts":[{"kind":"mn_card2num","card":"AS","module":"mnemonica","pos":7,"given":null,"expected":"7","ok":false,"ms":5}]}]"#
        let s = try Transfer.decoder.decode([TrainingSession].self, from: Data(web.utf8))
        XCTAssertNil(s[0].attempts[0].given)
        XCTAssertEqual(try Transfer.decoder.decode([TrainingSession].self, from: Transfer.encoder.encode(s)), s)
        XCTAssertEqual(Transfer.merge(s, into: s).count, 1)
        XCTAssertTrue(Transfer.csv(s).contains("mn_card2num,AS,,,7,,timeout,7,0,5"))
    }
    func testSettingsKeepDefaultsForNewOptions() {
        let s = Merge.decode(Data(#"{"lang":"es","mnemonica":{"range":"1-5"}}"#.utf8), over: Settings())
        XCTAssertEqual(s?.lang, .es)
        XCTAssertEqual(s?.mnemonica.range, "1-5")
        XCTAssertEqual(s?.mnemonica.count, 20)
    }
    func testSearch() {
        for q in ["10d", "10 of diamonds", "10 de diamantes"] { XCTAssertEqual(Card.standard.filter { Card.matches($0, q) }, ["10D"]) }
        XCTAssertEqual(Card.standard.filter { Card.matches($0, "k") }.count, 4)
    }
}
