import XCTest
@testable import TrainerCore

/// Two phones and one account, against a real server. Runs only when these are set:
/// CARDMAGIC_SITE (a test copy of the website), CARDMAGIC_EMAIL and CARDMAGIC_PASSWORD (an empty, active account).
@MainActor final class CloudTests: XCTestCase {
    final class Phone: SyncLocal {
        var syncItems: [RepertoireItem] = [], syncSessions: [TrainingSession] = []
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        var memory = SyncMemory(), engine: SyncEngine!
        /// Runs once in the middle of a sync, as a person who keeps using the app.
        var meanwhile: (() -> Void)?
        init(_ a: CloudAccount) {
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            connect(a)
        }
        /// As when the app is opened again.
        func connect(_ a: CloudAccount) {
            let kept = try! JSONDecoder().decode(SyncMemory.self, from: JSONEncoder().encode(memory))
            engine = SyncEngine(cloud: Cloud(a) { _ in }, owner: a.owner, memory: kept, local: self) { [weak self] in self?.memory = $0 }
        }
        func syncItems(put: [RepertoireItem], drop: Set<String>) {
            let ids = drop.union(put.map(\.id))
            syncItems = syncItems.filter { !ids.contains($0.id) } + put
            for id in drop { try? FileManager.default.removeItem(at: url(id)) }
        }
        func syncSessions(add: [TrainingSession], drop: Set<String>) { syncSessions = syncSessions.filter { !drop.contains($0.id) } + add }
        func url(_ id: String) -> URL { folder.appendingPathComponent(id + ".pdf") }
        func syncFile(_ id: String) -> URL? { FileManager.default.fileExists(atPath: url(id).path) ? url(id) : nil }
        func syncKeep(_ id: String, _ file: URL) throws { try? FileManager.default.removeItem(at: url(id)); try FileManager.default.moveItem(at: file, to: url(id)) }
        func choose(_ id: String, _ text: String) { try! Data(text.utf8).write(to: url(id)); engine.fileChosen(id) }
        func text(_ id: String) -> String? { syncFile(id).flatMap { try? String(contentsOf: $0, encoding: .utf8) } }
        func edit(_ id: String, _ name: String) { let n = syncItems.firstIndex { $0.id == id }!; syncItems[n].name = name; syncItems[n].updatedAt = RepertoireItem.stamp(after: syncItems[n].updatedAt) }
        func sync() async throws {
            try await engine.run()
            for id in engine.waiting().ready { try await engine.upload(id, cellular: true) }
            for i in syncItems where engine.needsDownload(i.id) { try await engine.download(i.id, cellular: true) }
        }
        var names: [String] { syncItems.map(\.name).sorted() }
    }

