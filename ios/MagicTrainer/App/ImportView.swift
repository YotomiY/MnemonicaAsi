import SwiftUI

/// Reads each PDF, proposes which book it is, and lets the person correct that before anything is stored.
struct ImportView: View {
    let incoming: LibraryModel.Incoming
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var rows: [Row] = []
    @State private var busy = false

    private struct Row: Identifiable {
        let id = UUID()
        let source: URL
        var staged: URL?
        var info: Pages.FileInfo?
        var failed = false
        /// nil = a new book.
        var target: String?
        var name = "", authors = "", code = ""
    }
    private var books: [RepertoireItem] { Library.sorted(app.library.lib.items.filter { $0.kind == .book }) }

    var body: some View {
        NavigationStack {
            Form {
                ForEach($rows) { $r in
                    Section {
                        if let info = r.info { fields($r, info) }
                        else if r.failed { Text(app.t("This PDF could not be read. It may be damaged or need a password.", "No se pudo leer este PDF. Puede estar dañado o pedir contraseña.")).foregroundStyle(Color.bad) }
                        else { HStack(spacing: 12) { ProgressView(); Text(app.t("Reading the book…", "Leyendo el libro…")) } }
                    } header: { Text(r.source.lastPathComponent).textCase(nil) } footer: {
                        if let info = r.info {
                            if let p = problem(r) { Text(p).foregroundStyle(Color.bad) } else { Text(numbers(r, info)) }
                        }
                    }
                }
            }
            .felt().tint(.good)
            .navigationTitle(app.t("Import books", "Importar libros"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(app.t("Cancel", "Cancelar")) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(app.t("Add", "Añadir")) { store() }.accessibilityIdentifier("import-save")
                        .disabled(busy || rows.isEmpty || rows.contains { $0.info == nil && !$0.failed } || !rows.contains { $0.info != nil } || rows.contains { $0.info != nil && problem($0) != nil })
                }
            }
        }
        .interactiveDismissDisabled()
        .modifier(Look(app: app, reduceMotion: reduceMotion))
        .task { await read() }
        .onDisappear { for r in rows { if let s = r.staged { try? FileManager.default.removeItem(at: s.deletingLastPathComponent()) } } }
    }

    @ViewBuilder private func fields(_ r: Binding<Row>, _ info: Pages.FileInfo) -> some View {
        HStack(alignment: .top, spacing: 14) {
            BookCover(book: RepertoireItem(kind: .book, name: r.wrappedValue.name, cover: info.cover)).frame(width: 64)
            VStack(alignment: .leading, spacing: 10) {
                if !books.isEmpty {
                    Picker(app.t("This file is", "Este archivo es"), selection: r.target) {
                        Text(app.t("A new book", "Un libro nuevo")).tag(String?.none)
                        ForEach(books) { b in Text(b.name + (app.library.files.contains(b.id) ? app.t(" (replaces its PDF)", " (sustituye su PDF)") : "")).tag(String?.some(b.id)) }
                    }
                    .accessibilityIdentifier("import-target")
                }
                if r.wrappedValue.target == nil {
                    TextField(app.t("Title", "Título"), text: r.name, axis: .vertical).font(.headline)
                    TextField(app.t("Author; other author", "Autor; otro autor"), text: r.authors)
                }
            }
        }
        if r.wrappedValue.target == nil {
            LabeledContent(app.t("Code for references", "Código para referencias")) {
                TextField("CC1", text: Binding { r.wrappedValue.code } set: { r.wrappedValue.code = String($0.uppercased().prefix(6)) }).multilineTextAlignment(.trailing).textInputAutocapitalization(.characters).autocorrectionDisabled()
            }
        }
    }
    private func numbers(_ r: Row, _ info: Pages.FileInfo) -> String {
        let book = r.target.flatMap { app.library.lib.byId[$0] } ?? RepertoireItem(kind: .book)
        return app.t("\(info.pages) PDF pages", "\(info.pages) páginas en el PDF") + (info.contents.isEmpty ? "" : app.t(", \(info.contents.count) chapters", ", \(info.contents.count) capítulos")) + ". "
            + (Pages.apply(info, to: book).offset != nil ? app.t("Page numbers recognised, so references will open the right page.", "Numeración reconocida: las referencias abrirán la página correcta.")
               : app.t("No page numbers found. Set them once while reading: open any page and type its printed number.", "No se encontró la numeración. Indícala una vez al leer: abre una página y escribe su número impreso."))
    }
    private func problem(_ r: Row) -> String? {
        let before = rows.prefix { $0.id != r.id }.filter { $0.info != nil }
        if let t = r.target { return before.contains { $0.target == t } ? app.t("Another file is already this book.", "Otro archivo ya es este libro.") : nil }
        if r.name.trimmingCharacters(in: .whitespaces).isEmpty { return app.t("Give the book a title.", "Ponle un título al libro.") }
        if !Pages.validCode(r.code) { return app.t("The code needs 2 to 6 capital letters or digits and starts with a letter.", "El código lleva de 2 a 6 mayúsculas o cifras y empieza por letra.") }
        if books.contains(where: { $0.code == r.code }) || before.contains(where: { $0.target == nil && $0.code == r.code }) { return app.t("Another book has this code.", "Otro libro ya tiene este código.") }
        return nil
    }

