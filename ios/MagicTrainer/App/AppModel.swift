import Observation
import SwiftUI

/// Everything the app remembers. Kept on the device as three JSON files.
@MainActor @Observable
final class AppModel {
    enum TabID: Hashable { case train, library, stack, stats, settings }

    var settings: Settings { didSet { if settings != oldValue { save(settings, "settings") } } }
    var config: Config {
        didSet {
            guard config != oldValue else { return }
            engine = AcaanEngine(config.acaan)
            save(config, "config")
        }
    }
    /// Unpublished ACAAN rules, so an unfinished edit isn't lost.
    var acaanDraft: AcaanConfig { didSet { if acaanDraft != oldValue { save(acaanDraft, "acaan-draft") } } }
    private(set) var sessions: [TrainingSession]
    private(set) var engine: AcaanEngine

    let library: LibraryModel
    let sync: SyncModel

    var tab = TabID.train
    var flow: SessionFlow?
    var alert: String?

    @ObservationIgnored private let folder: URL

    init() {
        let args = ProcessInfo.processInfo.arguments
        let testing = args.contains("-uitest")
        let folder = testing ? FileManager.default.temporaryDirectory.appending(path: "uitest")
            : URL.applicationSupportDirectory.appending(path: "Trainer")
        if testing { try? FileManager.default.removeItem(at: folder) }
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        self.folder = folder
        func read(_ name: String) -> Data? { try? Data(contentsOf: folder.appending(path: name + ".json")) }

        var s = Settings()
        if !testing, Locale.preferredLanguages.first?.hasPrefix("es") == true { s.lang = .es }
        let settings = read("settings").flatMap { Merge.decode($0, over: s) } ?? s
        var config = read("config").flatMap { Merge.decode($0, over: Config()) } ?? Config()
        if !Stack(cards: config.stack).isValid { config.stack = Stack.mnemonica.cards }
        self.settings = settings
        self.config = config
        engine = AcaanEngine(config.acaan)
        acaanDraft = read("acaan-draft").flatMap { Merge.decode($0, over: AcaanConfig()) } ?? config.acaan

        var sessions: [TrainingSession] = []
        if let data = read("sessions") {
            if let saved = try? Transfer.decoder.decode([TrainingSession].self, from: data) { sessions = saved }
            else {
                // Unreadable history is set aside, never overwritten.
                try? FileManager.default.moveItem(at: folder.appending(path: "sessions.json"),
                                                  to: folder.appending(path: "sessions-unreadable-\(Int(Date.now.timeIntervalSince1970)).json"))
            }
        }
        library = LibraryModel(folder: folder, testing: testing)
        sync = SyncModel(folder: folder, testing: testing)
        #if DEBUG
        if args.contains("-sample") {
            sessions = Sample.history(Stack(cards: config.stack))
            try? library.put(Sample.library)
        }
        if args.contains("-import") {
            library.incoming = .init(urls: [Sample.pdf("Sample Book of Cards", author: "Alex Sample"), Sample.pdf("Another Book", author: "Sam Example")])
        }
        #endif
        self.sessions = sessions
        library.onChange = { [weak self] in self?.sync.soon() }
        library.onFile = { [weak self] in self?.sync.file($0, chosen: $1) }
        sync.start(self)
    }

    private func save(_ value: some Encodable, _ name: String) {
        do { try Transfer.encoder.encode(value).write(to: folder.appending(path: name + ".json"), options: .atomic) }
        catch { alert = t("Could not save: ", "No se pudo guardar: ") + error.localizedDescription }
    }

    // MARK: Text

    var lang: Lang { settings.lang }
    func t(_ en: String, _ es: String) -> String { settings.lang == .es ? es : en }
    func t(_ p: Phrase) -> String { p(settings.lang) }

    // MARK: History

    var stack: Stack { Stack(cards: config.stack) }
    var disabled: Set<String> { Set(config.disabledCards) }

