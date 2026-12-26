import Observation
import PDFKit
import SwiftUI

enum Place: Hashable {
    case item(String)
    case read(String, page: Int? = nil, label: String? = nil, sheet: Int? = nil)
    var id: String { switch self { case .item(let i), .read(let i, _, _, _): i } }
}

/// The repertoire on this iPhone: one JSON file, and a folder with the PDFs.
@MainActor @Observable
final class LibraryModel {
    struct Incoming: Identifiable { let id = UUID(); let urls: [URL]; var into: String? }

    private(set) var lib: Library
    /// Books whose PDF is here.
    private(set) var files: Set<String> = []
    var path: [Place] = []
    var kind = RepertoireItem.Kind.book
    /// PDFs waiting to be reviewed.
    var incoming: Incoming?
    var picking = false
    /// The book the chosen PDF belongs to, when known beforehand.
    @ObservationIgnored var pickFor: String?

    /// Told about changes made on this phone, not about those that arrive with a sync.
    @ObservationIgnored var onChange: () -> Void = {}
    /// A PDF was chosen (true) or removed (false) here.
    @ObservationIgnored var onFile: (String, Bool) -> Void = { _, _ in }

    @ObservationIgnored private let file: URL
    @ObservationIgnored private let books: URL

    init(folder: URL, testing: Bool) {
        file = folder.appending(path: "library.json")
        books = folder.appending(path: "Books")
        try? FileManager.default.createDirectory(at: books, withIntermediateDirectories: true)
        var items: [RepertoireItem] = []
        if let data = try? Data(contentsOf: file) {
            if let saved = try? LibraryFile.read(data) { items = saved }
            else { try? FileManager.default.moveItem(at: file, to: folder.appending(path: "library-unreadable-\(Int(Date.now.timeIntervalSince1970)).json")) }
        } else if !testing, let url = Bundle.main.url(forResource: "Library", withExtension: "json"), let data = try? Data(contentsOf: url) {
            // A private build can carry its owner's library. The public one has none.
            items = (try? LibraryFile.read(data)) ?? []
            try? data.write(to: file, options: .atomic)
        }
        lib = Library(items)
        let stored = Set(((try? FileManager.default.contentsOfDirectory(atPath: books.path)) ?? []))
        files = Set(items.map(\.id).filter { stored.contains(Self.name($0)) })
    }

    // MARK: Changes. Each one throws when it could not be stored, and then nothing changes.

    /// Stamps and stores.
    func save(_ items: RepertoireItem...) throws {
        let now = Date.now
        try put(items.map { var i = $0; i.updatedAt = RepertoireItem.stamp(after: lib.byId[i.id]?.updatedAt, now); return i })
    }
    /// Stores items as they are, for imports.
    func put(_ items: [RepertoireItem]) throws {
        guard !items.isEmpty else { return }
        try apply(put: items, drop: [])
        onChange()
    }
    /// The change itself, for `put` and for what a sync brings.
    func apply(put items: [RepertoireItem], drop: Set<String>) throws {
        var all = lib.items.filter { !drop.contains($0.id) }
        var at = Dictionary(all.enumerated().map { ($1.id, $0) }, uniquingKeysWith: { a, _ in a })
        for i in items { if let n = at[i.id] { all[n] = i } else { at[i.id] = all.count; all.append(i) } }
        try write(all)
        for id in drop { forget(id) }
    }
    func remove(_ item: RepertoireItem) throws {
        try write(lib.items.filter { $0.id != item.id })
        let had = files.contains(item.id)
        forget(item.id)
        if had { onFile(item.id, false) }
        onChange()
    }
    private func forget(_ id: String) {
        if files.contains(id) { try? FileManager.default.removeItem(at: pdf(id)); files.remove(id) }
        path.removeAll { $0.id == id }
    }
    private func write(_ all: [RepertoireItem]) throws {
        try LibraryFile.write(all).write(to: file, options: .atomic)
        lib = Library(all)
    }
    /// Returns how many entries were new or newer, and how many were in the file.
    func merge(_ data: Data) throws -> (Int, Int) {
        let incoming = try LibraryFile.read(data), news = LibraryFile.news(incoming, in: lib.items)
        try put(news)
        return (news.count, incoming.count)
    }

    // MARK: PDFs

