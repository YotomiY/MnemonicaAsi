import PDFKit
import SwiftUI

/// Opens a book at a printed page, a chapter or a sheet.
struct ReaderView: View {
    let id: String
    var page: Int?, label: String?, sheet: Int?
    @Environment(AppModel.self) private var app
    @State private var pdf: PDFDocument?
    @State private var failed = false
    @State private var trouble: Phrase?
    @State private var tries = 0
    @State private var reader = Reader()
    @State private var panel = false
    @State private var jumping = false
    @State private var number: Int?

    private var ref: RepertoireItem.Ref { .init(book: id, page: page, label: label) }

    var body: some View {
        let book = app.library.lib.byId[id], here = app.library.files.contains(id)
        Group {
            if let book, here, let pdf { open(book, pdf) }
            else if book != nil && !here && app.sync.online.contains(id) {
                VStack(spacing: 14) {
                    if let trouble {
                        Text(app.t(trouble)).foregroundStyle(Color.muted).multilineTextAlignment(.center)
                        Button { tries += 1 } label: { PrimaryLabel(text: app.t("Try again", "Reintentar"), icon: "arrow.clockwise") }.primaryGlass()
                    } else { ProgressView(); Text(app.t("Downloading the book…", "Descargando el libro…")).foregroundStyle(Color.muted) }
                }
                .padding(28).frame(maxWidth: .infinity, maxHeight: .infinity).felt()
                .task(id: tries) {
                    trouble = nil
                    do { try await app.sync.fetch(id) }
                    catch { if !Task.isCancelled { trouble = (error as? CloudError)?.message ?? Phrase(error.localizedDescription, error.localizedDescription) } }
                }
            }
            else if book != nil && here && !failed { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity).felt() }
            else {
                VStack(spacing: 14) {
                    Text(app.refText(ref)).font(.system(.title2, design: .serif, weight: .semibold)).multilineTextAlignment(.center)
                    if book != nil {
                        Text(failed ? app.t("The PDF could not be opened. Choose it again.", "No se pudo abrir el PDF. Elígelo de nuevo.")
                             : app.t("Add the PDF of this book once, and this link will open it at the right place.", "Añade una vez el PDF de este libro y este enlace lo abrirá en el sitio exacto."))
                            .foregroundStyle(Color.muted).multilineTextAlignment(.center)
                        Button { app.library.pick(for: id) } label: { PrimaryLabel(text: app.t("Choose the PDF", "Elegir el PDF"), icon: "square.and.arrow.down") }.primaryGlass()
                    }
                }
                .padding(28).frame(maxWidth: 460).frame(maxWidth: .infinity, maxHeight: .infinity).felt()
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task(id: here ? app.library.pdf(id).path + String(book?.pages ?? 0) : "") {
            guard here, let book else { return }
            let url = app.library.pdf(id)
            let doc = await Task.detached { Box(PDFDocument(url: url)) }.value.pdf
            guard let doc, !doc.isLocked else { failed = true; return }
            failed = false
            reader.start = min(doc.pageCount, max(1, sheet ?? Pages.sheet(book, page: page, label: label) ?? 1))
            reader.sheet = reader.start
            pdf = doc
        }
    }
    private struct Box: @unchecked Sendable { let pdf: PDFDocument?; init(_ p: PDFDocument?) { pdf = p } }

    private func open(_ book: RepertoireItem, _ pdf: PDFDocument) -> some View {
        let printed = Pages.printed(book, sheet: reader.sheet), known = book.offset != nil
        let title = printed.isEmpty ? "PDF \(reader.sheet)" : printed.map(String.init).joined(separator: "–")
        let lost = sheet == nil && (page != nil || label != nil) && Pages.sheet(book, page: page, label: label) == nil
        return PDFPages(pdf: pdf, reader: reader)
            .ignoresSafeArea(edges: .bottom)
            .background(Color.felt0)
            .safeAreaInset(edge: .top) {
                if lost {
                    Text(app.t("This link goes to \(app.refText(ref, short: true)), but the app doesn't know yet where that is in this PDF. ", "Este enlace va a \(app.refText(ref, short: true)), pero la app aún no sabe dónde está en este PDF. ")
                         + (label != nil ? app.t("Add the chapter in Edit.", "Añade el capítulo en Editar.") : app.t("Go to any page with a printed number and type it in the notes panel below.", "Ve a una página con número impreso y escríbelo en el panel de notas de abajo.")))
                        .font(.subheadline).padding(14).glassEffect(in: .rect(cornerRadius: 18)).padding(.horizontal, 12)
                }
            }
            .navigationTitle(book.name)
            .toolbarVisibility(.hidden, for: .tabBar)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button { reader.find() } label: { Label(app.t("Find in the book", "Buscar en el libro"), systemImage: "magnifyingglass") } }
                ToolbarItemGroup(placement: .bottomBar) {
                    Button { reader.go(reader.sheet - 1) } label: { Label(app.t("Previous page", "Página anterior"), systemImage: "chevron.left") }.disabled(reader.sheet <= 1)
                    Button { number = nil; jumping = true } label: { Text(printed.isEmpty ? title : app.t("Page \(title)", "Página \(title)")).monospacedDigit().padding(.horizontal, 6) }.accessibilityIdentifier("page-button")
                    Button { reader.go(reader.sheet + 1) } label: { Label(app.t("Next page", "Página siguiente"), systemImage: "chevron.right") }.disabled(reader.sheet >= pdf.pageCount)
                }
                ToolbarSpacer(.flexible, placement: .bottomBar)
                ToolbarItem(placement: .bottomBar) {
                    Button { panel = true } label: { Label(app.t("Notes and links", "Notas y enlaces"), systemImage: "square.and.pencil") }.accessibilityIdentifier("page-panel")
                }
            }
            .alert(app.t("Go to page", "Ir a la página"), isPresented: $jumping) {
                TextField(known ? app.t("Printed number", "Número impreso") : app.t("Page of the PDF", "Página del PDF"), text: digits($number)).keyboardType(.numberPad)
                Button(app.t("Go", "Ir")) { if let n = number { reader.go(known ? Pages.sheet(book, page: n) ?? n : n) } }
                Button(app.t("Cancel", "Cancelar"), role: .cancel) {}
            } message: { Text(app.t("\(reader.sheet) of \(pdf.pageCount) in the PDF", "\(reader.sheet) de \(pdf.pageCount) en el PDF")) }
            .sheet(isPresented: $panel) { PagePanel(id: id, reader: reader).environment(app) }
    }
}

