import SwiftUI

struct ItemEditor: View {
    let original: RepertoireItem, isNew: Bool, done: (RepertoireItem) -> Void
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var d: RepertoireItem
    /// Authors and tricks named here for the first time. Stored together with the entry.
    @State private var made: [RepertoireItem] = []
    @State private var tags: String
    @State private var aliases: String
    @State private var chapters: String
    @State private var printed: Int? = 1
    @State private var sheet: Int?
    @State private var asking = false

    init(item: RepertoireItem, isNew: Bool = false, done: @escaping (RepertoireItem) -> Void = { _ in }) {
        original = item; self.isNew = isNew; self.done = done
        _d = State(initialValue: item)
        _tags = State(initialValue: (item.tags ?? []).joined(separator: ", "))
        _aliases = State(initialValue: (item.aliases ?? []).joined(separator: ", "))
        _chapters = State(initialValue: Self.show(item.contents))
        // An example that is true for this book: the first page number that is on a real sheet.
        if let o = item.offset {
            let per = item.perSheet ?? 1, p = max(1, (1 - o) * per)
            _printed = State(initialValue: p); _sheet = State(initialValue: p / per + o)
        }
    }
    private static func show(_ c: [RepertoireItem.Chapter]?) -> String { (c ?? []).map { "\($0.sheet) \($0.title)" }.joined(separator: "\n") }
    private static func list(_ s: String) -> [String]? {
        var seen = Set<String>()
        let l = s.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty && seen.insert($0).inserted }
        return l.isEmpty ? nil : l
    }

    private var pool: [RepertoireItem] { app.library.lib.items + made }
    private func name(_ id: String) -> String { pool.first { $0.id == id }?.name ?? "?" }
    private func named(_ k: RepertoireItem.Kind, _ name: String) -> String {
        if let known = pool.first(where: { $0.kind == k && Rich.fold($0.name) == Rich.fold(name) }) { return known.id }
        let n = RepertoireItem(kind: k, name: name)
        made.append(n)
        return n.id
    }
    private var codeError: String? {
        guard d.kind == .book, let c = d.code, !c.isEmpty else { return nil }
        if !Pages.validCode(c) { return app.t("Use 2 to 6 capital letters or digits, starting with a letter.", "Usa de 2 a 6 mayúsculas o cifras, empezando por letra.") }
        return app.library.lib.items.contains { $0.id != d.id && $0.code == c } ? app.t("Another book has this code.", "Otro libro ya tiene este código.") : nil
    }
    private var urlError: Bool { d.url.map { !$0.isEmpty && ($0.range(of: "^https?://.", options: .regularExpression) == nil || URL(string: $0) == nil) } ?? false }

    /// The entry as it would be stored.
    private var result: RepertoireItem {
        var n = d
        n.name = d.name.trimmingCharacters(in: .whitespacesAndNewlines)
        n.tags = Self.list(tags); n.aliases = Self.list(aliases)
        func clean(_ s: String?) -> String? { s.flatMap { let t = $0.trimmingCharacters(in: .whitespacesAndNewlines); return t.isEmpty ? nil : t } }
        n.url = clean(d.url); n.code = clean(d.code); n.year = clean(d.year); n.publisher = clean(d.publisher); n.deck = clean(d.deck)
        for (k, v) in d.text ?? [:] { n[k] = v.replacingOccurrences(of: #"\s+$"#, with: "", options: .regularExpression) }
        n.refs = d.refs?.isEmpty == false ? d.refs?.map { r in var r = r; r.label = clean(r.label); if r.page == nil { r.to = nil }; return r } : nil
        n.authors = d.authors?.isEmpty == false ? d.authors : nil
        n.steps = d.steps?.isEmpty == false ? d.steps?.map { .init(trick: $0.trick, act: clean($0.act), link: clean($0.link)) } : nil
        if d.kind == .book {
            let l = chapters.components(separatedBy: "\n").compactMap { line -> RepertoireItem.Chapter? in
                let p = line.trimmingCharacters(in: .whitespaces).split(separator: " ", maxSplits: 1)
                guard p.count == 2, let s = Int(p[0]), s > 0 else { return nil }
                return .init(title: p[1].trimmingCharacters(in: .whitespaces), sheet: s)
            }
            n.contents = l.isEmpty ? nil : l
        }
        return n
    }
    private func save() {
        let n = result, used = Set((n.authors ?? []) + (n.steps ?? []).map(\.trick))
        let now = Date.now
        if app.attempt({ try app.library.put((made.filter { used.contains($0.id) } + [n]).map { var i = $0; i.updatedAt = RepertoireItem.stamp(after: app.library.lib.byId[i.id]?.updatedAt, now); return i }) }) { dismiss(); done(n) }
    }
    private func text(_ p: WritableKeyPath<RepertoireItem, String?>) -> Binding<String> { Binding { d[keyPath: p] ?? "" } set: { d[keyPath: p] = $0.isEmpty ? nil : $0 } }

    var body: some View {
        NavigationStack {
            Form {
                basics
                if d.kind != .book && d.kind != .author { RefsSection(refs: Binding { d.refs ?? [] } set: { d.refs = $0 }) }
                if d.kind == .routine { stepsSection }
                ForEach(d.sections, id: \.self) { k in
                    TextSection(title: app.t(LibraryText.section(k)), text: Binding { d[k] } set: { d[k] = $0 }, tall: k == "method" || k == "body", id: k)
                }
                Section { } footer: {
                    Text(app.t("Start lines with 1. for steps and - for points, and with ## for a heading. **Bold**, _italic_. [[Name]] links to any entry.",
                               "Empieza las líneas con 1. para pasos y - para puntos, y con ## para un título. **Negrita**, _cursiva_. [[Nombre]] enlaza cualquier entrada."))
                }
                if d.kind == .book { numbering }
            }
            .felt()
            .tint(.good)
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle(isNew ? app.t(LibraryText.add(d.kind)) : original.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(app.t("Cancel", "Cancelar")) { if changed { asking = true } else { dismiss() } } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(app.t("Save", "Guardar")) { save() }.disabled(d.name.trimmingCharacters(in: .whitespaces).isEmpty || codeError != nil || urlError).accessibilityIdentifier("save-item")
                }
            }
            .confirmationDialog(app.t("Discard your changes?", "¿Descartar los cambios?"), isPresented: $asking, titleVisibility: .visible) {
                Button(app.t("Discard", "Descartar"), role: .destructive) { dismiss() }
            }
        }
        .interactiveDismissDisabled(changed)
        .modifier(Look(app: app, reduceMotion: reduceMotion))
    }
    private var changed: Bool { d != original || !made.isEmpty || tags != (original.tags ?? []).joined(separator: ", ") || aliases != (original.aliases ?? []).joined(separator: ", ") || chapters != Self.show(original.contents) }

    @ViewBuilder private var basics: some View {
        Section {
            TextField(d.kind == .book ? app.t("Title", "Título") : app.t("Name", "Nombre"), text: $d.name).font(.headline).accessibilityIdentifier("item-name")
            if d.kind == .book {
                LabeledContent(app.t("Code for references", "Código para referencias")) {
                    TextField("CC1", text: Binding { d.code ?? "" } set: { d.code = $0.isEmpty ? nil : String($0.uppercased().prefix(6)) }).multilineTextAlignment(.trailing).textInputAutocapitalization(.characters).autocorrectionDisabled()
                }
                LabeledContent(app.t("Year", "Año")) { TextField(app.t("Optional", "Opcional"), text: text(\.year)).multilineTextAlignment(.trailing) }
                LabeledContent(app.t("Publisher", "Editorial")) { TextField(app.t("Optional", "Opcional"), text: text(\.publisher)).multilineTextAlignment(.trailing) }
            }
            if d.kind == .trick { LabeledContent(app.t("Minutes", "Minutos")) { TextField("–", text: digits($d.minutes)).keyboardType(.numberPad).multilineTextAlignment(.trailing) } }
            if d.kind == .trick || d.kind == .routine {
                Picker(app.t("Difficulty", "Dificultad"), selection: $d.level) { Text("–").tag(Int?.none); ForEach(1...3, id: \.self) { Text(app.t(LibraryText.level($0))).tag(Int?.some($0)) } }
                LabeledContent(app.t("Deck", "Baraja")) { TextField(app.t("Any, Mnemonica…", "Cualquiera, Mnemónica…"), text: text(\.deck)).multilineTextAlignment(.trailing) }
            }
            let states = LibraryText.statuses(d.kind)
            if !states.isEmpty { Picker(app.t("Status", "Estado"), selection: $d.status) { Text("–").tag(String?.none); ForEach(states, id: \.self) { Text(app.t(LibraryText.status($0))).tag(String?.some($0)) } } }
        } footer: {
            if let e = codeError { Text(e).foregroundStyle(Color.bad) }
            else if d.kind == .book { Text(app.t("Write the code with a page, like CC1 51, in any text.", "Escribe el código con una página, como CC1 51, en cualquier texto.")) }
        }
        if d.kind != .author && d.kind != .note {
            Section(d.kind == .book ? app.t("Authors", "Autores") : app.t("Creators", "Creadores")) {
                ForEach(d.authors ?? [], id: \.self) { a in
                    HStack { Text(name(a)); Spacer(); RemoveButton { d.authors?.removeAll { $0 == a } } }
                }
                NameAdder(kind: .author, label: app.t("Author's name", "Nombre del autor")) { n in
                    let id = named(.author, n)
                    if d.authors?.contains(id) != true { d.authors = (d.authors ?? []) + [id] }
                }
            }
        }
        Section {
            if d.kind != .author { TextField(app.t("Tags: Children, Magicians", "Etiquetas: Niños, Magos"), text: $tags, axis: .vertical) }
            if d.kind == .move { TextField(app.t("Other names", "Otros nombres"), text: $aliases, axis: .vertical) }
            if d.kind != .note { TextField("https://", text: text(\.url)).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled() }
        } header: { Text(d.kind == .author ? app.t("Web address", "Página web") : d.kind == .move ? app.t("Tags, other names, web address", "Etiquetas, otros nombres, página web") : d.kind == .note ? app.t("Tags", "Etiquetas") : app.t("Tags and web address", "Etiquetas y página web")) } footer: {
            if urlError { Text(app.t("The address must start with https://", "La página debe empezar por https://")).foregroundStyle(Color.bad) }
            else if d.kind == .move { Text(app.t("Separate them with commas. The first time a text uses one of the names, it links here.", "Sepáralos con comas. La primera vez que un texto use uno de los nombres, enlazará aquí.")) }
            else if d.kind != .author { Text(app.t("Separate them with commas.", "Sepáralas con comas.")) }
        }
    }

    private var stepsSection: some View {
        Section {
            let steps = d.steps ?? []
            ForEach(Array(steps.enumerated()), id: \.offset) { n, s in
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("\(n + 1). \(name(s.trick))").font(.headline)
                        Spacer()
                        Menu {
                            if n > 0 { Button { d.steps?.swapAt(n, n - 1) } label: { Label(app.t("Earlier", "Antes"), systemImage: "arrow.up") } }
                            if n < steps.count - 1 { Button { d.steps?.swapAt(n, n + 1) } label: { Label(app.t("Later", "Después"), systemImage: "arrow.down") } }
                            Button(role: .destructive) { d.steps?.remove(at: n) } label: { Label(app.t("Remove", "Quitar"), systemImage: "trash") }
                        } label: { Image(systemName: "arrow.up.arrow.down").frame(width: 44, height: 32) }
                        .accessibilityLabel(app.t("Move or remove", "Mover o quitar"))
                    }
                    TextField(app.t("Its part in the story (optional)", "Su papel en la historia (opcional)"), text: step(n, \.act), axis: .vertical)
                    if n < steps.count - 1 { TextField(app.t("What you say or do on the way to the next trick", "Lo que dices o haces hasta el siguiente juego"), text: step(n, \.link), axis: .vertical) }
                }
            }
            NameAdder(kind: .trick, label: app.t("Trick", "Juego")) { n in let id = named(.trick, n); d.steps = (d.steps ?? []) + [.init(trick: id)] }
        } header: { Text(app.t("Tricks, in order", "Juegos, en orden")) } footer: {
            Text(app.t("A name you haven't used yet becomes a new trick.", "Un nombre nuevo se convierte en un juego nuevo."))
        }
    }
    private func step(_ n: Int, _ p: WritableKeyPath<RepertoireItem.Step, String?>) -> Binding<String> {
        Binding { d.steps.flatMap { n < $0.count ? $0[n][keyPath: p] : nil } ?? "" } set: { v in if let s = d.steps, n < s.count { d.steps![n][keyPath: p] = v } }
    }

    @ViewBuilder private var numbering: some View {
        Section {
            LabeledContent(app.t("Number printed in the book", "Número impreso en el libro")) { TextField("–", text: digits($printed)).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
            LabeledContent(app.t("is on this page of the PDF", "está en esta página del PDF")) { TextField("–", text: digits($sheet)).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
            Toggle(app.t("Each PDF page shows two book pages", "Cada página del PDF muestra dos del libro"), isOn: Binding { d.perSheet == 2 } set: { d.perSheet = $0 ? 2 : nil; align() })
        } header: { Text(app.t("Page numbers", "Numeración")) } footer: {
            Text(app.t("Normally found when importing. You can also set it while reading.", "Suele detectarse al importar. También se puede fijar al leer."))
        }
        .onChange(of: printed) { align() }
        .onChange(of: sheet) { align() }
        Section { TextField(app.t("5 First chapter", "5 Primer capítulo"), text: $chapters, axis: .vertical) } header: { Text(app.t("Chapters", "Capítulos")) } footer: {
            Text(app.t("One per line: the page of the PDF, then the title.", "Uno por línea: la página del PDF y el título."))
        }
    }
    private func align() {
        if let p = printed, let s = sheet, p > 0, s > 0 { d.offset = Pages.offset(sheet: s, printed: p, perSheet: d.perSheet ?? 1) } else { d.offset = nil }
    }
}

private struct RemoveButton: View {
    let action: () -> Void
    @Environment(AppModel.self) private var app
    var body: some View {
        Button(action: action) { Image(systemName: "minus.circle.fill").foregroundStyle(Color.muted).frame(width: 44, height: 32) }.buttonStyle(.plain).accessibilityLabel(app.t("Remove", "Quitar"))
    }
}

/// Type a name: known ones are offered, a new one is created when the entry is saved.
struct NameAdder: View {
    let kind: RepertoireItem.Kind, label: String, add: (String) -> Void
    var button: String?
    @Environment(AppModel.self) private var app
    @State private var name = ""
    init(kind: RepertoireItem.Kind, label: String, button: String? = nil, add: @escaping (String) -> Void) { self.kind = kind; self.label = label; self.button = button; self.add = add }
    private func use(_ n: String) { add(n); name = "" }
    var body: some View {
        let typed = name.trimmingCharacters(in: .whitespaces), f = Rich.fold(typed)
        HStack {
            TextField(label, text: $name).autocorrectionDisabled().accessibilityIdentifier("name-\(kind.rawValue)").onSubmit { if !typed.isEmpty { use(typed) } }
            Button(button ?? app.t("Add", "Añadir")) { use(typed) }.buttonStyle(.borderless).disabled(typed.isEmpty).accessibilityIdentifier("add-\(kind.rawValue)")
        }
        if !typed.isEmpty {
            let hits = Library.sorted(app.library.lib.items.filter { $0.kind == kind && Rich.fold($0.name).contains(f) && Rich.fold($0.name) != f }).prefix(4)
            ForEach(hits) { h in Button { use(h.name) } label: { Label(h.name, systemImage: LibraryText.icon(kind)).foregroundStyle(Color.ink) } }
        }
    }
}

/// Books this entry comes from.
private struct RefsSection: View {
    @Binding var refs: [RepertoireItem.Ref]
    @Environment(AppModel.self) private var app
    var body: some View {
        let books = Library.sorted(app.library.lib.items.filter { $0.kind == .book })
        Section(app.t("Where it comes from", "De dónde viene")) {
            if books.isEmpty { Text(app.t("Add a book first, and you can point to its pages here.", "Añade antes un libro y podrás señalar sus páginas aquí.")).foregroundStyle(Color.muted) }
            ForEach(Array(refs.enumerated()), id: \.offset) { n, _ in
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Picker(app.t("Book", "Libro"), selection: at(n, \.book, "")) { ForEach(books) { Text($0.name).tag($0.id) } }.labelsHidden()
                        Spacer()
                        RemoveButton { refs.remove(at: n) }
                    }
                    HStack(spacing: 12) {
                        TextField(app.t("Page", "Página"), text: digits(at(n, \.page, nil))).keyboardType(.numberPad)
                        TextField(app.t("to", "hasta"), text: digits(at(n, \.to, nil))).keyboardType(.numberPad)
                        TextField(app.t("or ch. III", "o ch. III"), text: Binding { n < refs.count ? refs[n].label ?? "" : "" } set: { if n < refs.count { refs[n].label = $0.isEmpty ? nil : $0 } }).autocorrectionDisabled()
                    }
                }
            }
            if !books.isEmpty { Button(app.t("Add a page of a book", "Añadir una página de un libro")) { refs.append(.init(book: refs.last?.book ?? books[0].id)) }.accessibilityIdentifier("add-ref") }
        }
    }
    private func at<T>(_ n: Int, _ p: WritableKeyPath<RepertoireItem.Ref, T>, _ none: T) -> Binding<T> {
        Binding { n < refs.count ? refs[n][keyPath: p] : none } set: { if n < refs.count { refs[n][keyPath: p] = $0 } }
    }
}

