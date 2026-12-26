import SwiftUI
import UniformTypeIdentifiers

/// All books, routines, tricks, moves, authors and notes.
struct LibraryView: View {
    @Environment(AppModel.self) private var app
    @State private var query = ""
    @State private var tag = ""
    @State private var level = 0
    @State private var status = ""
    @State private var adding: RepertoireItem?
    @Namespace private var glass

    private var lib: Library { app.library.lib }
    private var kind: RepertoireItem.Kind { app.library.kind }
    private var searching: Bool { !query.trimmingCharacters(in: .whitespaces).isEmpty }
    private var tags: [String] { Set(lib.items.filter { $0.kind == kind }.flatMap { $0.tags ?? [] }).sorted() }
    private var shown: [RepertoireItem] {
        if searching { return lib.search(query) }
        return lib.search("", kind).filter { i in
            (tag.isEmpty || i.tags?.contains(tag) == true) && (level == 0 || i.level.map { $0 <= level } == true) && (status.isEmpty || i.status == status)
        }
    }

    var body: some View {
        @Bindable var library = app.library
        NavigationStack(path: $library.path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if !searching { kinds }
                    if app.sync.stuck, let p = app.sync.problem, !searching {
                        Panel {
                            Text(app.t("Not syncing. ", "No se sincroniza. ") + app.t(p)).foregroundStyle(Color.warn)
                            Button(app.t("Open sync settings", "Abrir los ajustes de sincronización")) { app.tab = .settings; app.sync.opened = true }.fontWeight(.semibold)
                        }
                    }
                    let doubled = lib.items.filter { i in i.code != nil && lib.items.contains { $0.id != i.id && $0.code == i.code } }
                    if !doubled.isEmpty && !searching {
                        Panel {
                            Text(app.t("These books share a code, so references to it are ambiguous. Open one and change its code.", "Estos libros comparten código, así que las referencias son ambiguas. Abre uno y cambia su código.")).foregroundStyle(Color.warn)
                            ForEach(doubled) { b in NavigationLink(value: Place.item(b.id)) { Text("\(b.name) (\(b.code!))").underline() } }
                        }
                    }
                    list
                }
                .padding(.horizontal, 16).padding(.bottom, 24)
            }
            .felt()
            .navigationTitle(app.t("Library", "Biblioteca"))
            .searchable(text: $query, prompt: app.t("Tricks, authors, words in your notes", "Juegos, autores, palabras de tus notas"))
            .toolbar { tools }
            .navigationDestination(for: Place.self) { r in
                switch r {
                case .item(let id): ItemView(id: id)
                case .read(let id, let page, let label, let sheet): ReaderView(id: id, page: page, label: label, sheet: sheet)
                }
            }
        }
        .environment(\.openURL, OpenURLAction { app.library.open($0) ? .handled : .systemAction })
        .fileImporter(isPresented: $library.picking, allowedContentTypes: library.pickFor == nil ? [.pdf, .json] : [.pdf], allowsMultipleSelection: library.pickFor == nil) { r in
            if case .success(let urls) = r { app.receive(urls, for: app.library.pickFor) }
        }
        .sheet(item: $library.incoming) { ImportView(incoming: $0).environment(app) }
        .sheet(item: $adding) { new in
            ItemEditor(item: new, isNew: true) { app.library.path.append(.item($0.id)) }.environment(app)
        }
        .onChange(of: kind) { tag = ""; level = 0; status = "" }
    }

    private var kinds: some View {
        ScrollView(.horizontal) {
            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    ForEach(RepertoireItem.Kind.allCases, id: \.self) { k in
                        let on = k == kind
                        Button { withAnimation(.snappy) { app.library.kind = k } } label: {
                            Text("\(app.t(LibraryText.many(k))) \(lib.items.count { $0.kind == k })").font(.subheadline.weight(.semibold)).monospacedDigit()
                                .foregroundStyle(on ? Color.accentInk : .ink).padding(.horizontal, 14).frame(minHeight: 40)
                                .glassEffect(on ? .regular.tint(.accent).interactive() : .regular.interactive(), in: .capsule)
                        }
                        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("kind-\(k.rawValue)")
                    }
                }
                .padding(.vertical, 4)
            }
        }
        .scrollIndicators(.hidden).scrollClipDisabled()
    }

    @ViewBuilder private var list: some View {
        let shown = shown
        if shown.isEmpty {
            VStack(spacing: 10) {
                Text(searching || !tag.isEmpty || level > 0 || !status.isEmpty ? app.t("Nothing matches.", "No hay coincidencias.") : app.t("Nothing here yet.", "Aquí no hay nada todavía."))
                    .font(.system(.title3, design: .serif, weight: .semibold))
                if kind == .book && !searching && status.isEmpty {
                    Text(app.t("Import your PDFs, or add a printed book by hand. Each book gets a short code, so writing “CC1 51” in any text links to page 51.",
                               "Importa tus PDF, o añade a mano un libro en papel. Cada libro recibe un código corto: al escribir «CC1 51» en cualquier texto se enlaza la página 51."))
                        .foregroundStyle(Color.muted).multilineTextAlignment(.center)
                    Button { app.library.pick() } label: { PrimaryLabel(text: app.t("Import PDF books", "Importar libros PDF"), icon: "square.and.arrow.down") }.primaryGlass().padding(.top, 8)
                }
            }
            .frame(maxWidth: .infinity).padding(.vertical, 40)
        } else if kind == .book && !searching {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 14, alignment: .top)], spacing: 20) {
                ForEach(shown) { b in
                    NavigationLink(value: Place.item(b.id)) {
                        VStack(alignment: .leading, spacing: 3) {
                            BookCover(book: b)
                            Text(b.name).font(.subheadline.weight(.semibold)).lineLimit(2).padding(.top, 5)
                            Text([b.code, app.sync.moving[b.id].map { $0 ? app.t("Sending…", "Enviando…") : app.t("Downloading…", "Descargando…") } ?? (app.library.files.contains(b.id) || app.sync.online.contains(b.id) ? "PDF" : nil), b.status.map { app.t(LibraryText.status($0)) }].compactMap { $0 }.joined(separator: " · "))
                                .font(.footnote).foregroundStyle(Color.muted)
                        }
                        .multilineTextAlignment(.leading).contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
            }
        } else {
            LazyVStack(alignment: .leading, spacing: 0) {
                ForEach(shown) { i in
                    if i.id != shown.first?.id { Divider().overlay(Color.line) }
                    ItemRow(item: i, showKind: searching)
                }
            }
            .padding(.horizontal, 18).padding(.vertical, 4)
            .background(Color.panel.opacity(0.72), in: .rect(cornerRadius: 26, style: .continuous))
        }
    }

    @ToolbarContentBuilder private var tools: some ToolbarContent {
        let states = LibraryText.statuses(kind)
        if !searching && (!tags.isEmpty || !states.isEmpty) {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    if !tags.isEmpty {
                        Picker(app.t("Audience or tag", "Público o etiqueta"), selection: $tag) {
                            Text(app.t("All", "Todo")).tag("")
                            ForEach(tags, id: \.self) { Text($0).tag($0) }
                        }.pickerStyle(.menu)
                    }
                    if kind == .routine || kind == .trick {
                        Picker(app.t("Difficulty", "Dificultad"), selection: $level) {
                            Text(app.t("Any", "Cualquiera")).tag(0); Text(app.t("Easy", "Fácil")).tag(1); Text(app.t("Up to medium", "Hasta media")).tag(2)
                        }.pickerStyle(.menu)
                    }
                    if !states.isEmpty {
                        Picker(app.t("Status", "Estado"), selection: $status) {
                            Text(app.t("Any", "Cualquiera")).tag("")
                            ForEach(states, id: \.self) { Text(app.t(LibraryText.status($0))).tag($0) }
                        }.pickerStyle(.menu)
                    }
                } label: {
                    Label(app.t("Filter", "Filtrar"), systemImage: tag.isEmpty && level == 0 && status.isEmpty ? "line.3.horizontal.decrease" : "line.3.horizontal.decrease.circle.fill")
                }
            }
        }
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Button { app.library.pick() } label: { Label(app.t("Import library", "Importar biblioteca"), systemImage: "square.and.arrow.down") }
                if !lib.items.isEmpty {
                    ShareLink(item: SharedLibrary(items: lib.items), preview: SharePreview("card-magic-library.json")) { Label(app.t("Export library", "Exportar biblioteca"), systemImage: "square.and.arrow.up") }
                    Text(app.t("The file carries everything except the PDFs.", "El archivo lleva todo menos los PDF."))
                }
            } label: { Label(app.t("Library file", "Archivo de biblioteca"), systemImage: "ellipsis") }
        }
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Button { app.library.pick() } label: { Label(app.t("Import PDF books", "Importar libros PDF"), systemImage: "square.and.arrow.down") }
                Divider()
                ForEach(RepertoireItem.Kind.allCases, id: \.self) { k in
                    Button { adding = RepertoireItem(kind: k) } label: { Label(app.t(LibraryText.add(k)), systemImage: LibraryText.icon(k)) }
                }
            } label: { Label(app.t("Add", "Añadir"), systemImage: "plus") }
            .accessibilityIdentifier("library-add")
        }
    }
}

