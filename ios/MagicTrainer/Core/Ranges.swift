import Foundation

enum Ranges {
    /// "1-10, 14, 27-52" → sorted unique positions. nil when something is not a position.
    static func parse(_ text: String, in limits: ClosedRange<Int> = 1...52) -> [Int]? {
        var out = Set<Int>()
        for part in text.split(whereSeparator: { ",;".contains($0) }) {
            let ends = part.replacingOccurrences(of: "–", with: "-")
                .split(separator: "-", omittingEmptySubsequences: false)
                .map { Int($0.trimmingCharacters(in: .whitespaces)) }
            if ends == [nil], part.allSatisfy(\.isWhitespace) { continue }
            guard ends.count <= 2, let a = ends.first ?? nil, let b = ends.last ?? nil else { return nil }
            guard limits.contains(a), limits.contains(b) else { return nil }
            out.formUnion(min(a, b)...max(a, b))
        }
        return out.sorted()
    }
    static func select(_ include: String, except exclude: String = "") -> [Int]? {
        guard let i = parse(include), let e = parse(exclude) else { return nil }
        return i.filter { !e.contains($0) }
    }
}

enum Order: String, Codable, CaseIterable { case asc, desc, shuffle, random }

enum Draw {
    /// Draws `count` items. asc/desc start over at the end; random may repeat;
    /// shuffle uses the whole pool before repeating and never repeats back to back.
    static func from<T: Equatable, G: RandomNumberGenerator>(
        _ pool: [T], count: Int, order: Order, weight: ((T) -> Double)? = nil, using g: inout G
    ) -> [T] {
        guard !pool.isEmpty, count > 0 else { return [] }
        if order == .random {
            guard let weight else { return (0..<count).map { _ in pool.randomElement(using: &g)! } }
            let w = pool.map { max(weight($0), 0.0001) }, total = w.reduce(0, +)
            return (0..<count).map { _ in
                var r = Double.random(in: 0..<total, using: &g)
                for (i, x) in w.enumerated() { r -= x; if r < 0 { return pool[i] } }
                return pool[pool.count - 1]
            }
        }
        var out: [T] = []
        while out.count < count {
            var pass: [T]
            switch order {
            case .asc: pass = pool
            case .desc: pass = pool.reversed()
            default:
                if let weight {
                    // Weighted order without replacement: heavier items tend to come first.
                    var keyed: [(T, Double)] = []
                    for t in pool { keyed.append((t, pow(Double.random(in: 0.000001..<1, using: &g), 1 / max(weight(t), 0.0001)))) }
                    pass = keyed.sorted { $0.1 > $1.1 }.map(\.0)
                } else { pass = pool.shuffled(using: &g) }
                if pass.count > 1, let last = out.last, pass[0] == last { pass.append(pass.removeFirst()) }
            }
            out += pass
        }
        return Array(out.prefix(count))
    }
}