/// A long text with a button that writes a book reference where the cursor is.
private struct TextSection: View {
    let title: String
    @Binding var text: String
    let tall: Bool, id: String
    @Environment(AppModel.self) private var app
    @State private var cursor: TextSelection?
    @State private var adding = false
    @State private var code = ""
    @State private var page: Int?

    var body: some View {
        let books = Library.sorted(app.library.lib.items.filter { $0.kind == .book && $0.code != nil })
        Section {
            TextEditor(text: $text, selection: $cursor).scrollDisabled(true).scrollContentBackground(.hidden).frame(minHeight: tall ? 170 : 74).padding(.horizontal, -5)
                .accessibilityLabel(title).accessibilityIdentifier("text-\(id)")
            if adding {
                HStack(spacing: 12) {
                    Picker(app.t("Book", "Libro"), selection: $code) { ForEach(books) { Text("\($0.code!)  \($0.name)").tag($0.code!) } }.labelsHidden()
                    TextField(app.t("Page", "Página"), text: digits($page)).keyboardType(.numberPad).accessibilityIdentifier("ref-page")
                    Button(app.t("Insert", "Insertar")) { insert() }.buttonStyle(.borderless).accessibilityIdentifier("ref-insert")
                }
            }
        } header: {
            HStack {
                Text(title)
                Spacer()
                if !books.isEmpty {
                    Button { code = code.isEmpty ? books[0].code! : code; withAnimation(.snappy) { adding.toggle() } } label: { Label(app.t("Book reference", "Referencia a libro"), systemImage: "text.book.closed") }
                        .font(.footnote).textCase(nil).accessibilityIdentifier("ref-\(id)")
                }
            }
        }
    }
    private func insert() {
        var range = text.endIndex..<text.endIndex
        if case .selection(let r)? = cursor?.indices, r.upperBound <= text.endIndex { range = r }
        let before = text[..<range.lowerBound].last, after = text[range.upperBound...].first
        var s = code + (page.map { " \($0)" } ?? "")
        if let b = before, !b.isWhitespace, b != "(" { s = " " + s }
        if let a = after, !a.isWhitespace, !".,;:)".contains(a) { s += " " }
        cursor = nil
        text.replaceSubrange(range, with: s)
        page = nil
        withAnimation(.snappy) { adding = false }
    }
}