/// The page on screen, and a way to turn it.
@MainActor @Observable
final class Reader {
    var sheet = 1
    @ObservationIgnored var start = 1
    @ObservationIgnored weak var view: PDFView?
    func go(_ n: Int) {
        guard let view, let pdf = view.document, let page = pdf.page(at: min(max(n, 1), pdf.pageCount) - 1) else { return }
        view.go(to: page)
        sheet = min(max(n, 1), pdf.pageCount)
    }
    func find() { view?.findInteraction.presentFindNavigator(showingReplace: false) }
}

private struct PDFPages: UIViewRepresentable {
    let pdf: PDFDocument, reader: Reader

    func makeUIView(context: Context) -> Pager {
        let v = Pager()
        v.displayMode = .singlePage
        v.displayDirection = .horizontal
        v.usePageViewController(true)
        v.backgroundColor = .clear
        v.isFindInteractionEnabled = true
        v.start = reader.start
        v.document = pdf
        v.autoScales = true
        reader.view = v
        NotificationCenter.default.addObserver(context.coordinator, selector: #selector(Watcher.turned), name: .PDFViewPageChanged, object: v)
        return v
    }
    func updateUIView(_ v: Pager, context: Context) {
        if v.document !== pdf { v.start = reader.start; v.document = pdf; v.autoScales = true; v.setNeedsLayout() }
    }
    static func dismantleUIView(_ v: Pager, coordinator: Watcher) { NotificationCenter.default.removeObserver(coordinator) }
    func makeCoordinator() -> Watcher { Watcher(reader) }

    /// Goes to the first page once it has a size; before that PDFKit ignores it.
    final class Pager: PDFView {
        var start: Int?
        override func layoutSubviews() {
            super.layoutSubviews()
            guard let n = start, bounds.width > 0, let page = document?.page(at: n - 1) else { return }
            start = nil
            DispatchQueue.main.async { self.go(to: page) }
        }
    }
    @MainActor final class Watcher: NSObject {
        let reader: Reader
        init(_ r: Reader) { reader = r }
        @objc func turned(_ n: Notification) {
            // Until the first page is reached, the view still reports page 1.
            guard let v = n.object as? Pager, v.start == nil, let page = v.currentPage, let i = v.document?.index(for: page), i != NSNotFound, reader.sheet != i + 1 else { return }
            reader.sheet = i + 1
        }
    }
}

/// What belongs to the open page: notes, links, its number, and the chapters.
private struct PagePanel: View {
    let id: String, reader: Reader
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var kind = RepertoireItem.Kind.trick
    @State private var fix: Int?
    @State private var writing: RepertoireItem?