    private func read() async {
        guard rows.isEmpty else { return }
        rows = incoming.urls.map { Row(source: $0) }
        var taken = Set<String>(), codes = Set(books.compactMap(\.code))
        for n in rows.indices {
            let source = rows[n].source
            let got = await Task.detached(priority: .userInitiated) { () -> (URL, Pages.FileInfo)? in
                guard let staged = try? PDFFile.stage(source) else { return nil }
                guard let info = try? PDFFile.inspect(staged, name: source.lastPathComponent) else {
                    try? FileManager.default.removeItem(at: staged.deletingLastPathComponent())
                    return nil
                }
                return (staged, info)
            }.value
            guard let (staged, info) = got else { rows[n].failed = true; continue }
            let found = incoming.into ?? Pages.match(file: source.lastPathComponent, title: info.title, pages: info.pages, books.filter { !taken.contains($0.id) }, taken: app.library.files.contains)?.id
            if let found { taken.insert(found) }
            let code = Pages.suggestCode(info.title, used: codes)
            if found == nil { codes.insert(code) }
            rows[n].target = found; rows[n].name = info.title; rows[n].code = code
            rows[n].authors = Pages.names(info.author ?? "").joined(separator: "; ")
            rows[n].staged = staged
            withAnimation(.snappy) { rows[n].info = info }
        }
    }

    private func store() {
        busy = true
        defer { busy = false }
        var saved = Set<UUID>()
        var authors = Dictionary(app.library.lib.items.filter { $0.kind == .author }.map { (Rich.fold($0.name), $0.id) }, uniquingKeysWith: { a, _ in a })
        let stored = app.attempt {
            // One by one, so a full disk costs the last book and not all of them.
            for n in rows.indices {
                guard let info = rows[n].info, let staged = rows[n].staged else { continue }
                var fresh: [RepertoireItem] = []
                var book: RepertoireItem
                if let known = rows[n].target.flatMap({ app.library.lib.byId[$0] }) { book = known }
                else {
                    book = RepertoireItem(kind: .book, name: rows[n].name.trimmingCharacters(in: .whitespacesAndNewlines), code: rows[n].code)
                    let ids = Pages.names(rows[n].authors).map { name -> String in
                        if let id = authors[Rich.fold(name)] { return id }
                        let a = RepertoireItem(kind: .author, name: name)
                        fresh.append(a); authors[Rich.fold(name)] = a.id
                        return a.id
                    }
                    book.authors = ids.isEmpty ? nil : ids
                }
                book = Pages.apply(info, to: book)
                try app.library.attach(book.id, staged)
                rows[n].staged = nil
                for i in fresh { try app.library.save(i) }
                try app.library.save(book)
                // If a later one fails, trying again must not add this one twice.
                saved.insert(rows[n].id)
            }
        }
        rows.removeAll { saved.contains($0.id) }
        if stored {
            if incoming.into == nil { app.library.kind = .book }
            dismiss()
        }
    }
}
