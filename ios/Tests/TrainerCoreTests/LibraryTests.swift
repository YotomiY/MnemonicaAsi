import XCTest
@testable import TrainerCore

/// The same cases as tests/library.test.ts, so both apps read a library the same way.
final class LibraryTests: XCTestCase {
    private func item(_ id: String, _ kind: RepertoireItem.Kind, _ name: String, _ set: (inout RepertoireItem) -> Void = { _ in }) -> RepertoireItem {
        var i = RepertoireItem(id: id, kind: kind, name: name); set(&i); return i
    }
    private lazy var items = [
        item("b1", .book, "Card Lessons 1") { $0.code = "CL1"; $0.offset = 15; $0.pages = 267; $0.authors = ["a1"] },
        item("b2", .book, "Old Tricks") { $0.code = "OT"; $0.contents = [.init(title: "Chapter III. Locations", sheet: 6), .init(title: "Chapter I", sheet: 2)] },
        item("a1", .author, "Ana Pérez"),
        item("m1", .move, "Break") { $0.refs = [.init(book: "b1", page: 28)] },
        item("m2", .move, "Faro shuffle") { $0.aliases = ["faro", "faro shuffles"] },
        item("t1", .trick, "First") { $0.refs = [.init(book: "b1", page: 51)]; $0["method"] = "1. Hold a break. Keep the break.\n2. Do two faro shuffles (**CL1 40 to 42**).\n3. See OT ch. III and [[second]]." },
        item("t2", .trick, "Second") { $0["notes"] = "CL1 224 and 217, not CL10 or XCL1. https://example.com/a. _CL1_ and snake_case_name" },
        item("r1", .routine, "Evening") { $0.steps = [.init(trick: "t1", link: "Then CL1 60."), .init(trick: "t2")] },
    ]
    private lazy var lib = Library(items)