    func add(_ s: TrainingSession) { sessions.append(s); save(sessions, "sessions"); sync.soon() }
    func delete(_ ids: Set<String>) { sessions.removeAll { ids.contains($0.id) }; save(sessions, "sessions"); sync.soon() }
    func importHistory(_ data: Data) throws -> Int {
        let new = try Transfer.decoder.decode([TrainingSession].self, from: data)
        let merged = Transfer.merge(new, into: sessions), added = merged.count - sessions.count
        sessions = merged
        save(sessions, "sessions")
        sync.soon()
        return added
    }

    // MARK: Starting sessions

    /// Starts a session, or says why there is nothing to train.
    func start(_ make: @escaping @MainActor () -> RunRequest) {
        guard let run = build(make()) else {
            alert = t("There is nothing to train with these options. Check the chosen cards, positions or stages.",
                      "No hay nada que entrenar con estas opciones. Revisa las cartas, posiciones o fases elegidas.")
            return
        }
        flow = SessionFlow(run: run, make: make)
    }

    func build(_ r: RunRequest) -> Run? {
        let queue = r.specs.map { group in
            group.compactMap { spec in
                QuestionBuilder(stack: stack, acaanConfig: config.acaan.localized(lang), engine: engine, difficulty: r.difficulty ?? difficulty(spec.kind.module),
                                style: r.style, diffMode: settings.mnemonica.diffMode, disabled: disabled).build(spec)
            }
        }.filter { !$0.isEmpty }
        return queue.isEmpty ? nil : Run(request: r, queue: queue)
    }
    private func difficulty(_ m: ModuleID) -> Difficulty {
        switch m { case .butterfly: settings.butterfly.difficulty; case .acaan: settings.acaan.difficulty; default: settings.mnemonica.difficulty }
    }

    func butterflyRequest() -> RunRequest {
        let o = settings.butterfly
        return RunRequest(module: .butterfly, mode: "identify", specs: Plans.butterfly(o, disabled: disabled).map { [$0] },
                          difficulty: o.difficulty, showTimer: settings.timer, autoAdvance: settings.autoAdvance)
    }

    static let timeFactor: [Difficulty: Double] = [.easy: 1.5, .normal: 1, .hard: 0.6]
    func mnemonicaRequest() -> RunRequest {
        let o = settings.mnemonica, timed = o.mode == .timed
        return RunRequest(module: .mnemonica, mode: o.mode.rawValue,
                          specs: Plans.mnemonica(o, stack, weight: o.prioritize ? Stats.positionWeights(sessions) : nil).map { [$0] },
                          difficulty: o.difficulty, style: o.mode == .flashcard ? .flash : o.mode == .choice ? .choice : .typed,
                          rules: .init(limit: timed ? Double(o.limitSeconds) * Self.timeFactor[o.difficulty]! : nil),
                          showTimer: timed || settings.timer, autoAdvance: settings.autoAdvance, speedScore: timed)
    }

    var openStages: [Int] { [1] + (engine.breakReady ? [2] : []) + (engine.handlingReady ? [3] : []) }
    func acaanRequest() -> RunRequest {
        let o = settings.acaan, clocked = o.mode == .speed || o.mode == .challenge
        let limit = o.maxSeconds > 0 ? o.maxSeconds : o.mode == .challenge ? config.acaan.challengeSeconds[o.difficulty] : 0
        let stages = openStages.filter(o.stages.contains)
        return RunRequest(module: .acaan, mode: o.mode.rawValue,
                          specs: o.mode == .review ? Array(Plans.group(Stats.mistakes(sessions, .acaan)).prefix(o.count)) : Plans.acaan(o, stack, stages: stages),
                          difficulty: o.difficulty,
                          rules: .init(immediate: !o.answersAtEnd, exerciseLimit: clocked && limit > 0 ? Double(limit) : nil, retryWrong: o.mode == .accuracy),
                          // Practice hides the clock; speed and challenge always run on it.
                          showTimer: clocked || (o.mode != .practice && settings.timer),
                          autoAdvance: o.mode == .speed || settings.autoAdvance, speedScore: clocked)
    }

