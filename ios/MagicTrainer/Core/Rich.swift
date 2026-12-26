import Foundation

/// Texts are light Markdown: "## Title", "1. step", "- point", "| a | b |", **bold**, _italic_.
/// Same rules as src/modules/library/text.ts.
enum Rich {
    struct ListItem: Hashable { var text: String; var sub: [String] = [] }
    enum Block: Hashable { case paragraph(String), heading(String), numbered([ListItem]), bullets([ListItem]), table([[String]]) }

    static func blocks(_ source: String) -> [Block] {
        var out: [Block] = []
        var open = false
        func start(_ b: Block) { out.append(b); open = true }
        for raw in source.replacingOccurrences(of: "\r", with: "").components(separatedBy: "\n") {
            let line = raw.trimmingCharacters(in: .whitespaces), last = open ? out.last : nil
            if line.isEmpty {
                switch last { case .paragraph, .table: open = false; default: break }
                continue
            }
            if let m = line.wholeMatch(of: #/#{1,4}\s+(.+)/#) { start(.heading(String(m.1))); open = false }
            else if line.count > 1, line.hasPrefix("|"), line.hasSuffix("|") {
                let row = line.dropFirst().dropLast().split(separator: "|", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
                if row.allSatisfy({ $0.wholeMatch(of: #/:?-{2,}:?/#) != nil }) { continue }
                if case .table(let rows) = last { out[out.count - 1] = .table(rows + [row]) } else { start(.table([row])) }
            } else if let m = raw.wholeMatch(of: #/\s{2,}[-*•]\s+(.+)/#), let l = nest(last, String(m.1).trimmingCharacters(in: .whitespaces)) { out[out.count - 1] = l }
            else if let m = line.wholeMatch(of: #/(\d+)[.)]\s+(.+)/#) {
                // A list that starts again at 1 is a new list.
                if case .numbered(let l) = last, m.1 != "1" { out[out.count - 1] = .numbered(l + [ListItem(text: String(m.2))]) }
                else { start(.numbered([ListItem(text: String(m.2))])) }
            } else if let m = line.wholeMatch(of: #/[-*•]\s+(.+)/#) {
                if case .bullets(let l) = last { out[out.count - 1] = .bullets(l + [ListItem(text: String(m.1))]) }
                else { start(.bullets([ListItem(text: String(m.1))])) }
            } else if case .paragraph(let p) = last { out[out.count - 1] = .paragraph(p + "\n" + line) }
            else { start(.paragraph(line)) }
        }
        return out
    }
    private static func nest(_ b: Block?, _ s: String) -> Block? {
        switch b {
        case .numbered(var l): l[l.count - 1].sub.append(s); return .numbered(l)
        case .bullets(var l): l[l.count - 1].sub.append(s); return .bullets(l)
        default: return nil
        }
    }

    /// What "One step at a time" shows: each numbered step alone, other blocks whole.
    struct Slide: Hashable { var part: String?; var step: Int?; var of: Int?; var block: Block }
    static func slides(_ method: String) -> [Slide] {
        var out: [Slide] = [], part: String?
        for b in blocks(method) {
            switch b {
            case .heading(let h): part = h
            case .numbered(let l): for (i, x) in l.enumerated() { out.append(Slide(part: part, step: i + 1, of: l.count, block: .bullets([x]))) }
            default: out.append(Slide(part: part, block: b))
            }
        }
        return out
    }

    /// One line without formatting, for lists.
    static func plain(_ s: String) -> String {
        s.replacingOccurrences(of: #"\*\*|\[\[|\]\]"#, with: "", options: .regularExpression)
            .replacingOccurrences(of: #"(?m)^(#+|\d+[.)]|[-*•])\s+"#, with: "", options: .regularExpression)
            .replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
    }
    static func fold(_ s: String) -> String { s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil) }

    struct Token: Hashable {
        enum Target: Hashable {
            /// `short`: the second page of "CC1 224 and 217", shown as the number alone.
            case none, ref(RepertoireItem.Ref, short: Bool), item(String), url(URL)
        }
        var text: String
        var target = Target.none
        var bold = false, italic = false
    }
}

/// Everything in the library, with the links between entries worked out.
struct Library {
    struct Mention: Hashable { let item: RepertoireItem, ref: RepertoireItem.Ref }
    let items: [RepertoireItem]
    let byId: [String: RepertoireItem]
    /// Everything that points at a book, by printed page.
    private(set) var mentions: [String: [Mention]] = [:]
    /// Everything else that uses an item: routines of a trick, works of an author, tricks with a move.
    private(set) var uses: [String: [RepertoireItem]] = [:]
    private let byName: [String: String], codes: [String: String], moves: [String: String]
    private let link: NSRegularExpression, term: NSRegularExpression?

    init(_ items: [RepertoireItem]) {
        self.items = items
        byId = Dictionary(items.map { ($0.id, $0) }, uniquingKeysWith: { _, b in b })
        byName = Dictionary(items.map { (Rich.fold($0.name), $0.id) }, uniquingKeysWith: { _, b in b })
        codes = Dictionary(items.compactMap { i in i.kind == .book ? i.code.map { ($0, i.id) } : nil }, uniquingKeysWith: { _, b in b })
        moves = Dictionary(items.filter { $0.kind == .move }.flatMap { m in ([m.name] + (m.aliases ?? [])).map { ($0.lowercased(), m.id) } }, uniquingKeysWith: { _, b in b })
        func any(_ l: some Sequence<String>) -> String {
            let s = l.filter { !$0.isEmpty }.sorted { ($0.count, $1) > ($1.count, $0) }.map(NSRegularExpression.escapedPattern(for:)).joined(separator: "|")
            return s.isEmpty ? "(?!)" : s
        }
        link = try! NSRegularExpression(pattern: #"\[\[(.+?)\]\]|(https?://[^\s<>"]*[^\s<>".,;:!?)])"#
            + #"|(?<![\p{L}\d])("# + any(codes.keys) + #")(?: (\d{1,6})(?:(?: (?:to|a) |[-–])(\d{1,6})| (and|y|&) (\d{1,6}))?| (ch\. ?[\dIVXLC]+))?(?![\p{L}\d])"#)
        term = moves.isEmpty ? nil : try! NSRegularExpression(pattern: #"(?<![\p{L}\d])("# + any(moves.keys) + #")(?![\p{L}\d])"#, options: .caseInsensitive)

        for item in items {
            var refs = item.refs ?? [], used = Set((item.authors ?? []) + (item.steps ?? []).map(\.trick))
            let texts = (item.text ?? [:]).sorted { $0.key < $1.key }.map(\.value) + (item.marks ?? []).map(\.text) + (item.steps ?? []).compactMap(\.link)
            for t in texts.flatMap({ tokens($0, own: item.id) }) {
                switch t.target {
                case .ref(let r, _) where r.book != item.id: refs.append(r)
                case .item(let id): used.insert(id)
                default: break
                }
            }
            var once = Set<String>()
            for r in refs where byId[r.book] != nil && once.insert("\(r.book)|\(r.page.map(String.init) ?? r.label ?? "")").inserted {
                mentions[r.book, default: []].append(Mention(item: item, ref: r))
            }
            for id in used where byId[id] != nil { uses[id, default: []].append(item) }
        }
        for k in mentions.keys {
            mentions[k] = mentions[k]!.enumerated().sorted { ($0.element.ref.page ?? 0, $0.offset) < ($1.element.ref.page ?? 0, $1.offset) }.map(\.element)
        }
    }

    /// `own` is the item being read, which never links to itself. Each move is linked once per text.
    func tokens(_ text: String, own: String? = nil) -> [Rich.Token] {
        var seen = Set([own].compactMap { $0 })
        func split(_ s: String, _ re: NSRegularExpression, _ hit: (NSTextCheckingResult, (Int) -> String?) -> [Rich.Token]?, _ rest: (String) -> [Rich.Token]) -> [Rich.Token] {
            let ns = s as NSString
            var out: [Rich.Token] = [], at = 0
            for m in re.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
                guard let h = hit(m, { m.range(at: $0).location == NSNotFound ? nil : ns.substring(with: m.range(at: $0)) }) else { continue }
                // Text before a link is handled first, so "once per text" follows reading order.
                out += rest(ns.substring(with: NSRange(location: at, length: m.range.location - at))) + h
                at = m.range.location + m.range.length
            }
            return out + rest(ns.substring(from: at))
        }
        func plain(_ s: String) -> [Rich.Token] { s.isEmpty ? [] : [Rich.Token(text: s)] }
        func terms(_ s: String) -> [Rich.Token] {
            guard let term else { return plain(s) }
            return split(s, term, { _, g in
                guard let word = g(1), let id = moves[word.lowercased()], seen.insert(id).inserted else { return nil }
                return [Rich.Token(text: word, target: .item(id))]
            }, plain)
        }
        func links(_ s: String) -> [Rich.Token] {
            split(s, link, { _, g in
                if let name = g(1) { return byName[Rich.fold(name)].map { [Rich.Token(text: name, target: .item($0))] } }
                if let u = g(2) { return URL(string: u).map { [Rich.Token(text: u, target: .url($0))] } }
                guard let code = g(3), let book = codes[code] else { return nil }
                let first = Rich.Token(text: "", target: .ref(.init(book: book, page: g(4).flatMap { Int($0) }, to: g(5).flatMap { Int($0) }, label: g(8)), short: false))
                guard let and = g(6), let second = g(7) else { return [first] }
                return [first, Rich.Token(text: " \(and) "), Rich.Token(text: "", target: .ref(.init(book: book, page: Int(second)), short: true))]
            }, terms)
        }
        func italic(_ s: String) -> [Rich.Token] {
            split(s, Self.italics, { _, g in links(g(1)!).map { var t = $0; t.italic = true; return t } }, links)
        }
        return split(text, Self.bolds, { _, g in italic(g(1)!).map { var t = $0; t.bold = true; return t } }, italic)
    }
    private static let bolds = try! NSRegularExpression(pattern: #"\*\*(.+?)\*\*"#)
    private static let italics = try! NSRegularExpression(pattern: #"(?<![\p{L}\d_])_([^_\n]+)_(?![\p{L}\d_])"#)

    /// Every word has to appear somewhere. Matches in the name come first.
    func search(_ query: String, _ kind: RepertoireItem.Kind? = nil) -> [RepertoireItem] {
        let words = Rich.fold(query).split(whereSeparator: \.isWhitespace).map(String.init)
        func names(_ ids: [String]?) -> [String] { (ids ?? []).compactMap { byId[$0]?.name } }
        var named: [RepertoireItem] = [], other: [RepertoireItem] = []
        for i in items where kind == nil || i.kind == kind {
            let name = Rich.fold("\(i.name) \(i.code ?? "")")
            if words.allSatisfy({ name.contains($0) }) { named.append(i); continue }
            var parts: [String] = [name, i.deck ?? ""]
            parts += names(i.authors)
            parts += names(i.steps?.map(\.trick))
            parts += i.tags ?? []
            parts += i.aliases ?? []
            parts += Array((i.text ?? [:]).values)
            parts += (i.marks ?? []).map(\.text)
            let all = Rich.fold(parts.joined(separator: " "))
            if words.allSatisfy({ all.contains($0) }) { other.append(i) }
        }
        return Self.sorted(named) + Self.sorted(other)
    }
    static func sorted(_ l: [RepertoireItem]) -> [RepertoireItem] {
        l.sorted { $0.name.compare($1.name, options: [.caseInsensitive, .diacriticInsensitive, .numeric]) == .orderedAscending }
    }
    func minutes(_ i: RepertoireItem) -> Int { i.minutes ?? (i.steps ?? []).reduce(0) { $0 + (byId[$1.trick]?.minutes ?? 0) } }
}