extension AppModel {
    /// Files chosen here or opened from another app: PDFs are reviewed first, a library file is merged at once.
    func receive(_ urls: [URL], for book: String? = nil) {
        if let url = urls.first, url.scheme == "cardmagic" {
            // cardmagic://connect?site=… from the website's settings. The person still types the password.
            if url.host() == "connect" {
                sync.suggested = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "site" }?.value
                tab = .settings; sync.opened = true
            } else if library.open(url) { tab = .library }
            return
        }
        tab = .library
        let pdfs = urls.filter { $0.pathExtension.lowercased() == "pdf" }
        for url in urls where url.pathExtension.lowercased() == "json" {
            let open = url.startAccessingSecurityScopedResource()
            defer { if open { url.stopAccessingSecurityScopedResource() } }
            do {
                let (new, all) = try library.merge(Data(contentsOf: url))
                alert = t("\(new) entries added or updated, \(all - new) already up to date.", "\(new) entradas añadidas o actualizadas, \(all - new) ya estaban al día.")
            } catch LibraryFile.Failure.notALibrary {
                alert = t("This file is not a library exported from this app.", "Este archivo no es una biblioteca exportada de esta app.")
            } catch { alert = t("The library could not be saved: ", "No se pudo guardar la biblioteca: ") + error.localizedDescription }
        }
        if !pdfs.isEmpty { library.incoming = .init(urls: pdfs, into: book) }
    }
}