    private static func name(_ id: String) -> String { (id.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(.init(charactersIn: "-_"))) ?? id) + ".pdf" }
    func pdf(_ id: String) -> URL { books.appending(path: Self.name(id)) }
    func attach(_ id: String, _ staged: URL) throws {
        try keep(id, staged)
        onFile(id, true)
    }
    /// Stores a PDF that came from the account.
    func keep(_ id: String, _ staged: URL) throws {
        let to = pdf(id)
        if FileManager.default.fileExists(atPath: to.path) { _ = try FileManager.default.replaceItemAt(to, withItemAt: staged) }
        else { try FileManager.default.moveItem(at: staged, to: to) }
        files.insert(id)
    }
    func detach(_ id: String) throws { try FileManager.default.removeItem(at: pdf(id)); files.remove(id); onFile(id, false) }

    func pick(for book: String? = nil) { pickFor = book; picking = true }

    // MARK: Links

    static func url(_ r: Place) -> URL {
        var c = URLComponents()
        c.scheme = "cardmagic"
        switch r {
        case .item(let id): c.host = "item"; c.queryItems = [URLQueryItem(name: "id", value: id)]
        case .read(let id, let page, let label, _):
            c.host = "read"
            var q = [URLQueryItem(name: "id", value: id)]
            if let page { q.append(URLQueryItem(name: "page", value: String(page))) }
            if let label { q.append(URLQueryItem(name: "label", value: label)) }
            c.queryItems = q
        }
        return c.url!
    }
    /// False for addresses that aren't ours.
    func open(_ url: URL) -> Bool {
        guard url.scheme == "cardmagic", let c = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return false }
        func q(_ n: String) -> String? { c.queryItems?.first { $0.name == n }?.value }
        guard let id = q("id") else { return false }
        path.append(c.host == "read" ? .read(id, page: q("page").flatMap { Int($0) }, label: q("label")) : .item(id))
        return true
    }
}

/// Reading a PDF that is being imported. Runs away from the main thread.
enum PDFFile {
    enum Failure: Error { case unreadable }
    static var staging: URL { FileManager.default.temporaryDirectory.appending(path: "import") }