    func customRequest() -> RunRequest {
        func n(_ k: String) -> Int { settings.custom[k] ?? 0 }
        var b = settings.butterfly, specs: [[QuestionSpec]] = []
        b.count = n(Kind.identify.rawValue); b.sequential = false
        specs += Plans.butterfly(b, disabled: disabled).map { [$0] }
        for kind in [Kind.numberToCard, .cardToNumber, .difference] {
            var m = settings.mnemonica
            m.count = n(kind.rawValue); m.order = .shuffle; m.mode = .challenge; m.challenges = [kind]
            specs += Plans.mnemonica(m, stack, weight: nil).map { [$0] }
        }
        var a = settings.acaan
        a.count = n("acaan"); a.sequential = false
        specs += Plans.acaan(a, stack, stages: openStages.filter(a.stages.contains))
        return RunRequest(module: .custom, mode: "custom", specs: specs.shuffled(), showTimer: settings.timer, autoAdvance: settings.autoAdvance)
    }

    /// Asks chosen questions again: mistakes, or what the statistics recommend.
    func reviewRequest(_ specs: [QuestionSpec], module: ModuleID, mode: String = "review") -> RunRequest {
        RunRequest(module: module, mode: mode, specs: Plans.group(specs), showTimer: settings.timer, autoAdvance: settings.autoAdvance)
    }
}

/// What a sync reads and changes on this phone.
extension AppModel: SyncLocal {
    var syncItems: [RepertoireItem] { library.lib.items }
    func syncItems(put: [RepertoireItem], drop: Set<String>) throws { try library.apply(put: put, drop: drop) }
    var syncSessions: [TrainingSession] { sessions }
    func syncSessions(add: [TrainingSession], drop: Set<String>) {
        sessions = Transfer.merge(add, into: sessions.filter { !drop.contains($0.id) })
        save(sessions, "sessions")
    }
    func syncFile(_ id: String) -> URL? { library.files.contains(id) ? library.pdf(id) : nil }
    func syncKeep(_ id: String, _ file: URL) throws { try library.keep(id, file) }
}

struct RunRequest {
    var module: ModuleID
    var mode: String
    var specs: [[QuestionSpec]]
    /// nil = each question uses the difficulty of its own module.
    var difficulty: Difficulty?
    var style: QuestionBuilder.Style = .typed
    var rules = Engine.Rules()
    var showTimer = true
    var autoAdvance = false
    var speedScore = false
}

struct Run: Identifiable {
    let id = UUID()
    let request: RunRequest
    let queue: [[Question]]
}

/// A presented session. `make` draws new questions for "Train again".
struct SessionFlow: Identifiable {
    let id = UUID()
    let run: Run
    let make: @MainActor () -> RunRequest
}

#if DEBUG
/// Invented history for the screenshots taken by the UI tests.
enum Sample {
    static func history(_ stack: Stack) -> [TrainingSession] {
        var g = Seeded(state: 7)
        return (0..<12).reversed().compactMap { day in
            let kinds: [Kind] = day % 3 == 0 ? [.identify] : day % 3 == 1 ? [.numberToCard, .cardToNumber] : [.position]
            let attempts = (0..<20).map { _ -> Attempt in
                let k = kinds.randomElement(using: &g)!, pos = Int.random(in: 1...52, using: &g)
                let ok = Double.random(in: 0...1, using: &g) < 0.95 - Double(day) * 0.03
                let card = stack.card(at: pos)
                return Attempt(kind: k, card: card, num: k == .position ? 20 : nil, module: k.module, pos: k == .identify ? nil : pos,
                               given: ok ? card : "2S", expected: card, ok: ok, ms: Int.random(in: 1200...2600, using: &g) + day * 180, stage: k.stage)
            }
            return TrainingSession(module: kinds[0].module, mode: "typed", startedAt: Calendar.current.date(byAdding: .day, value: -day, to: .now)!,
                                   attempts: attempts, speedScore: false)
        }
    }
    struct Seeded: RandomNumberGenerator {
        var state: UInt64
        mutating func next() -> UInt64 {
            state &+= 0x9E3779B97F4A7C15
            var z = state
            z = (z ^ (z >> 30)) &* 0xBF58476D1CE4E5B9
            z = (z ^ (z >> 27)) &* 0x94D049BB133111EB
            return z ^ (z >> 31)
        }
    }
}
#endif
