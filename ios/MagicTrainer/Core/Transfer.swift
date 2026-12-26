import Foundation

/// Reading and writing history in the same format as the web app.
enum Transfer {
    private static func formatter(_ fraction: Bool) -> ISO8601DateFormatter {
        let f = ISO8601DateFormatter()
        f.formatOptions = fraction ? [.withInternetDateTime, .withFractionalSeconds] : [.withInternetDateTime]
        return f
    }
    static let encoder: JSONEncoder = {
        let e = JSONEncoder()
        e.outputFormatting = [.sortedKeys]
        let f = formatter(true)
        e.dateEncodingStrategy = .custom { d, enc in var c = enc.singleValueContainer(); try c.encode(f.string(from: d)) }
        return e
    }()
    static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        let a = formatter(true), b = formatter(false)
        d.dateDecodingStrategy = .custom { dec in
            let s = try dec.singleValueContainer().decode(String.self)
            // The formatter wants three digits. Postgres sends microseconds, without the zeros at the end.
            var short = s
            if let r = s.range(of: #"\.\d+"#, options: .regularExpression) { short.replaceSubrange(r, with: (s[r] + "00").prefix(4)) }
            guard let x = a.date(from: short) ?? b.date(from: short) else {
                throw DecodingError.dataCorrupted(.init(codingPath: dec.codingPath, debugDescription: "Bad date \(s)"))
            }
            return x
        }
        return d
    }()

    /// Adds imported sessions, skipping ones already present. Oldest first.
    static func merge(_ imported: [TrainingSession], into current: [TrainingSession]) -> [TrainingSession] {
        let known = Set(current.map(\.id))
        return (current + imported.filter { !known.contains($0.id) && !$0.attempts.isEmpty }).sorted { $0.startedAt < $1.startedAt }
    }

    static func csv(_ s: [TrainingSession]) -> String {
        func field(_ v: String) -> String {
            let safe = v.first.map { "=+-@\t".contains($0) } == true ? "'" + v : v
            return safe.contains { ",\"\n\r".contains($0) } ? "\"" + safe.replacingOccurrences(of: "\"", with: "\"\"") + "\"" : safe
        }
        let f = formatter(true)
        var rows = [["session_id", "started_at", "session_module", "mode", "module", "exercise", "card", "second_card", "number", "position", "stage", "answer", "expected", "correct", "response_ms"]]
        for t in s {
            for a in t.attempts {
                rows.append([t.id, f.string(from: t.startedAt), t.module.rawValue, t.mode, a.module.rawValue, a.kind.rawValue, a.card, a.other ?? "",
                             a.num.map(String.init) ?? "", a.pos.map(String.init) ?? "", a.stage.map(String.init) ?? "", a.given ?? "timeout", a.expected, a.ok ? "1" : "0", String(a.ms)])
            }
        }
        return rows.map { $0.map(field).joined(separator: ",") }.joined(separator: "\r\n")
    }
}

enum Format {
    static func time(_ ms: Double?) -> String {
        guard let ms else { return "–" }
        if ms < 10_000 { return String(format: "%.2fs", ms / 1000) }
        if ms < 60_000 { return String(format: "%.1fs", ms / 1000) }
        let s = Int((ms / 1000).rounded())
        return String(format: "%d:%02d", s / 60, s % 60)
    }
    static func duration(_ ms: Int) -> String {
        let m = ms / 60_000
        return m < 1 ? "\(ms / 1000)s" : m < 60 ? "\(m)m" : String(format: "%dh %02dm", m / 60, m % 60)
    }
    static func percent(_ x: Double?) -> String { x.map { "\(Int(($0 * 100).rounded()))%" } ?? "–" }
}