    /// Copies the chosen file, because access to it ends with the import.
    static func stage(_ source: URL) throws -> URL {
        let open = source.startAccessingSecurityScopedResource()
        defer { if open { source.stopAccessingSecurityScopedResource() } }
        let folder = staging.appending(path: UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let to = folder.appending(path: "book.pdf")
        var problem: NSError?, copy: Error?
        NSFileCoordinator().coordinate(readingItemAt: source, error: &problem) { url in
            do { try FileManager.default.copyItem(at: url, to: to) } catch { copy = error }
        }
        if let e = problem ?? copy { throw e }
        // "Open in" leaves its own copy behind.
        if source.path.contains("/Documents/Inbox/") { try? FileManager.default.removeItem(at: source) }
        return to
    }

    static func inspect(_ url: URL, name: String) throws -> Pages.FileInfo {
        guard let pdf = PDFDocument(url: url), !pdf.isLocked, pdf.pageCount > 0 else { throw Failure.unreadable }
        var samples: [Pages.Sample] = [], wide = 0
        for sheet in Pages.sampleSheets(pdf.pageCount) {
            autoreleasepool {
                guard let page = pdf.page(at: sheet - 1) else { return }
                let b = page.bounds(for: .cropBox), turned = page.rotation % 180 != 0
                if (turned ? b.height : b.width) > (turned ? b.width : b.height) * 1.15 { wide += 1 }
                samples.append(.init(sheet: sheet, lines: edges(page), label: page.label))
            }
        }
        let per = wide > samples.count / 2 ? 2 : 1
        var contents: [RepertoireItem.Chapter] = []
        if let root = pdf.outlineRoot {
            for i in 0..<min(root.numberOfChildren, 200) {
                guard let o = root.child(at: i), let title = o.label?.trimmingCharacters(in: .whitespacesAndNewlines), !title.isEmpty,
                      let page = o.destination?.page ?? (o.action as? PDFActionGoTo)?.destination.page else { continue }
                let n = pdf.index(for: page)
                if n != NSNotFound { contents.append(.init(title: title, sheet: n + 1)) }
            }
        }
        let about = pdf.documentAttributes ?? [:]
        let author = (about[PDFDocumentAttribute.authorAttribute] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        return .init(title: Pages.usefulTitle(about[PDFDocumentAttribute.titleAttribute] as? String) ?? Pages.title(file: name),
                     author: author?.isEmpty == false ? author : nil, pages: pdf.pageCount, perSheet: per,
                     offset: Pages.guess(samples, perSheet: per), contents: contents, cover: pdf.page(at: 0).flatMap(cover))
    }
    /// The outer lines of a sheet, where page numbers are printed.
    private static func edges(_ page: PDFPage) -> [String] {
        let parts = page.selection(for: page.bounds(for: .mediaBox))?.selectionsByLine() ?? []
        var rows: [Int: [(x: CGFloat, s: String)]] = [:]
        for p in parts {
            guard let s = p.string?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { continue }
            let b = p.bounds(for: page), y = Int((b.minY / 4).rounded())
            rows[[y, y - 1, y + 1].first { rows[$0] != nil } ?? y, default: []].append((b.minX, s))
        }
        let lines = rows.sorted { $0.key > $1.key }.map { $0.value.sorted { $0.x < $1.x }.map(\.s).joined(separator: " ").split(whereSeparator: \.isWhitespace).joined(separator: " ") }
        return lines.count > 4 ? Array(lines.prefix(2) + lines.suffix(2)) : lines
    }
    private static func cover(_ page: PDFPage) -> String? {
        let b = page.bounds(for: .cropBox)
        guard b.width > 0 else { return nil }
        let turned = page.rotation % 180 != 0, ratio = turned ? b.width / b.height : b.height / b.width
        let small = page.thumbnail(of: CGSize(width: 220, height: 220 * ratio), for: .cropBox)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1; format.opaque = true
        let size = CGSize(width: 220, height: (220 * ratio).rounded())
        let data = UIGraphicsImageRenderer(size: size, format: format).jpegData(withCompressionQuality: 0.72) { c in
            UIColor.white.setFill(); c.fill(CGRect(origin: .zero, size: size))
            small.draw(in: CGRect(origin: .zero, size: size))
        }
        return data.count > 150_000 ? nil : "data:image/jpeg;base64," + data.base64EncodedString()
    }
}

/// The words for each kind and field, as on the website.
enum LibraryText {
    typealias Kind = RepertoireItem.Kind
    static func one(_ k: Kind) -> Phrase {
        switch k {
        case .book: Phrase("Book", "Libro"); case .routine: Phrase("Routine", "Rutina"); case .trick: Phrase("Trick", "Juego")
        case .move: Phrase("Move", "Técnica"); case .author: Phrase("Author", "Autor"); case .note: Phrase("Note", "Nota")
        }
    }
    static func many(_ k: Kind) -> Phrase {
        switch k {
        case .book: Phrase("Books", "Libros"); case .routine: Phrase("Routines", "Rutinas"); case .trick: Phrase("Tricks", "Juegos")
        case .move: Phrase("Moves", "Técnicas"); case .author: Phrase("Authors", "Autores"); case .note: Phrase("Notes", "Notas")
        }
    }
    static func add(_ k: Kind) -> Phrase {
        switch k {
        case .book: Phrase("New book", "Nuevo libro"); case .routine: Phrase("New routine", "Nueva rutina"); case .trick: Phrase("New trick", "Nuevo juego")
        case .move: Phrase("New move", "Nueva técnica"); case .author: Phrase("New author", "Nuevo autor"); case .note: Phrase("New note", "Nueva nota")
        }
    }
    static func icon(_ k: Kind) -> String {
        switch k { case .book: "book.closed"; case .routine: "list.number"; case .trick: "wand.and.stars"; case .move: "hand.raised"; case .author: "person"; case .note: "note.text" }
    }
    static func section(_ s: String) -> Phrase {
        [
            "about": Phrase("About", "Información"), "notes": Phrase("Notes", "Notas"), "effect": Phrase("What they see", "Qué ve el público"),
            "setup": Phrase("Before you start", "Preparación"), "method": Phrase("Method", "Método"), "script": Phrase("What you say", "Lo que dices"),
            "after": Phrase("Deck afterwards", "Cómo queda la baraja"), "story": Phrase("Story", "Historia"), "audience": Phrase("Best for", "Ideal para"),
            "open": Phrase("Your first words", "Tus primeras palabras"), "ending": Phrase("Ending", "Final"), "body": Phrase("Text", "Texto"),
        ][s] ?? Phrase(s, s)
    }
    static func level(_ n: Int) -> Phrase { n == 1 ? Phrase("Easy", "Fácil") : n == 2 ? Phrase("Medium", "Media") : Phrase("Hard", "Difícil") }
    static func status(_ s: String) -> Phrase {
        [
            "learning": Phrase("Learning", "Aprendiendo"), "ready": Phrase("I can perform it", "Lo sé hacer"),
            "toread": Phrase("To read", "Por leer"), "reading": Phrase("Reading", "Leyendo"), "read": Phrase("Read", "Leído"),
        ][s] ?? Phrase(s, s)
    }
    static func statuses(_ k: Kind) -> [String] {
        switch k { case .book: ["toread", "reading", "read"]; case .routine, .trick, .move: ["learning", "ready"]; default: [] }
    }
}
extension AppModel {
    /// "Card College 1, page 51"; `short` leaves out the book.
    func refText(_ r: RepertoireItem.Ref, short: Bool = false) -> String {
        var at = ""
        if let l = r.label { at = l.replacingOccurrences(of: #"^ch\. ?"#, with: t("chapter ", "capítulo "), options: .regularExpression) }
        else if let p = r.page { at = r.to.map { t("pages", "páginas") + " \(p)–\($0)" } ?? t("page", "página") + " \(p)" }
        if short { return at }
        return [library.lib.byId[r.book]?.name ?? "?", at].filter { !$0.isEmpty }.joined(separator: ", ")
    }
    /// A line of light Markdown with its links.
    func rich(_ s: String, own: String? = nil) -> AttributedString {
        library.lib.tokens(s, own: own).reduce(into: AttributedString()) { out, t in
            var a: AttributedString
            switch t.target {
            case .none: a = AttributedString(t.text)
            case .ref(let r, let short):
                a = AttributedString(short ? r.page.map(String.init) ?? "" : refText(r))
                a.link = LibraryModel.url(.read(r.book, page: r.page, label: r.label))
            case .item(let id): a = AttributedString(t.text); a.link = LibraryModel.url(.item(id))
            case .url(let u): a = AttributedString(u.absoluteString.replacingOccurrences(of: #"^https?://(www\.)?"#, with: "", options: .regularExpression)); a.link = u
            }
            if case .item = t.target { a.swiftUI.underlineStyle = Text.LineStyle(pattern: .dot, color: .muted) }
            else if t.target != .none { a.swiftUI.underlineStyle = Text.LineStyle(pattern: .solid, color: .muted) }
            var style: InlinePresentationIntent = []
            if t.bold { style.insert(.stronglyEmphasized) }
            if t.italic { style.insert(.emphasized) }
            if !style.isEmpty { a.inlinePresentationIntent = style }
            out += a
        }
    }
    /// Runs a change to the library and says so when it could not be stored.
    @discardableResult func attempt(_ change: () throws -> Void) -> Bool {
        do { try change(); return true }
        catch { alert = t("Could not save: ", "No se pudo guardar: ") + error.localizedDescription; return false }
    }
}

#if DEBUG
/// An invented book, trick and routine for the UI tests.
extension Sample {
    static let library: [RepertoireItem] = {
        var book = RepertoireItem(id: "sample-book", kind: .book, name: "Sample Book of Cards"); book.code = "SB"; book.authors = ["sample-author"]
        let author = RepertoireItem(id: "sample-author", kind: .author, name: "Alex Sample")
        var move = RepertoireItem(id: "sample-move", kind: .move, name: "Break"); move["effect"] = "A small gap held with a finger."; move.refs = [.init(book: "sample-book", page: 7)]
        var one = RepertoireItem(id: "sample-one", kind: .trick, name: "Sample Opener"); one.minutes = 3; one.level = 1; one.refs = [.init(book: "sample-book", page: 12)]
        one["effect"] = "A chosen card comes to the top."
        one["method"] = "1. Hold a break above the card (SB 7).\n2. Cut at the break. **Look at them**, not at the deck.\n3. Turn over the top card."
        one["notes"] = "| They say | You do |\n| --- | --- |\n| Again | Repeat with SB 20 to 22 |\n| Shuffle | Stop here |"
        var two = RepertoireItem(id: "sample-two", kind: .trick, name: "Sample Closer"); two.minutes = 5; two.level = 2; two["effect"] = "The whole deck is in order."
        var show = RepertoireItem(id: "sample-show", kind: .routine, name: "Sample Evening"); show.level = 2; show.tags = ["Friends"]
        show["story"] = "One card gets lost and brings everyone home."; show["open"] = "“Shall we start?”"
        show.steps = [.init(trick: "sample-one", link: "“That was one card. Now all of them.”"), .init(trick: "sample-two")]
        return [book, author, move, one, two, show]
    }()
    /// Sheet n shows page n - 4.
    static func pdf(_ title: String, author: String) -> URL {
        let format = UIGraphicsPDFRendererFormat()
        format.documentInfo = [kCGPDFContextTitle as String: title, kCGPDFContextAuthor as String: author]
        let page = CGRect(x: 0, y: 0, width: 420, height: 595)
        let url = FileManager.default.temporaryDirectory.appending(path: title.replacingOccurrences(of: " ", with: "_") + ".pdf")
        try? UIGraphicsPDFRenderer(bounds: page, format: format).writePDF(to: url) { c in
            for sheet in 1...40 {
                c.beginPage()
                func draw(_ s: String, _ size: CGFloat, _ y: CGFloat) { s.draw(at: CGPoint(x: 50, y: y), withAttributes: [.font: UIFont(name: "Georgia", size: size)!]) }
                if sheet == 1 { draw(title, 26, 200); continue }
                draw(title, 11, 30)
                draw("Text of the chapter, with the 7 of Hearts and 26 cards.", 13, 120)
                if sheet > 4 { draw("This is page \(sheet - 4)", 24, 280); draw("\(sheet - 4)", 12, 550) }
            }
        }
        return url
    }
}
#endif
