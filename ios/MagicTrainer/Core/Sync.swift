import Foundation

/// What to do so that this iPhone and the account end up the same.
struct SyncPlan: Equatable {
    var push: [String] = [], pull: [String] = [], dropHere: [String] = [], dropThere: [String] = []

    /// Each argument maps an entry to the time of its last change. `base` is what both sides had after
    /// the last sync: an entry that is in it and missing on one side was deleted there.
    /// An entry changed after the other side deleted it is kept.
    init(here: [String: String], there: [String: String], base: [String: String]) {
        for id in Set(here.keys).union(there.keys).sorted() {
            switch (here[id], there[id], base[id]) {
            case let (h?, t?, _): if h > t { push.append(id) } else if h < t { pull.append(id) }
            case let (h?, nil, b): if let b, h <= b { dropHere.append(id) } else { push.append(id) }
            case let (nil, t?, b): if let b, t <= b { dropThere.append(id) } else { pull.append(id) }
            default: break
            }
        }
    }
}

/// What the phone remembers between syncs, for one account.
struct SyncMemory: Codable, Equatable {
    var owner = ""
    var items: [String: String] = [:]
    var sessions: Set<String> = []
    /// The version of each PDF on this phone. Missing = never uploaded, or replaced here since.
    var files: [String: String] = [:]
    /// PDFs chosen here since the last sync: these go over the one in the account.
    var replaced: Set<String> = []
    /// The PDFs in the account when last seen.
    var online: [String: Cloud.RemoteFile] = [:]
    var last: Date?
    /// A PDF was chosen here.
    mutating func fileChosen(_ id: String) { files[id] = nil; replaced.insert(id) }
    /// A PDF was removed from this phone.
    mutating func fileDropped(_ id: String) { files[id] = nil; replaced.remove(id) }
}

@MainActor protocol SyncLocal: AnyObject {
    var syncItems: [RepertoireItem] { get }
    func syncItems(put: [RepertoireItem], drop: Set<String>) throws
    var syncSessions: [TrainingSession] { get }
    func syncSessions(add: [TrainingSession], drop: Set<String>)
    /// The PDF of a book, if it is on this phone.
    func syncFile(_ id: String) -> URL?
    /// Moves a downloaded PDF to its place.
    func syncKeep(_ id: String, _ file: URL) throws
}

/// One account and one phone. No interface, so it can be tested against a real server.
@MainActor final class SyncEngine {
    let cloud: Cloud
    private(set) var memory: SyncMemory { didSet { if memory != oldValue { remember(memory) } } }
    private let remember: (SyncMemory) -> Void
    private unowned let local: SyncLocal
    /// Grows when a PDF is replaced here, so an upload that was under way isn't taken for the new file.
    private var edits: [String: Int] = [:]

    init(cloud: Cloud, owner: String, memory: SyncMemory, local: SyncLocal, remember: @escaping (SyncMemory) -> Void) {
        self.cloud = cloud; self.local = local; self.remember = remember
        self.memory = memory.owner == owner ? memory : SyncMemory(owner: owner)
    }

    /// Entries, training history, and the list of PDFs. The PDFs themselves follow with `upload`.
    func run() async throws {
        try await cloud.check()
        memory.online = try await cloud.files()
        try await syncLibrary()
        try await syncHistory()
        for i in local.syncItems where i.kind == .book && memory.files[i.id] == nil && !memory.replaced.contains(i.id) {
            // Added on both before they were connected: each side keeps its file, and neither is overwritten.
            if let r = memory.online[i.id], local.syncFile(i.id) != nil { memory.files[i.id] = r.version }
        }
        memory.last = Date()
    }