struct SharedLibrary: Transferable {
    let items: [RepertoireItem]
    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .json) {
            let url = FileManager.default.temporaryDirectory.appending(path: "card-magic-library.json")
            try LibraryFile.write($0.items).write(to: url, options: .atomic)
            return SentTransferredFile(url)
        }
    }
}

struct ItemRow: View {
    let item: RepertoireItem
    var showKind = false
    @Environment(AppModel.self) private var app
    var body: some View {
        let lib = app.library.lib, minutes = lib.minutes(item), works = item.kind == .author ? lib.uses[item.id]?.count ?? 0 : 0
        let facts = [showKind ? app.t(LibraryText.one(item.kind)) : nil, minutes > 0 ? "\(minutes) min" : nil, item.level.map { app.t(LibraryText.level($0)) },
                     works > 0 ? works == 1 ? app.t("1 entry", "1 entrada") : app.t("\(works) entries", "\(works) entradas") : nil].compactMap { $0 }
        NavigationLink(value: Place.item(item.id)) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline) {
                    Text(item.name).font(.headline)
                    if item.status == "ready" { Image(systemName: "checkmark").font(.footnote.weight(.bold)).foregroundStyle(Color.good).accessibilityLabel(app.t(LibraryText.status("ready"))) }
                }
                if !facts.isEmpty { Text(facts.joined(separator: " · ")).font(.footnote).foregroundStyle(Color.muted) }
                if !item.summary.isEmpty { Text(item.summary).font(.subheadline).foregroundStyle(Color.muted).lineLimit(2) }
            }
            .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 12).contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

