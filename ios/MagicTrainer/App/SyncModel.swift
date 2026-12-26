import Observation
import Security
import SwiftUI

/// The connection with the website's account: when to sync, and what to show about it.
@MainActor @Observable
final class SyncModel {
    /// Stored next to the library. The account itself is in the Keychain.
    private struct Saved: Codable {
        var signedIn = false
        var memory = SyncMemory()
        /// Keep every PDF on this iPhone, or download each one when it is opened.
        var keepAll = true
        var cellular = false
        /// PDFs the person removed from this iPhone only.
        var skipped: Set<String> = []
    }
    struct Who: Equatable { var site: String; var email: String }

    private(set) var who: Who?
    private(set) var busy = false
    private(set) var problem: Phrase?
    /// True when nothing works until the person does something.
    private(set) var stuck = false
    private(set) var needsPassword = false
    /// PDFs on their way. True = to the account.
    private(set) var moving: [String: Bool] = [:]
    /// PDFs in the account.
    private(set) var online: Set<String> = []
    private(set) var tooLarge: [String] = []
    private(set) var waitsForWifi = false
    var last: Date? { saved.memory.last }
    var keepAll: Bool { get { saved.keepAll } set { saved.keepAll = newValue; if newValue { saved.skipped = [] }; soon() } }
    var cellular: Bool { get { saved.cellular } set { saved.cellular = newValue; soon() } }
    /// The address a link from the website filled in.
    var suggested: String?
    var opened = false

    private var saved: Saved { didSet { store() } }
    @ObservationIgnored private let file: URL
    @ObservationIgnored private let testing: Bool
    @ObservationIgnored private weak var local: SyncLocal?
    @ObservationIgnored private var engine: SyncEngine?
    @ObservationIgnored private var delay: Task<Void, Never>?
    @ObservationIgnored private var again = false
    @ObservationIgnored private var transferring = false
    @ObservationIgnored private var downloads: [String: Task<Void, Error>] = [:]

    init(folder: URL, testing: Bool) {
        file = folder.appending(path: "sync.json")
        self.testing = testing
        saved = (try? Data(contentsOf: file)).flatMap { Merge.decode($0, over: Saved()) } ?? Saved()
    }
    private func store() { try? JSONEncoder().encode(saved).write(to: file, options: .atomic) }

    func start(_ local: SyncLocal) {
        self.local = local
        guard !testing else { return }
        // The Keychain outlives the app: after deleting and installing again, the person signs in anew.
        if saved.signedIn, let a = Keychain.read() { connect(a) } else { Keychain.delete() }
    }
    private func connect(_ a: CloudAccount) {
        guard let local else { return }
        who = Who(site: a.site, email: a.email)
        let owner = a.owner
        if saved.memory.owner != owner { saved.memory = SyncMemory(owner: owner); saved.skipped = [] }
        engine = SyncEngine(cloud: Cloud(a) { Keychain.save($0) }, owner: owner, memory: saved.memory, local: local) { [weak self] m in
            guard let self, self.engine != nil, self.saved.memory.owner == owner else { return }
            self.saved.memory = m
            if self.online != Set(m.online.keys) { self.online = Set(m.online.keys) }
        }
        online = Set(saved.memory.online.keys)
    }

    // MARK: Account

    func signIn(site: String, email: String, password: String) async throws {
        let a = try await Cloud.signIn(site: site, email: email, password: password)
        guard Keychain.save(a) || testing else { throw CloudError.server("Keychain") }
        engine = nil
        saved.signedIn = true
        needsPassword = false; problem = nil; stuck = false
        connect(a)
        await now()
    }
    /// What is on this iPhone stays.
    func signOut() async {
        let old = engine
        delay?.cancel()
        engine = nil; who = nil; problem = nil; stuck = false; needsPassword = false; online = []; tooLarge = []; waitsForWifi = false
        saved.signedIn = false
        await old?.cloud.signOut()
        // Unless they signed in again meanwhile.
        if engine == nil { Keychain.delete() }
    }

