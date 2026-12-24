import Foundation

/// One recorded answer.
struct Attempt: Codable, Hashable {
    var kind: Kind
    var card: String
    var other: String? = nil
    var num: Int? = nil
    var module: ModuleID
    var pos: Int? = nil
    /// nil = ran out of time.
    var given: String?
    var expected: String
    var ok: Bool
    var ms: Int
    var stage: Int? = nil
    var spec: QuestionSpec { QuestionSpec(kind: kind, card: card, other: other, num: num) }
}

struct TrainingSession: Codable, Identifiable, Hashable {
    var id: String
    var module: ModuleID
    var mode: String
    var startedAt: Date
    var durationMs: Int
    var total: Int
    var correct: Int
    var avgMs: Int
    var score: Int
    var attempts: [Attempt]
    var accuracy: Double { total == 0 ? 0 : Double(correct) / Double(total) }

    init?(module: ModuleID, mode: String, startedAt: Date, attempts a: [Attempt], speedScore: Bool) {
        guard !a.isEmpty else { return nil }
        id = UUID().uuidString.lowercased()
        self.module = module; self.mode = mode; self.startedAt = startedAt; attempts = a
        durationMs = a.reduce(0) { $0 + $1.ms }
        total = a.count
        correct = a.filter(\.ok).count
        avgMs = durationMs / a.count
        score = Scoring.score(a, withSpeed: speedScore)
    }
}

enum Scoring {
    static let parMs = 3000.0
    /// Percentage correct. With speed: 70 points for accuracy and up to 30 for pace, scaled by
    /// accuracy so that fast guessing earns nothing.
    static func score(_ a: [Attempt], withSpeed: Bool) -> Int {
        guard !a.isEmpty else { return 0 }
        let acc = Double(a.filter(\.ok).count) / Double(a.count)
        guard withSpeed else { return Int((acc * 100).rounded()) }
        let mean = Double(a.reduce(0) { $0 + $1.ms }) / Double(a.count)
        return Int((acc * 70 + acc * min(1, parMs / max(mean, 1)) * 30).rounded())
    }
}

/// State of a session. The runner measures time and passes it in.
struct Engine {
    struct Rules: Equatable {
        /// Show the solution after each question rather than after the exercise.
        var immediate = true
        var limit: Double? = nil
        /// Shared by all stages of an exercise.
        var exerciseLimit: Double? = nil
        /// Bring wrong exercises back until they are right, at most three times each.
        var retryWrong = false
    }
    enum Phase: Equatable { case question, feedback, exercise, done }

    let rules: Rules
    private(set) var queue: [[Question]]
    private(set) var e = 0, q = 0
    private(set) var phase: Phase
    private(set) var attempts: [Attempt] = []
    /// Answers of the current exercise.
    private(set) var current: [Attempt] = []
    private var retries: [UUID: Int] = [:]

    init(_ queue: [[Question]], rules: Rules) {
        self.queue = queue.filter { !$0.isEmpty }
        self.rules = rules
        phase = self.queue.isEmpty ? .done : .question
    }
    var question: Question { queue[min(e, queue.count - 1)][q] }
    var exercise: [Question] { queue[min(e, queue.count - 1)] }
    var step: String { "\(e)-\(q)" }
    var progress: Double { queue.isEmpty ? 1 : Double(e) / Double(queue.count) }

    /// Seconds allowed for the current question.
    var limit: Double? {
        let spent = Double(current.reduce(0) { $0 + $1.ms }) / 1000
        return [rules.limit, rules.exerciseLimit.map { max(0, $0 - spent) }].compactMap { $0 }.min()
    }

    private func attempt(_ q: Question, _ given: String?, _ seconds: Double) -> Attempt {
        Attempt(kind: q.spec.kind, card: q.spec.card, other: q.spec.other, num: q.spec.num, module: q.spec.kind.module, pos: q.pos,
                given: given, expected: q.accepted[0], ok: given.map(q.isCorrect) ?? false, ms: Int((seconds * 1000).rounded()), stage: q.spec.kind.stage)
    }

    /// Records an answer that has been normalized, or nil when time ran out.
    mutating func answer(_ given: String?, seconds: Double) {
        guard phase == .question else { return }
        var added = [attempt(question, given, min(seconds, limit ?? seconds))]
        if given == nil, let total = rules.exerciseLimit {
            let spent = Double((current + added).reduce(0) { $0 + $1.ms }) / 1000
            // The shared time is up, so the remaining stages are missed too.
            if spent >= total - 0.001 {
                while q < exercise.count - 1 { q += 1; added.append(attempt(question, nil, 0)) }
            }
        }
        attempts += added
        current += added
        let last = q == exercise.count - 1
        if exercise.count > 1, last, !rules.immediate || added.count > 1 { phase = .exercise }
        else if exercise.count > 1, !rules.immediate { q += 1 }
        else { phase = .feedback }
    }

    mutating func advance() {
        guard phase == .feedback || phase == .exercise else { return }
        if phase == .feedback {
            if q < exercise.count - 1 { q += 1; phase = .question; return }
            if exercise.count > 1 { phase = .exercise; return }
        }
        let id = exercise[0].id
        if rules.retryWrong, current.contains(where: { !$0.ok }), retries[id, default: 0] < 3 {
            queue.append(exercise)
            retries[id, default: 0] += 1
        }
        current = []
        q = 0
        e += 1
        phase = e < queue.count ? .question : .done
    }
}