    func testBlocks() {
        XCTAssertEqual(Rich.blocks("Intro\nline two\n\n1. One\n   - inside\n2. Two\n\n1. New list\n\n## Part\n| a | b |\n| --- | --- |\n| 1 | 2 |\n- x"), [
            .paragraph("Intro\nline two"), .numbered([.init(text: "One", sub: ["inside"]), .init(text: "Two")]), .numbered([.init(text: "New list")]),
            .heading("Part"), .table([["a", "b"], ["1", "2"]]), .bullets([.init(text: "x")])])
        XCTAssertEqual(Rich.slides("Before.\n\n## Part A\n1. x\n2. y").map(\.step), [nil, 1, 2])
        XCTAssertEqual(Rich.plain("## A\n1. **b** [[c]]"), "A b c")
    }
    func testLinks() {
        func t(_ s: String, _ own: String) -> [Rich.Token] { lib.tokens(s, own: own).filter { $0.target != .none } }
        XCTAssertEqual(t(items[5]["method"], "t1"), [
            .init(text: "break", target: .item("m1")), .init(text: "faro shuffles", target: .item("m2")),
            .init(text: "", target: .ref(.init(book: "b1", page: 40, to: 42), short: false), bold: true),
            .init(text: "", target: .ref(.init(book: "b2", label: "ch. III"), short: false)), .init(text: "second", target: .item("t2"))])
        XCTAssertEqual(t(items[6]["notes"], "t2"), [
            .init(text: "", target: .ref(.init(book: "b1", page: 224), short: false)), .init(text: "", target: .ref(.init(book: "b1", page: 217), short: true)),
            .init(text: "https://example.com/a", target: .url(URL(string: "https://example.com/a")!)), .init(text: "", target: .ref(.init(book: "b1"), short: false), italic: true)])
        XCTAssertEqual(lib.tokens("a [[nobody]] **b").map(\.text).joined(), "a [[nobody]] **b")
    }
    func testBacklinks() {
        XCTAssertEqual(lib.mentions["b1"]!.map { "\($0.item.id) \($0.ref.page ?? 0)" }, ["t2 0", "m1 28", "t1 40", "t1 51", "r1 60", "t2 217", "t2 224"])
        XCTAssertEqual(["t1", "t2", "m2", "a1"].map { lib.uses[$0]!.map(\.id) }, [["r1"], ["t1", "r1"], ["t1"], ["b1"]])
        XCTAssertEqual(lib.search("perez").map(\.id), ["a1", "b1"])
        XCTAssertEqual(lib.search("second", .trick).map(\.id), ["t2", "t1"])
        XCTAssertEqual(lib.search("", .book).count, 2)
    }
    func testSheets() {
        let b = items[0], o = items[1]
        XCTAssertEqual([Pages.sheet(b, page: 51), Pages.sheet(b, page: 999), Pages.sheet(b, page: nil)], [66, 267, 1])
        XCTAssertEqual([Pages.sheet(o, page: 5), Pages.sheet(o, page: nil, label: "ch. III"), Pages.sheet(o, page: nil, label: "ch. I"), Pages.sheet(o, page: nil, label: "ch. IX")], [nil, 6, 2, nil])
        var s = b; s.perSheet = 2; s.offset = 1
        XCTAssertEqual([Pages.sheet(s, page: 88), Pages.sheet(s, page: 89)], [45, 45])
        XCTAssertEqual([Pages.printed(s, sheet: 45), Pages.printed(s, sheet: 1), Pages.printed(b, sheet: 15)], [[88, 89], [1], []])
    }
    func testGuess() {
        let many = Pages.sampleSheets(200)
        func at(_ sheets: [Int], _ per: Int = 1, _ f: (Int) -> [String]) -> Int? { Pages.guess(sheets.map { .init(sheet: $0, lines: f($0)) }, perSheet: per) }
        XCTAssertEqual(at(many) { $0 % 2 == 1 ? ["\($0 - 13) CARD LESSONS", "In 1998 we cut 26 cards"] : ["The Break", "\($0 - 13)"] }, 13)
        XCTAssertEqual(at(many) { ["– \($0 + 239) –"] }, -239)
        XCTAssertEqual(at(many, 2) { ["\(2 * ($0 - 3))   \(2 * ($0 - 3) + 1)"] }, 3)
        XCTAssertNil(at(many) { _ in ["Take the 7 of Hearts", "1. Cut the deck"] })
        XCTAssertNil(at([5, 6]) { [String($0 - 2)] })
        XCTAssertEqual(Pages.guess(many.map { .init(sheet: $0, label: String($0 - 8)) }, perSheet: 1), 8)
        XCTAssertNil(Pages.guess(many.map { .init(sheet: $0, label: String($0)) }, perSheet: 1))
    }
    func testMatchingFiles() {
        let books = [item("1", .book, "Card Lessons 1") { $0.pages = 267 }, item("2", .book, "Card Lessons 2") { $0.pages = 257 }, item("3", .book, "Lessons") { $0.pages = 90 }]
        func find(_ n: String, _ p: Int = 1, _ taken: [String] = []) -> String? { Pages.match(file: n, title: nil, pages: p, books, taken: taken.contains)?.id }
        XCTAssertEqual([find("card-lessons_Vol.02.pdf"), find("Card Lessons Volume 1 (2nd).pdf"), find("Lessons.pdf"), find("scan003.pdf", 257), find("scan003.pdf", 257, ["2"]), find("Other.pdf")], ["2", "1", "3", "2", nil, nil])
        XCTAssertEqual([Pages.suggestCode("Card Lessons: Volume 2", used: []), Pages.suggestCode("Card Lessons 2", used: []), Pages.suggestCode("Sonata", used: []), Pages.suggestCode("Sonata", used: ["SO"]), Pages.suggestCode("魔術", used: [])], ["CL", "CL2", "SO", "SO2", "BK"])
        XCTAssertEqual(["Microsoft Word - x", "book.indd", " ", " The Vernon Touch "].map(Pages.usefulTitle), [nil, nil, nil, "The Vernon Touch"])
        XCTAssertEqual([Pages.names("Ana Pérez and Ben Ruiz"), Pages.names("A; B & C"), Pages.names("anonymous")], [["Ana Pérez", "Ben Ruiz"], ["A", "B", "C"], []])
        let b = items[0]
        XCTAssertEqual([Pages.apply(.init(pages: 267), to: b).offset, Pages.apply(.init(pages: 300), to: b).offset, Pages.apply(.init(pages: 300, offset: 9), to: b).offset], [15, nil, 9])
    }
    func testFiles() throws {
        XCTAssertEqual(try LibraryFile.read(LibraryFile.write(items)), items)
        XCTAssertThrowsError(try LibraryFile.read(Data("[]".utf8)))
        let mixed = #"{"format":"card-magic-library","version":1,"items":[{"id":"x","kind":"spell","name":"X"},{"id":"y","kind":"note","name":"Y","updatedAt":"2026-01-01T00:00:00.000Z","online":true}]}"#
        XCTAssertEqual(try LibraryFile.read(Data(mixed.utf8)).map(\.id), ["y"])
        var a = item("x", .trick, "Old"), b = a
        a.updatedAt = "2026-01-01T00:00:00.000Z"; b.updatedAt = "2026-02-01T00:00:00.000Z"
        XCTAssertEqual([LibraryFile.news([b], in: [a]), LibraryFile.news([a], in: [b]), LibraryFile.news([a], in: [a]), LibraryFile.news([a], in: [])], [[b], [], [], [a]])
        XCTAssertNotNil(RepertoireItem.stamp().wholeMatch(of: #/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/#))
    }
    func testSyncPlan() {
        func plan(_ h: [String: String], _ t: [String: String], _ b: [String: String]) -> String {
            let p = SyncPlan(here: h, there: t, base: b)
            return [p.push, p.pull, p.dropHere, p.dropThere].map { $0.joined() }.joined(separator: "|")
        }
        XCTAssertEqual(plan(["a": "2", "b": "1", "c": "1"], ["a": "1", "b": "2", "c": "1"], [:]), "a|b||", "the newer copy wins")
        XCTAssertEqual(plan(["a": "1"], ["b": "1"], [:]), "a|b||", "the first sync joins both")
        XCTAssertEqual(plan(["a": "1"], ["b": "1"], ["a": "1", "b": "1"]), "||a|b", "deletions travel")
        XCTAssertEqual(plan(["a": "2"], ["b": "2"], ["a": "1", "b": "1"]), "a|b||", "a later change survives a deletion")
        XCTAssertEqual(plan([:], [:], ["a": "1"]), "|||")
        XCTAssertGreaterThan(RepertoireItem.stamp(after: "2099-01-01T00:00:00.000Z"), "2099-01-01T00:00:00.000Z")
        XCTAssertEqual(["my-site.vercel.app", "https://a.b/library?x=1", "http://a.b", "http://localhost:3000", ""].map { Cloud.site($0)?.absoluteString },
                       ["https://my-site.vercel.app", "https://a.b", nil, "http://localhost:3000", nil])
    }
}