    func testTwoPhones() async throws {
        let env = ProcessInfo.processInfo.environment
        guard let site = env["CARDMAGIC_SITE"], let email = env["CARDMAGIC_EMAIL"], let password = env["CARDMAGIC_PASSWORD"] else { throw XCTSkip("No test server") }
        do { _ = try await Cloud.signIn(site: site, email: email, password: "wrong-password"); XCTFail("signed in") } catch { XCTAssertEqual(error as? CloudError, .wrongPassword) }
        var expired = try await Cloud.signIn(site: site, email: email, password: password)
        expired.expires = .distantPast
        let a = Phone(expired), b = Phone(try await Cloud.signIn(site: site, email: " " + email + " ", password: password))

        // Different content on both, and the same entry in two versions.
        var shared = RepertoireItem(id: "weird id, (1) \"é\"", kind: .trick, name: "Old"); shared["method"] = "Líne “one”\n2 \\ two"
        a.syncItems = [RepertoireItem(id: "book", kind: .book, name: "Book"), RepertoireItem(kind: .note, name: "From A"), shared]
        shared.updatedAt = RepertoireItem.stamp(after: shared.updatedAt); shared.name = "New"
        b.syncItems = [shared, RepertoireItem(kind: .author, name: "From B")]
        a.choose("book", "%PDF-1 first")
        let attempt = Attempt(kind: .numberToCard, card: "AS", module: .mnemonica, pos: 7, given: "AS", expected: "AS", ok: true, ms: 1200)
        a.syncSessions = [TrainingSession(module: .mnemonica, mode: "typed", startedAt: Date(timeIntervalSince1970: 1_700_000_000.12), attempts: [attempt], speedScore: false)!]
        try await a.sync(); try await b.sync(); try await a.sync()
        XCTAssertEqual(a.names, ["Book", "From A", "From B", "New"]); XCTAssertEqual(b.names, a.names)
        XCTAssertEqual(b.syncItems.first { $0.id == shared.id }, shared, "nothing is lost on the way")
        XCTAssertEqual(b.text("book"), "%PDF-1 first")
        XCTAssertEqual(b.syncSessions.map(\.attempts), a.syncSessions.map(\.attempts))
        XCTAssertEqual(b.syncSessions[0].startedAt.timeIntervalSince1970, 1_700_000_000.12, accuracy: 0.002)

        // Nothing changed: the next sync writes nothing, also after opening the app again.
        let before = a.memory; a.connect(await a.engine.cloud.account); try await a.sync()
        XCTAssertEqual(before.items, a.memory.items); XCTAssertEqual(before.files, a.memory.files)

        // A replaced PDF reaches the other phone, and does not come back.
        b.choose("book", "%PDF-1 second, longer"); try await b.sync(); try await a.sync(); try await b.sync()
        XCTAssertEqual([a.text("book"), b.text("book")], ["%PDF-1 second, longer", "%PDF-1 second, longer"])

        // Deleted on one and changed on the other: the change wins. Deleted only: gone on both, with its PDF.
        let fromA = a.syncItems.first { $0.name == "From A" }!.id
        a.syncItems.removeAll { $0.id == fromA || $0.id == "book" }; b.edit(fromA, "Kept")
        try? FileManager.default.removeItem(at: a.url("book")); a.engine.fileDropped("book")
        a.syncSessions = []
        try await b.sync(); try await a.sync(); try await b.sync()
        XCTAssertEqual(a.names, ["From B", "Kept", "New"]); XCTAssertEqual(b.names, a.names)
        XCTAssertNil(b.text("book")); XCTAssertTrue(b.syncSessions.isEmpty)
        let left = try await a.engine.cloud.files(); XCTAssertTrue(left.isEmpty)

        // An older copy never replaces a newer one, even when written directly.
        var old = b.syncItems.first { $0.id == fromA }!; old.name = "Stale"; old.updatedAt = "2020-01-01T00:00:00.000Z"
        try await a.engine.cloud.save([old])
        let now = try await a.engine.cloud.items([fromA]); XCTAssertEqual(now.first?.name, "Kept")

        // More entries than one page holds.
        b.syncItems += (0..<1100).map { RepertoireItem(kind: .note, name: "Many \($0)") }
        try await b.sync(); try await a.sync()
        XCTAssertEqual(a.syncItems.count, 1103)
        let many = Set(b.syncItems.filter { $0.name.hasPrefix("Many") }.map(\.id)); b.syncItems.removeAll { many.contains($0.id) }
        try await b.sync(); try await a.sync()
        XCTAssertEqual(a.names, ["From B", "Kept", "New"])

        // Two PDFs for one book, added before the phones knew each other: neither is overwritten.
        let c = Phone(try await Cloud.signIn(site: site, email: email, password: password))
        let book = RepertoireItem(id: "book2", kind: .book, name: "Both")
        a.syncItems.append(book); a.choose("book2", "%PDF A"); try await a.sync()
        c.syncItems = [book]; try Data("%PDF C, other".utf8).write(to: c.url("book2")); try await c.sync(); try await a.sync()
        XCTAssertEqual([a.text("book2"), c.text("book2")], ["%PDF A", "%PDF C, other"])

        await c.engine.cloud.signOut()
        // The server keeps a token for up to an hour, but doesn't renew it any more.
        var gone = await c.engine.cloud.account; gone.expires = .distantPast; c.connect(gone)
        do { try await c.engine.run(); XCTFail("still signed in") } catch { XCTAssertEqual(error as? CloudError, .signedOut) }
        try await a.sync()
    }
}