struct BookCover: View {
    let book: RepertoireItem
    @State private var image: UIImage?
    var body: some View {
        Color.panel
            .aspectRatio(1 / 1.4, contentMode: .fit)
            .overlay {
                if let image { Image(uiImage: image).resizable().scaledToFill() }
                else {
                    VStack(alignment: .leading) {
                        Text(book.name).font(.system(.subheadline, design: .serif, weight: .semibold)).multilineTextAlignment(.leading).minimumScaleFactor(0.7)
                        Spacer(minLength: 0)
                        Text(book.code ?? "").font(.caption.weight(.semibold)).foregroundStyle(Color.muted)
                    }
                    .padding(10).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                }
            }
            .clipShape(.rect(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Color.line) }
            .accessibilityHidden(true)
            .task(id: book.cover) { image = book.cover.flatMap { $0.split(separator: ",", maxSplits: 1).last }.flatMap { Data(base64Encoded: String($0)) }.flatMap(UIImage.init(data:)) }
    }
}

/// Light Markdown with working links to books, moves and entries.
struct RichText: View {
    let blocks: [Rich.Block]
    var own: String?
    @Environment(AppModel.self) private var app
    init(_ text: String, own: String? = nil) { blocks = Rich.blocks(text); self.own = own }
    init(blocks: [Rich.Block], own: String? = nil) { self.blocks = blocks; self.own = own }

    var body: some View {
        VStack(alignment: .leading, spacing: 11) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { _, b in
                switch b {
                case .paragraph(let s): Text(app.rich(s, own: own))
                case .heading(let s): Text(app.rich(s, own: own)).fontWeight(.semibold).padding(.top, 6).accessibilityAddTraits(.isHeader)
                case .numbered(let l): items(l) { "\($0 + 1)." }
                case .bullets(let l): if l.count == 1 { items(l) { _ in nil } } else { items(l) { _ in "•" } }
                case .table(let rows): table(rows)
                }
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .tint(.ink)
    }
    private func items(_ l: [Rich.ListItem], _ mark: @escaping (Int) -> String?) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(l.enumerated()), id: \.offset) { n, i in
                HStack(alignment: .firstTextBaseline, spacing: 9) {
                    if let m = mark(n) { Text(m).fontWeight(.semibold).monospacedDigit().foregroundStyle(Color.muted).frame(minWidth: 20, alignment: .leading) }
                    VStack(alignment: .leading, spacing: 5) {
                        Text(app.rich(i.text, own: own))
                        ForEach(Array(i.sub.enumerated()), id: \.offset) { _, s in
                            HStack(alignment: .firstTextBaseline, spacing: 8) { Text("•").foregroundStyle(Color.muted); Text(app.rich(s, own: own)) }
                        }
                    }
                }
            }
        }
    }
    private func table(_ rows: [[String]]) -> some View {
        Grid(alignment: .topLeading, horizontalSpacing: 12, verticalSpacing: 9) {
            ForEach(Array(rows.enumerated()), id: \.offset) { n, r in
                if n > 0 { Divider().overlay(Color.line) }
                GridRow { ForEach(Array(r.enumerated()), id: \.offset) { _, c in Text(app.rich(c, own: own)).fontWeight(n == 0 ? .semibold : .regular).frame(maxWidth: .infinity, alignment: .leading) } }
            }
        }
        .font(.subheadline)
    }
}
