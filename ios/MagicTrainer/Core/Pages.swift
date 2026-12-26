import Foundation

/// Printed page numbers, PDF sheets, and which book a file is. Same rules as src/modules/library/pages.ts.
enum Pages {
    /// The sheet that shows a reference. nil when the book's page numbers aren't set yet.
    static func sheet(_ book: RepertoireItem, page: Int?, label: String? = nil) -> Int? {
        if let page {
            guard let offset = book.offset else { return nil }
            return min(book.pages ?? .max, max(1, page / (book.perSheet ?? 1) + offset))
        }
        if let label {
            let want = chapter(label)
            return book.contents?.first { (chapter($0.title) + " ").hasPrefix(want + " ") }?.sheet
        }
        return 1
    }
    private static func chapter(_ s: String) -> String {
        Rich.fold(s).replacingOccurrences(of: #"chapter|capitulo|ch\.|cap\."#, with: " ch ", options: .regularExpression)
            .replacingOccurrences(of: "[^a-z0-9]+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
    }
    /// Printed numbers on a sheet; empty before page 1 or when unknown.
    static func printed(_ book: RepertoireItem, sheet: Int) -> [Int] {
        guard let offset = book.offset else { return [] }
        let per = book.perSheet ?? 1, first = (sheet - offset) * per
        return (per == 2 ? [first, first + 1] : [first]).filter { $0 >= 1 }
    }
    static func offset(sheet: Int, printed: Int, perSheet: Int) -> Int { sheet - printed / perSheet }

    /// The first and last lines of a sheet, and its label when the PDF has one.
    struct Sample { var sheet: Int; var lines: [String] = []; var label: String? }
    /// Works out how far printed page numbers are from sheet numbers. Each sheet votes with the numbers
    /// at the edges of its outer lines, so years and card values lose. nil unless it is clear.
    static func guess(_ samples: [Sample], perSheet: Int) -> Int? {
        func count(_ votes: [Set<Int>]) -> Int? {
            var n: [Int: Int] = [:]
            for v in votes { for o in v { n[o, default: 0] += 1 } }
            let top = n.sorted { $0.value > $1.value }
            guard let a = top.first, a.value >= 3, Double(a.value) >= Double(votes.count) * 0.4, a.value >= 2 * (top.dropFirst().first?.value ?? 0) else { return nil }
            return a.key
        }
        let votes = samples.map { s in
            Set(s.lines.flatMap { l in [l.firstMatch(of: #/^\W*(\d{1,4})(?!\S)/#).map { $0.1 }, edgeNumber(l)].compactMap { $0.flatMap { Int($0) } } }
                .filter { $0 > 0 && $0 < 2000 }.map { offset(sheet: s.sheet, printed: $0, perSheet: perSheet) })
        }.filter { !$0.isEmpty }
        if let found = count(votes) { return found }
        if perSheet == 2 { return nil }
        // Labels that only repeat the sheet number say nothing about the book.
        return count(samples.compactMap { s in s.label.flatMap { Int($0) }.flatMap { $0 == s.sheet ? nil : [s.sheet - $0] } })
    }
    private static func edgeNumber(_ l: String) -> Substring? {
        // A number that stands alone at the end, ignoring dashes and dots after it.
        let t = l[...].trimmingSuffix { !$0.isLetter && !$0.isNumber }
        let digits = t.reversed().prefix { $0.isASCII && $0.isNumber }.count
        guard (1...4).contains(digits) else { return nil }
        let before = t.dropLast(digits).last
        return before == nil || before!.isWhitespace ? t.suffix(digits) : nil
    }
    /// Sheets worth reading for a guess: spread out, away from the covers.
    static func sampleSheets(_ count: Int, most: Int = 24) -> [Int] {
        let from = min(count, Int((Double(count) * 0.08).rounded(.up)) + 1), to = max(from, Int(Double(count) * 0.92)), n = min(most, to - from + 1)
        return Set((0..<n).map { Int((Double(from) + Double((to - from) * $0) / Double(max(1, n - 1))).rounded()) }).sorted()
    }

    /// What a PDF says about itself.
    struct FileInfo { var title = ""; var author: String?; var pages: Int; var perSheet = 1; var offset: Int?; var contents: [RepertoireItem.Chapter] = []; var cover: String? }
    /// A book after its PDF is chosen. Page numbers found in the file win; known ones stay
    /// when the file has the expected length, and are forgotten when it is another edition.
    static func apply(_ info: FileInfo, to book: RepertoireItem) -> RepertoireItem {
        var b = book
        let same = book.pages == nil || book.pages == info.pages
        if info.offset != nil || !same || book.offset == nil { b.offset = info.offset; b.perSheet = info.perSheet == 2 ? 2 : nil }
        b.pages = info.pages
        if !info.contents.isEmpty { b.contents = info.contents }
        b.cover = info.cover ?? book.cover
        return b
    }

    static func title(file: String) -> String {
        file.replacingOccurrences(of: #"(?i)\.pdf$"#, with: "", options: .regularExpression).replacingOccurrences(of: #"[_+\s]+"#, with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
    }
    /// PDF programs often leave the name of the source file as the title.
    static func usefulTitle(_ t: String?) -> String? {
        let s = (t ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let bad = #"(?i)^(untitled|microsoft|document|scan|sin t[ií]tulo)|\.(docx?|indd|pdf|qxd|tiff?|jpe?g)$"#
        return s.count > 2 && s.range(of: bad, options: .regularExpression) == nil ? s : nil
    }
    static func names(_ s: String) -> [String] {
        s.replacingOccurrences(of: #"\s*(;|&|\sand\s|\sy\s)\s*"#, with: "\u{1}", options: .regularExpression).components(separatedBy: "\u{1}")
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty && $0.range(of: #"(?i)^(anonymous|unknown|an[oó]nimo|desconocido|user|admin\w*)$"#, options: .regularExpression) == nil }
    }
    private static func words(_ s: String) -> [String] {
        Rich.fold(s).split { !($0.isASCII && ($0.isLetter || $0.isNumber)) }.map(String.init)
            .filter { !["the", "vol", "volume", "volumen", "de", "el", "la"].contains($0) }.map { $0.replacingOccurrences(of: #"^0+(?=\d)"#, with: "", options: .regularExpression) }
    }
    /// The book a PDF belongs to: every word of its title is in the file name or the PDF's own title.
    /// Otherwise the only book without a file that has exactly as many sheets.
    static func match(file: String, title: String?, pages: Int, _ books: [RepertoireItem], taken: (String) -> Bool) -> RepertoireItem? {
        let sources = [Set(words(Self.title(file: file))), Set(words(title ?? ""))]
        let hits = books.filter { b in let w = words(b.name); return !w.isEmpty && sources.contains { $0.isSuperset(of: w) } }.sorted { words($0.name).count > words($1.name).count }
        if let a = hits.first, words(a.name).count > (hits.dropFirst().first.map { words($0.name).count } ?? 0) { return a }
        let same = books.filter { $0.pages == pages && !taken($0.id) }
        return same.count == 1 ? same[0] : nil
    }
    static func validCode(_ c: String) -> Bool { c.wholeMatch(of: #/[A-Z][A-Z0-9]{1,5}/#) != nil }
    /// "Card College 2" → CC2, "Sonata" → SO. Never one that is in use.
    static func suggestCode(_ title: String, used: Set<String>) -> String {
        let w = words(String(title.split { $0 == ":" || $0 == "(" }.first ?? "")), letters = w.filter { !$0.first!.isNumber }
        let number = w.first { $0.count < 3 && Int($0) != nil } ?? ""
        let base = ((letters.count > 1 ? String(letters.compactMap(\.first).prefix(4)) : String((letters.first ?? "BK").prefix(2))) + number).uppercased()
        let root = validCode(base) ? base : "BK"
        if !used.contains(root) { return root }
        return (2...).lazy.map { "\(root.prefix(4))\($0)" }.first { !used.contains($0) }!
    }
}
private extension Substring {
    func trimmingSuffix(_ f: (Character) -> Bool) -> Substring { var s = self; while let c = s.last, f(c) { s.removeLast() }; return s }
}