    private func syncLibrary() async throws {
        let there = try await cloud.itemStamps()
        func stamps() -> [String: String] { Dictionary(local.syncItems.map { ($0.id, $0.updatedAt) }, uniquingKeysWith: { _, b in b }) }
        let here = stamps()
        // Nobody deletes a whole library entry by entry between two syncs. An emptied database gets it back.
        if there.isEmpty && memory.items.count > 2 { memory.items = [:]; memory.files = [:] }
        let plan = SyncPlan(here: here, there: there, base: memory.items)
        let pushing = Set(plan.push), pushed = local.syncItems.filter { pushing.contains($0.id) }
        try await cloud.save(pushed)
        for i in pushed { memory.items[i.id] = i.updatedAt }
        let pulled = try await cloud.items(plan.pull)
        // Anything changed here while waiting is left for the next sync.
        let now = stamps()
        let put = pulled.filter { now[$0.id] == here[$0.id] }, drop = plan.dropHere.filter { now[$0] == here[$0] }
        if !put.isEmpty || !drop.isEmpty { try local.syncItems(put: put, drop: Set(drop)) }
        for i in put { memory.items[i.id] = i.updatedAt }
        for id in drop { memory.items[id] = nil; memory.files[id] = nil }
        if !plan.dropThere.isEmpty {
            try await cloud.removeFiles(plan.dropThere.filter { memory.online[$0] != nil })
            try await cloud.removeItems(plan.dropThere)
            for id in plan.dropThere { memory.items[id] = nil; memory.files[id] = nil; memory.online[id] = nil }
        }
        for id in memory.items.keys where here[id] == nil && there[id] == nil && now[id] == nil && !put.contains(where: { $0.id == id }) { memory.items[id] = nil }
        for (id, t) in there where now[id] == t { memory.items[id] = t }
    }

    private func syncHistory() async throws {
        let there = try await cloud.sessionIds(), all = local.syncSessions.filter { UUID(uuidString: $0.id)?.uuidString.lowercased() == $0.id }, here = Set(all.map(\.id))
        func same(_ s: Set<String>) -> [String: String] { Dictionary(uniqueKeysWithValues: s.map { ($0, "") }) }
        let plan = SyncPlan(here: same(here), there: same(there), base: same(memory.sessions))
        let push = Set(plan.push), added = try await cloud.save(all.filter { push.contains($0.id) })
        let pulled = try await cloud.sessions(plan.pull)
        if !pulled.isEmpty || !plan.dropHere.isEmpty { local.syncSessions(add: pulled, drop: Set(plan.dropHere)) }
        try await cloud.removeSessions(plan.dropThere)
        memory.sessions = there.subtracting(plan.dropThere).subtracting(plan.pull).union(added).union(pulled.map(\.id))
    }

    // MARK: PDFs

    private static func size(_ u: URL?) -> Int? { u.flatMap { try? FileManager.default.attributesOfItem(atPath: $0.path)[.size] as? Int } }
    /// Books whose PDF has to go to the account, and those that are too large for it.
    func waiting() -> (ready: [String], tooLarge: [String]) {
        let books = local.syncItems.filter { $0.kind == .book && memory.files[$0.id] == nil }.compactMap { b in Self.size(local.syncFile(b.id)).map { (b.id, $0) } }
        return (books.filter { $0.1 <= Cloud.maxFile }.map(\.0), books.filter { $0.1 > Cloud.maxFile }.map(\.0))
    }
    func upload(_ id: String, cellular: Bool) async throws {
        guard let file = local.syncFile(id) else { return }
        let edit = edits[id]
        try await cloud.upload(id, file, cellular: cellular)
        memory.online = try await cloud.files()
        if edits[id] == edit { memory.files[id] = memory.online[id]?.version; memory.replaced.remove(id) }
    }
    /// True when the PDF is only in the account, or was replaced there.
    func needsDownload(_ id: String) -> Bool {
        guard let r = memory.online[id] else { return false }
        if memory.replaced.contains(id) { return false }
        return local.syncFile(id) == nil || (memory.files[id].map { $0 != r.version } ?? false)
    }
    func download(_ id: String, cellular: Bool) async throws {
        let edit = edits[id], version = memory.online[id]?.version
        let file = try await cloud.download(id, cellular: cellular)
        guard edits[id] == edit else { try? FileManager.default.removeItem(at: file); return }
        try local.syncKeep(id, file)
        memory.files[id] = version
    }
    func fileChosen(_ id: String) { edits[id, default: 0] += 1; memory.fileChosen(id) }
    func fileDropped(_ id: String) { edits[id, default: 0] += 1; memory.fileDropped(id) }
    func removeOnline(_ id: String) async throws { try await cloud.removeFiles([id]); memory.online[id] = nil; memory.files[id] = nil }
}
