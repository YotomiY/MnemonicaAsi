import Observation
import SwiftUI

/// Plays one session: measures time, records answers, applies limits.
@MainActor @Observable
final class Runner {
    let run: Run
    let started = Date.now
    private(set) var engine: Engine
    /// Flashcards: the time at which the answer was revealed.
    private(set) var revealedAt: Double?
    var error: String?

    @ObservationIgnored private let clock = ContinuousClock()
    private var start: ContinuousClock.Instant
    @ObservationIgnored private var hiddenSince: ContinuousClock.Instant?

    init(_ run: Run) {
        self.run = run
        engine = Engine(run.queue, rules: run.request.rules)
        start = clock.now
    }

    var question: Question { engine.question }
    var asking: Bool { engine.phase == .question && revealedAt == nil }
    var resting: Bool { engine.phase == .feedback || engine.phase == .exercise }
    var elapsed: Double {
        let d = clock.now - start
        return Double(d.components.seconds) + Double(d.components.attoseconds) / 1e18
    }
    func restartClock() { start = clock.now; hiddenSince = nil }

    /// Time in the background doesn't count, except under a limit, where it would be a way to cheat.
    func active(_ isActive: Bool) {
        if !isActive { hiddenSince = hiddenSince ?? clock.now }
        else if let h = hiddenSince {
            if engine.phase == .question, engine.limit == nil { start = start.advanced(by: clock.now - h) }
            hiddenSince = nil
        }
    }

    func reveal() { if asking { revealedAt = elapsed } }
    /// Returns false when the answer can't be used. Nothing is recorded then.
    @discardableResult
    func submit(_ raw: String) -> Bool {
        guard engine.phase == .question else { return false }
        let seconds = revealedAt ?? elapsed
        guard let valid = question.normalize(raw) else { return false }
        record(valid, seconds)
        return true
    }
    func timeout(step: String) {
        guard asking, engine.step == step, let limit = engine.limit else { return }
        record(nil, limit)
    }
    private func record(_ given: String?, _ seconds: Double) {
        engine.answer(given, seconds: seconds)
        revealedAt = nil
        error = nil
        if engine.phase == .question { restartClock() }
    }
    func advance() {
        engine.advance()
        if engine.phase == .question { restartClock() }
    }

    /// Automatic progression leaves mistakes on screen for longer.
    var restSeconds: Double {
        let ok = engine.current.allSatisfy(\.ok)
        return engine.phase == .exercise ? (ok ? 2 : 4.5) : ok ? 0.9 : 2.5
    }
    var result: TrainingSession? {
        TrainingSession(module: run.request.module, mode: run.request.mode, startedAt: started, attempts: engine.attempts, speedScore: run.request.speedScore)
    }
}