    // MARK: When

    /// After a change: waits for a pause, so typing and importing send one request.
    func soon() {
        guard engine != nil else { return }
        delay?.cancel()
        delay = Task {
            try? await Task.sleep(for: .seconds(2))
            // A task of its own, so the next change doesn't cancel a sync under way.
            if !Task.isCancelled { Task { await self.now() } }
        }
    }
    func now() async {
        guard engine != nil else { return }
        if busy { again = true; return }
        busy = true
        repeat {
            again = false
            guard let engine else { break }
            do {
                try await engine.run()
                if self.engine === engine { problem = nil; stuck = false; needsPassword = false }
            } catch {
                if self.engine === engine { show(error) }
                break
            }
        } while again
        busy = false
        if problem == nil { Task { await transfer() } }
    }
    private func show(_ error: Error) {
        if error is CancellationError { return }
        let e = error as? CloudError
        problem = e?.message ?? Phrase("Sync stopped: \(error.localizedDescription)", "La sincronización se detuvo: \(error.localizedDescription)")
        needsPassword = e == .signedOut
        stuck = e != nil && e != .offline
    }

    // MARK: PDFs

    func file(_ id: String, chosen: Bool) {
        // Also while signed out, for the next time.
        if let engine { if chosen { engine.fileChosen(id) } else { engine.fileDropped(id) } }
        else { if chosen { saved.memory.fileChosen(id) } else { saved.memory.fileDropped(id) } }
        if chosen { saved.skipped.remove(id) }
        soon()
    }
    /// Uploads what is new here, and downloads what is new in the account.
    private func transfer() async {
        guard !transferring, let engine, let local else { return }
        transferring = true
        defer { transferring = false }
        let w = engine.waiting()
        tooLarge = w.tooLarge
        waitsForWifi = false
        do {
            for id in w.ready where self.engine === engine {
                moving[id] = true
                defer { moving[id] = nil }
                do { try await engine.upload(id, cellular: cellular) }
                catch CloudError.tooLarge { tooLarge.append(id) }
            }
            guard keepAll else { return }
            for i in local.syncItems where i.kind == .book && !saved.skipped.contains(i.id) && self.engine === engine && engine.needsDownload(i.id) {
                try await download(i.id, cellular: cellular)
            }
        } catch CloudError.offline where !cellular { waitsForWifi = true }
        catch { if self.engine === engine { show(error) } }
    }
    private func download(_ id: String, cellular: Bool) async throws {
        if let t = downloads[id] { return try await t.value }
        guard let engine else { return }
        let t = Task { try await engine.download(id, cellular: cellular) }
        downloads[id] = t; moving[id] = false
        defer { downloads[id] = nil; moving[id] = nil }
        try await t.value
    }
    /// The person wants to read it now, on any connection.
    func fetch(_ id: String) async throws {
        saved.skipped.remove(id)
        try await download(id, cellular: true)
    }
    /// Frees space here. The PDF stays in the account.
    func skip(_ id: String) { saved.skipped.insert(id) }
    func removeOnline(_ id: String) async throws { try await engine?.removeOnline(id) }
}

/// One entry: the account, readable only on this iPhone and after its first unlock.
enum Keychain {
    private static let entry: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "card-magic-account", kSecAttrAccount as String: "account"]
    @discardableResult static func save(_ a: CloudAccount) -> Bool {
        guard let data = try? JSONEncoder().encode(a) else { return false }
        let status = SecItemUpdate(entry as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status != errSecItemNotFound { return status == errSecSuccess }
        let new = entry.merging([kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { a, _ in a }
        return SecItemAdd(new as CFDictionary, nil) == errSecSuccess
    }
    static func read() -> CloudAccount? {
        var out: CFTypeRef?
        let q = entry.merging([kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]) { a, _ in a }
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return try? JSONDecoder().decode(CloudAccount.self, from: d)
    }
    static func delete() { SecItemDelete(entry as CFDictionary) }
}