    var body: some View {
        if let book = app.library.lib.byId[id] {
            let printed = Pages.printed(book, sheet: reader.sheet)
            NavigationStack {
                Form {
                    if let page = printed.first {
                        Section(app.t("Notes on this page", "Notas de esta página")) { BookNotes(book: book, pages: printed) }
                        linked(book, printed, page)
                    }
                    Section {
                        TextField(app.t("Number printed here", "Número impreso aquí"), text: digits($fix)).keyboardType(.numberPad).accessibilityIdentifier("printed-number")
                        Button(app.t("Use it", "Usar")) { align(1) }.disabled((fix ?? 0) < 1)
                        Button(app.t("Use it, two book pages per sheet", "Usar, dos páginas del libro por hoja")) { align(2) }.disabled((fix ?? 0) < 1)
                    } header: { Text(app.t("Page numbers", "Numeración")) } footer: {
                        Text(book.offset != nil ? app.t("If the number shown doesn't match the one printed on this page, type the printed one.", "Si el número que se muestra no coincide con el impreso en esta página, escribe el impreso.")
                             : app.t("Type the number printed on this page, and every reference to this book will open the right one.", "Escribe el número impreso en esta página y todas las referencias a este libro abrirán la correcta."))
                    }
                    if let c = book.contents, !c.isEmpty {
                        Section(app.t("Contents", "Índice")) {
                            ForEach(Array(c.enumerated()), id: \.offset) { _, c in Button { reader.go(c.sheet); dismiss() } label: { Text(c.title).foregroundStyle(Color.ink) } }
                        }
                    }
                }
                .felt().tint(.good)
                .navigationTitle(printed.isEmpty ? app.t("Page \(reader.sheet) of the PDF", "Página \(reader.sheet) del PDF") : app.t("Page ", "Página ") + printed.map(String.init).joined(separator: "–"))
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button(app.t("Done", "Listo")) { dismiss() } } }
            }
            .environment(\.openURL, OpenURLAction { url in
                guard app.library.open(url) else { return .systemAction }
                dismiss()
                return .handled
            })
            .sheet(item: $writing) { ItemEditor(item: $0, isNew: true).environment(app) }
            .presentationDetents([.medium, .large])
            .modifier(Look(app: app, reduceMotion: reduceMotion))
        }
    }

    private func linked(_ book: RepertoireItem, _ printed: [Int], _ page: Int) -> some View {
        let here = (app.library.lib.mentions[id] ?? []).filter { m in m.ref.page.map { p in printed.contains { $0 == p || (m.ref.to.map { to in p < to } == true && $0 > p && $0 <= m.ref.to!) } } ?? false }
        return Section {
            ForEach(Array(here.enumerated()), id: \.offset) { _, m in
                Button { app.library.path.append(.item(m.item.id)); dismiss() } label: {
                    LabeledContent { Text(app.t(LibraryText.one(m.item.kind))) } label: { Text(m.item.name).foregroundStyle(Color.ink) }
                }
            }
            Picker(app.t("Link this page to", "Enlazar esta página a"), selection: $kind) { ForEach([RepertoireItem.Kind.trick, .routine, .move, .note], id: \.self) { Text(app.t(LibraryText.one($0))).tag($0) } }
            NameAdder(kind: kind, label: app.t("Name, new or known", "Nombre, nuevo o conocido"), button: app.t("Link", "Enlazar")) { name in
                var i = app.library.lib.items.first { $0.kind == kind && Rich.fold($0.name) == Rich.fold(name) } ?? RepertoireItem(kind: kind, name: name)
                guard i.refs?.contains(where: { $0.book == id && $0.page == page }) != true else { return }
                i.refs = (i.refs ?? []) + [.init(book: id, page: page)]
                app.attempt { try app.library.save(i) }
            }
            .id(kind)
            Button(app.t("Write a full entry from this page", "Escribir una entrada completa desde esta página")) { writing = RepertoireItem(kind: kind, refs: [.init(book: id, page: page)]) }
        } header: { Text(app.t("Linked to this page", "Enlazado a esta página")) }
    }
    private func align(_ per: Int) {
        guard let n = fix, var b = app.library.lib.byId[id] else { return }
        b.offset = Pages.offset(sheet: reader.sheet, printed: n, perSheet: per)
        b.perSheet = per == 2 ? 2 : nil
        if app.attempt({ try app.library.save(b) }) { fix = nil }
    }
}
