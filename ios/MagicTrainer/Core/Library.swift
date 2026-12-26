import Foundation

/// The repertoire: books, routines, tricks, moves, authors and notes.
/// Same JSON as the web app (src/modules/library/model.ts).
struct RepertoireItem: Codable, Identifiable, Hashable {
    enum Kind: String, Codable, CaseIterable { case book, routine, trick, move, author, note }
    /// A place in a book. `page` is the number printed on the page; `label` names a chapter instead.
    struct Ref: Codable, Hashable { var book: String; var page: Int?; var to: Int?; var label: String? }
    struct BookNote: Codable, Hashable, Identifiable { var id = UUID().uuidString.lowercased(); var page: Int?; var text: String }
    struct Chapter: Codable, Hashable { var title: String; var sheet: Int }
    /// One trick inside a routine. `link` is what happens or is said on the way to the next one.
    struct Step: Codable, Hashable { var trick: String; var act: String?; var link: String? }

    var id = UUID().uuidString.lowercased()
    var kind: Kind
    var name = ""
    /// ISO time with milliseconds. When two copies meet, the newer one stays.
    var updatedAt = RepertoireItem.stamp()
    /// Long texts by section, see `sections`.
    var text: [String: String]?
    var authors: [String]?
    var tags: [String]?
    var refs: [Ref]?
    var status: String?
    var url: String?
    // Books
    var code: String?
    var year: String?
    var publisher: String?
    /// Sheets in the PDF.
    var pages: Int?
    /// Printed page p is on sheet floor(p / perSheet) + offset. nil = not known yet.
    var offset: Int?
    var perSheet: Int?
    var contents: [Chapter]?
    var marks: [BookNote]?
    /// Small picture of the first page, as a data URL.
    var cover: String?
    // Tricks and routines
    var minutes: Int?
    var level: Int?
    var deck: String?
    var steps: [Step]?
    // Moves: other ways the texts name it, so they can link to it.
    var aliases: [String]?

    /// Now, or just after the copy it replaces when another device's clock runs ahead.
    static func stamp(after old: String?, _ d: Date = .now) -> String {
        let previous = old.flatMap { try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse($0) }
        return stamp(max(d, (previous ?? .distantPast).addingTimeInterval(0.0015)))
    }
    static func stamp(_ d: Date = .now) -> String { d.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true)) }

    /// Sections of each kind, in reading order.
    var sections: [String] {
        switch kind {
        case .book: ["about"]
        case .routine: ["story", "audience", "setup", "open", "ending", "notes"]
        case .trick: ["effect", "setup", "method", "script", "after", "notes"]
        case .move: ["effect", "method", "notes"]
        case .author: ["about", "notes"]
        case .note: ["body"]
        }
    }
    var summary: String {
        let key = switch kind { case .book, .author: "about"; case .routine: "story"; case .trick, .move: "effect"; case .note: "body" }
        return Rich.plain(text?[key] ?? "")
    }
    subscript(section: String) -> String {
        get { text?[section] ?? "" }
        set { var t = text ?? [:]; t[section] = newValue.isEmpty ? nil : newValue; text = t.isEmpty ? nil : t }
    }
    var link: URL? { url.flatMap { $0.lowercased().hasPrefix("http") ? URL(string: $0) : nil } }
}

/// Reading, writing and merging library files.
enum LibraryFile {
    private struct File: Codable { var format: String; var version: Int; var items: [Lossy] }
    /// One damaged entry must not cost the rest.
    private struct Lossy: Codable {
        let item: RepertoireItem?
        init(_ i: RepertoireItem) { item = i }
        init(from d: Decoder) throws {
            let i = try? RepertoireItem(from: d)
            item = i.flatMap { $0.id.isEmpty || $0.name.isEmpty ? nil : $0 }
        }
        func encode(to e: Encoder) throws { try item?.encode(to: e) }
    }
    enum Failure: Error { case notALibrary }
    private static let format = "card-magic-library"

    static func write(_ items: [RepertoireItem]) throws -> Data {
        let e = JSONEncoder(); e.outputFormatting = [.sortedKeys]
        return try e.encode(File(format: format, version: 1, items: items.map(Lossy.init)))
    }
    static func read(_ data: Data) throws -> [RepertoireItem] {
        guard let f = try? JSONDecoder().decode(File.self, from: data), f.format == format else { throw Failure.notALibrary }
        return f.items.compactMap(\.item)
    }
    /// What an import has to write: new items, and newer copies of known ones.
    static func news(_ incoming: [RepertoireItem], in current: [RepertoireItem]) -> [RepertoireItem] {
        let known = Dictionary(current.map { ($0.id, $0.updatedAt) }, uniquingKeysWith: { a, _ in a })
        return incoming.filter { i in known[i.id].map { i.updatedAt > $0 } ?? true }
    }
}
