import Foundation

struct Summary {
    var exercises = 0, correct = 0, sessions = 0, durationMs = 0
    var avgMs: Double?, fastestMs: Int?, bestAccuracy: Double?, bestAvgMs: Int?
    var accuracy: Double? { exercises == 0 ? nil : Double(correct) / Double(exercises) }
    /// Shorter sessions don't count towards personal bests.
    static let recordMinimum = 10

    init(_ sessions: [TrainingSession]) {
        self.sessions = sessions.count
        for s in sessions {
            exercises += s.total; correct += s.correct; durationMs += s.durationMs
            for a in s.attempts where a.ok && a.given != "known" { fastestMs = min(fastestMs ?? .max, a.ms) }
        }
        let ms = sessions.reduce(0) { $0 + $1.attempts.reduce(0) { $0 + $1.ms } }
        let n = sessions.reduce(0) { $0 + $1.attempts.count }
        avgMs = n == 0 ? nil : Double(ms) / Double(n)
        let long = sessions.filter { $0.total >= Self.recordMinimum }
        bestAccuracy = long.map(\.accuracy).max()
        bestAvgMs = long.filter { $0.accuracy >= 0.8 }.map(\.avgMs).min()
    }
}

struct ItemStat: Identifiable {
    let id: String
    var seen = 0, missed = 0, ms = 0
    var avgMs: Double { Double(ms) / Double(max(seen, 1)) }
    var accuracy: Double { 1 - Double(missed) / Double(max(seen, 1)) }
}
struct DayPoint: Identifiable { let day: Date; let exercises: Int; let accuracy: Double; let avgMs: Double; var id: Date { day } }

enum Stats {
    /// Splits mixed sessions so each module sees only its own answers.
    static func slice(_ all: [TrainingSession], _ m: ModuleID?) -> [TrainingSession] {
        guard let m else { return all }
        return all.compactMap { s in
            if s.module == m { return s }
            let a = s.attempts.filter { $0.module == m }
            guard !a.isEmpty, a.count < s.attempts.count || s.module == .custom else { return nil }
            var t = s
            t.attempts = a
            t.total = a.count
            t.correct = a.filter(\.ok).count
            t.durationMs = a.reduce(0) { $0 + $1.ms }
            t.avgMs = t.durationMs / a.count
            return t
        }
    }
    static func items(_ attempts: [Attempt], by key: (Attempt) -> String?) -> [ItemStat] {
        var m: [String: ItemStat] = [:]
        for a in attempts {
            guard let k = key(a) else { continue }
            var i = m[k] ?? ItemStat(id: k)
            i.seen += 1; i.ms += a.ms; i.missed += a.ok ? 0 : 1
            m[k] = i
        }
        return Array(m.values)
    }
    static func mostMissed(_ i: [ItemStat], _ n: Int = 6) -> [ItemStat] {
        Array(i.filter { $0.missed > 0 }.sorted { ($0.missed, $1.accuracy, $1.id) > ($1.missed, $0.accuracy, $0.id) }.prefix(n))
    }
    static func slowest(_ i: [ItemStat], _ n: Int = 6) -> [ItemStat] { Array(i.sorted { ($0.avgMs, $1.id) > ($1.avgMs, $0.id) }.prefix(n)) }

    static func byDay(_ s: [TrainingSession], calendar: Calendar = .current) -> [DayPoint] {
        Dictionary(grouping: s) { calendar.startOfDay(for: $0.startedAt) }.map { day, list in
            let n = max(list.reduce(0) { $0 + $1.total }, 1)
            return DayPoint(day: day, exercises: n, accuracy: Double(list.reduce(0) { $0 + $1.correct }) / Double(n),
                            avgMs: Double(list.reduce(0) { $0 + $1.avgMs * $1.total }) / Double(n))
        }.sorted { $0.day < $1.day }
    }
    /// Days in a row, ending today or, if today is still open, yesterday.
    static func streak(_ s: [TrainingSession], now: Date = .now, calendar: Calendar = .current) -> Int {
        let days = Set(s.map { calendar.startOfDay(for: $0.startedAt) })
        var d = calendar.startOfDay(for: now), n = 0
        func back() { d = calendar.startOfDay(for: calendar.date(byAdding: .day, value: -1, to: d)!) }
        if !days.contains(d) { back() }
        while days.contains(d) { n += 1; back() }
        return n
    }
    static func today(_ s: [TrainingSession], calendar: Calendar = .current) -> Int {
        s.filter { calendar.isDateInToday($0.startedAt) }.reduce(0) { $0 + $1.total }
    }
    /// Questions whose latest answer was wrong, newest first. A later correct answer clears one.
    static func mistakes(_ s: [TrainingSession], _ m: ModuleID? = nil) -> [QuestionSpec] {
        var latest: [QuestionSpec: (ok: Bool, order: Int)] = [:], order = 0
        for t in s.sorted(by: { $0.startedAt < $1.startedAt }) {
            for a in t.attempts where m == nil || a.module == m { latest[a.spec] = (a.ok, order); order += 1 }
        }
        return latest.filter { !$0.value.ok }.sorted { $0.value.order > $1.value.order }.map(\.key)
    }
    /// Smoothed error rate plus a slowness term. Higher = practise sooner.
    private static func need(_ i: ItemStat, _ typical: Double) -> Double {
        (Double(i.missed) + 0.5) / (Double(i.seen) + 2) + 0.25 * min(2, max(0, i.avgMs / max(typical, 1) - 1))
    }
    private static func mean(_ a: [Attempt]) -> Double { a.isEmpty ? 0 : Double(a.reduce(0) { $0 + $1.ms }) / Double(a.count) }

    struct Recommendation: Identifiable { let spec: QuestionSpec; let stat: ItemStat; var id: String { stat.id } }
    static func recommend(_ s: [TrainingSession], _ n: Int = 6) -> [Recommendation] {
        let all = s.flatMap(\.attempts)
        let typical = Dictionary(grouping: all, by: \.kind).mapValues(mean)
        let groups = Dictionary(grouping: all) { "\($0.kind.rawValue)|\($0.card)" }
        return items(all) { "\($0.kind.rawValue)|\($0.card)" }.compactMap { i -> (Recommendation, Double)? in
            let a = groups[i.id]!, pick = a.last { !$0.ok } ?? a.last!
            let score = need(i, typical[pick.kind]!)
            return i.missed > 0 || score > 0.35 ? (Recommendation(spec: pick.spec, stat: i), score) : nil
        }.sorted { ($0.1, $1.0.id) > ($1.1, $0.0.id) }.prefix(n).map(\.0)
    }
    /// How likely each position should be drawn when weak spots are prioritised.
    static func positionWeights(_ s: [TrainingSession]) -> (Int) -> Double {
        let a = s.flatMap(\.attempts).filter { $0.module == .mnemonica }
        let typical = mean(a)
        let w = Dictionary(uniqueKeysWithValues: items(a) { $0.pos.map(String.init) }.map { ($0.id, need($0, typical)) })
        return { w[String($0)] ?? 0.4 }
    }
}
