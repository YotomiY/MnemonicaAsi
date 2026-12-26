import SwiftUI

/// Everything about one entry, and everything that mentions it.
struct ItemView: View {
    let id: String
    @Environment(AppModel.self) private var app
    @State private var editing = false
    @State private var playing = false
    @State private var asking = false
    @State private var dropping = false

    var body: some View {
        if let item = app.library.lib.byId[id] { page(item) }
        else {
            ContentUnavailableView(app.t("This entry no longer exists.", "Esta entrada ya no existe."), systemImage: "questionmark.folder").felt()
        }
    }

    private func page(_ item: RepertoireItem) -> some View {
        let lib = app.library.lib, uses = lib.uses[id] ?? [], mentions = lib.mentions[id] ?? []
        let frames = Frames.make(item, app)
        let first = item.sections.filter { $0 != "ending" && $0 != "notes" && !item[$0].isEmpty }
        return ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header(item, playable: item.kind == .routine ? item.steps?.isEmpty == false : item.kind == .trick && frames.count > 1)
                if item.kind == .routine {
                    if !first.isEmpty {
                        Panel { ForEach(first, id: \.self) { k in VStack(alignment: .leading, spacing: 4) { Text(app.t(LibraryText.section(k))).font(.subheadline.weight(.semibold)).foregroundStyle(Color.muted); RichText(item[k], own: id) } } }
                    }
                    steps(item)
                } else { ForEach(first, id: \.self) { section(item, $0) } }
                ForEach(["ending", "notes"].filter { item.sections.contains($0) && !item[$0].isEmpty }, id: \.self) { section(item, $0) }
                if item.kind == .book { Panel(title: app.t("My notes", "Mis notas")) { BookNotes(book: item) } }
                if let c = item.contents, !c.isEmpty {
                    Panel(title: app.t("Contents", "Índice")) {
                        ForEach(Array(c.enumerated()), id: \.offset) { _, c in
                            NavigationLink(value: Place.read(id, sheet: c.sheet)) { Text(c.title).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect) }.buttonStyle(.plain)
                        }
                    }
                }
                if !mentions.isEmpty {
                    Panel(title: app.t("Referenced in", "Aparece en")) {
                        ForEach(Array(mentions.enumerated()), id: \.offset) { _, m in
                            HStack(alignment: .firstTextBaseline, spacing: 12) {
                                NavigationLink(value: Place.read(id, page: m.ref.page, label: m.ref.label)) {
                                    let at = app.refText(m.ref, short: true)
                                    Text(at.isEmpty ? app.t("whole book", "todo el libro") : at).underline(color: .muted).foregroundStyle(Color.muted).monospacedDigit()
                                }.frame(width: 112, alignment: .leading)
                                NavigationLink(value: Place.item(m.item.id)) { Text(m.item.name).fontWeight(.medium).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect) }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                if !uses.isEmpty {
                    Panel(title: item.kind == .author ? app.t("Works", "Obras") : app.t("Used in", "Se usa en")) {
                        VStack(spacing: 0) { ForEach(uses) { u in if u.id != uses.first?.id { Divider().overlay(Color.line) }; ItemRow(item: u, showKind: true) } }.padding(.vertical, -10)
                    }
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 28)
        }
        .felt()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) { Button(app.t("Edit", "Editar")) { editing = true } }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    if app.library.files.contains(id) {
                        Button { app.library.pick(for: id) } label: { Label(app.t("Replace PDF", "Cambiar PDF"), systemImage: "arrow.triangle.2.circlepath") }
                        Button { dropping = true } label: { Label(app.t("Remove PDF", "Quitar PDF"), systemImage: "doc.badge.minus") }
                    } else if app.sync.online.contains(id) {
                        Button { dropping = true } label: { Label(app.t("Remove PDF", "Quitar PDF"), systemImage: "doc.badge.minus") }
                    }
                    Button(role: .destructive) { asking = true } label: { Label(app.t("Delete", "Borrar"), systemImage: "trash") }
                } label: { Label(app.t("More", "Más"), systemImage: "ellipsis") }
            }
        }
        .sheet(isPresented: $editing) { ItemEditor(item: item).environment(app) }
        .fullScreenCover(isPresented: $playing) { PlayerView(title: item.name, frames: frames, timed: item.kind == .routine).environment(app) }
        .confirmationDialog(app.t("Delete “\(item.name)”?", "¿Borrar «\(item.name)»?"), isPresented: $asking, titleVisibility: .visible) {
            Button(app.t("Delete", "Borrar"), role: .destructive) { app.attempt { try app.library.remove(item) } }
        } message: {
            Text([item.kind == .book ? app.t("Its PDF is deleted from this app too.", "También se borra su PDF de esta app.") : nil,
                  app.sync.who != nil ? app.t("It is deleted on the website too.", "También se borra en la web.") : nil,
                  uses.count + mentions.count > 0 ? app.t("\(uses.count + mentions.count) other entries mention it.", "Otras \(uses.count + mentions.count) entradas lo mencionan.") : nil,
                  app.t("This can't be undone.", "No se puede deshacer.")].compactMap { $0 }.joined(separator: " "))
        }
        .confirmationDialog(app.t("Remove the PDF from this app? The entry and its notes stay.", "¿Quitar el PDF de esta app? La entrada y sus notas se quedan."), isPresented: $dropping, titleVisibility: .visible) {
            if app.sync.online.contains(id) {
                if app.library.files.contains(id) {
                    Button(app.t("Only from this iPhone", "Solo de este iPhone")) { app.attempt { try app.library.detach(id); app.sync.skip(id) } }
                }
                Button(app.t("From this iPhone and the website", "De este iPhone y de la web"), role: .destructive) {
                    Task {
                        do { try await app.sync.removeOnline(id); if app.library.files.contains(id) { app.attempt { try app.library.detach(id) } } }
                        catch { app.alert = (error as? CloudError).map { app.t($0.message) } ?? error.localizedDescription }
                    }
                }
            } else {
                Button(app.t("Remove PDF", "Quitar PDF"), role: .destructive) { app.attempt { try app.library.detach(id) } }
            }
        }
    }

    private func section(_ item: RepertoireItem, _ k: String) -> some View {
        Panel(title: app.t(LibraryText.section(k))) { RichText(item[k], own: id) }
    }

    @ViewBuilder private func header(_ item: RepertoireItem, playable: Bool) -> some View {
        let minutes = app.library.lib.minutes(item)
        let facts = [app.t(LibraryText.one(item.kind)), minutes > 0 ? "\(minutes) min" : nil, item.level.map { app.t(LibraryText.level($0)) },
                     item.deck.map { app.t("Deck: ", "Baraja: ") + $0 }, item.code.map { app.t("Code: ", "Código: ") + $0 }, item.publisher, item.year,
                     item.pages.map { app.t("\($0) PDF pages", "\($0) páginas en el PDF") }].compactMap { $0 } + (item.tags ?? [])
        HStack(alignment: .top, spacing: 16) {
            if item.kind == .book { BookCover(book: item).frame(width: 104) }
            VStack(alignment: .leading, spacing: 8) {
                Text(item.name).font(.system(.largeTitle, design: .serif, weight: .semibold)).minimumScaleFactor(0.6).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                Text(facts.joined(separator: " · ")).font(.subheadline).foregroundStyle(Color.muted)
                if let a = item.authors, !a.isEmpty { Text(links(app.t("By ", "De "), a.map { (app.library.lib.byId[$0]?.name ?? "?", LibraryModel.url(.item($0))) })) }
                if let r = item.refs, !r.isEmpty { Text(links(app.t("From ", "De "), r.map { (app.refText($0), LibraryModel.url(.read($0.book, page: $0.page, label: $0.label))) })) }
                if let u = item.link { Text(links("", [(item.kind == .book ? app.t("See it online", "Ver en internet") : u.host() ?? "?", u)])) }
            }
            .tint(.ink)
        }
        .padding(.top, 4)
        let states = LibraryText.statuses(item.kind)
        if !states.isEmpty {
            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    ForEach(states, id: \.self) { s in
                        let on = item.status == s
                        Button { withAnimation(.snappy) { _ = app.attempt { var i = item; i.status = on ? nil : s; try app.library.save(i) } } } label: {
                            Text(app.t(LibraryText.status(s))).font(.subheadline.weight(.semibold)).foregroundStyle(on ? Color.accentInk : .ink).padding(.horizontal, 14).frame(minHeight: 40)
                                .glassEffect(on ? .regular.tint(.accent).interactive() : .regular.interactive(), in: .capsule)
                        }
                        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            }
        }
        if item.kind == .book {
            if app.library.files.contains(id) || app.sync.online.contains(id) {
                Button { app.library.path.append(.read(id)) } label: { PrimaryLabel(text: app.t("Read", "Leer"), icon: "book.fill") }.primaryGlass().accessibilityIdentifier("read")
            } else {
                Button { app.library.pick(for: id) } label: { PrimaryLabel(text: app.t("Add its PDF", "Añadir su PDF"), icon: "square.and.arrow.down") }.primaryGlass()
            }
        }
        if playable {
            Button { playing = true } label: { PrimaryLabel(text: item.kind == .routine ? app.t("Rehearse with a timer", "Ensayar con cronómetro") : app.t("One step at a time", "Paso a paso"), icon: item.kind == .routine ? "timer" : "play.fill") }
                .primaryGlass().accessibilityIdentifier("play")
        }
    }
    private func links(_ before: String, _ l: [(String, URL)]) -> AttributedString {
        var out = AttributedString(before)
        for (n, x) in l.enumerated() {
            if n > 0 { out += AttributedString("; ") }
            var a = AttributedString(x.0); a.link = x.1
            a.swiftUI.underlineStyle = Text.LineStyle(pattern: .solid, color: .muted)
            out += a
        }
        return out
    }

    private func steps(_ item: RepertoireItem) -> some View {
        Panel(title: app.t("The tricks", "Los juegos")) {
            let steps = item.steps ?? []
            if steps.isEmpty { Text(app.t("Edit the routine to add its tricks.", "Edita la rutina para añadir sus juegos.")).foregroundStyle(Color.muted) }
            ForEach(Array(steps.enumerated()), id: \.offset) { n, s in
                let trick = app.library.lib.byId[s.trick]
                NavigationLink(value: Place.item(s.trick)) {
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        VStack(spacing: 0) {
                            Text(trick?.minutes.map(String.init) ?? "–").font(.system(.title2, design: .serif, weight: .semibold))
                            Text("min").font(.caption2).foregroundStyle(Color.muted)
                        }.frame(width: 34)
                        VStack(alignment: .leading, spacing: 2) {
                            if let act = s.act { Text(act).font(.footnote).foregroundStyle(Color.muted) }
                            Text(trick?.name ?? app.t("Deleted trick", "Juego borrado")).font(.headline)
                            if let e = trick?.summary, !e.isEmpty { Text(e).font(.subheadline).foregroundStyle(Color.muted) }
                        }
                    }
                    .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
                }
                .buttonStyle(.plain).disabled(trick == nil)
                if let l = s.link, n < steps.count - 1 {
                    RichText(l, own: id).font(.subheadline).padding(.leading, 14)
                        .overlay(alignment: .leading) { Rectangle().fill(Color.line).frame(width: 2) }.padding(.leading, 45)
                }
            }
        }
    }
}

/// Notes on a book. In the reader, `pages` limits them to the open page and new ones land there.
struct BookNotes: View {
    let book: RepertoireItem
    var pages: [Int]?
    @Environment(AppModel.self) private var app
    @State private var text = ""
    @State private var page: Int?
    @State private var erasing: String?

    var body: some View {
        let marks = (book.marks ?? []).filter { m in pages.map { p in m.page.map(p.contains) ?? false } ?? true }.sorted { ($0.page ?? 0) < ($1.page ?? 0) }
        VStack(alignment: .leading, spacing: 14) {
            ForEach(marks) { m in
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 4) {
                        if pages == nil, let p = m.page {
                            NavigationLink(value: Place.read(book.id, page: p)) { Text(app.t("Page \(p)", "Página \(p)")).font(.subheadline).underline(color: .muted).foregroundStyle(Color.muted) }.buttonStyle(.plain)
                        }
                        RichText(m.text, own: book.id)
                    }
                    Button { erasing = m.id } label: { Image(systemName: "trash").foregroundStyle(Color.muted).frame(width: 44, height: 32) }
                        .buttonStyle(.plain).accessibilityLabel(app.t("Delete note", "Borrar nota"))
                }
                Divider().overlay(Color.line)
            }
            TextField(app.t("New note", "Nueva nota"), text: $text, axis: .vertical).lineLimit(2...8).accessibilityIdentifier("new-note")
            HStack {
                if pages == nil {
                    TextField(app.t("Page (optional)", "Página (opcional)"), text: digits($page)).keyboardType(.numberPad).frame(maxWidth: 170)
                }
                Spacer()
                Button(app.t("Add note", "Añadir nota")) { add() }.buttonStyle(.glass).disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty).accessibilityIdentifier("add-note")
            }
        }
        .confirmationDialog(app.t("Delete this note?", "¿Borrar esta nota?"), isPresented: Binding { erasing != nil } set: { if !$0 { erasing = nil } }, titleVisibility: .visible) {
            Button(app.t("Delete note", "Borrar nota"), role: .destructive) { [erasing] in change { $0.removeAll { $0.id == erasing } } }
        }
    }
    private func add() {
        let note = RepertoireItem.BookNote(page: pages.map { $0.first } ?? page, text: text.trimmingCharacters(in: .whitespacesAndNewlines))
        if change({ $0.append(note) }) { text = ""; page = nil }
    }
    @discardableResult private func change(_ edit: (inout [RepertoireItem.BookNote]) -> Void) -> Bool {
        app.attempt {
            guard var b = app.library.lib.byId[book.id] else { return }
            var m = b.marks ?? []
            edit(&m)
            b.marks = m.isEmpty ? nil : m
            try app.library.save(b)
        }
    }
}

/// A number typed as text; empty means none.
func digits(_ v: Binding<Int?>) -> Binding<String> {
    Binding { v.wrappedValue.map(String.init) ?? "" } set: { v.wrappedValue = Int($0.filter { $0.isASCII && $0.isNumber }.prefix(4)) }
}

// MARK: One thing at a time

struct Frames {
    struct Frame { var caption: String; var title: String?; var blocks: [Rich.Block]; var then: String?; var plan: String? }

    @MainActor static func make(_ item: RepertoireItem, _ app: AppModel) -> [Frame] {
        if item.kind != .routine {
            return Rich.slides(item["method"]).map { s in
                Frame(caption: [s.part, s.step.map { app.t("Step \($0) of \(s.of!)", "Paso \($0) de \(s.of!)") }].compactMap { $0 }.joined(separator: ". "), blocks: [s.block])
            }
        }
        let lib = app.library.lib, steps = (item.steps ?? []).map { ($0, lib.byId[$0.trick]) }
        let total = steps.reduce(0) { $0 + ($1.1?.minutes ?? 0) }
        func by(_ m: Int) -> String? { m > 0 ? app.t("Finish by \(m):00", "Termina en \(m):00") : nil }
        var out: [Frame] = [], m = 0
        let open = item["open"], say = open.isEmpty ? item["story"] : open
        if !say.isEmpty {
            out.append(Frame(caption: open.isEmpty ? app.t("The story", "La historia") : app.t("Your first words", "Tus primeras palabras"), blocks: Rich.blocks(say),
                             plan: total > 0 ? app.t("\(total) minutes in all", "\(total) minutos en total") : nil))
        }
        for (n, s) in steps.enumerated() {
            m += s.1?.minutes ?? 0
            out.append(Frame(caption: app.t("Trick \(n + 1) of \(steps.count)", "Juego \(n + 1) de \(steps.count)") + (s.1?.minutes.map { ", \($0) min" } ?? ""),
                             title: s.1?.name ?? "?", blocks: Rich.blocks(s.1?["effect"] ?? ""), then: n < steps.count - 1 ? s.0.link : nil, plan: by(m)))
        }
        if !item["ending"].isEmpty { out.append(Frame(caption: app.t("Ending", "Final"), blocks: Rich.blocks(item["ending"]), plan: by(m))) }
        return out
    }
}

/// Large enough to read with cards in your hands. Routines run against a clock.
struct PlayerView: View {
    let title: String, frames: [Frames.Frame], timed: Bool
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var at = 0
    @State private var before: TimeInterval = 0
    @State private var since: Date?

    var body: some View {
        let f = frames[min(at, frames.count - 1)], last = at >= frames.count - 1
        VStack(spacing: 0) {
            HStack(spacing: 14) {
                Text(title).font(.headline).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                if timed {
                    TimelineView(.periodic(from: .now, by: 0.5)) { c in
                        let s = Int(before + (since.map { max(0, c.date.timeIntervalSince($0)) } ?? 0))
                        Text(String(format: "%d:%02d", s / 60, s % 60)).font(.title3.weight(.semibold)).monospacedDigit()
                    }
                    Button { if let s = since { before += Date.now.timeIntervalSince(s); since = nil } else { since = .now } } label: {
                        Image(systemName: since == nil ? "play.fill" : "pause.fill").frame(width: 30, height: 30)
                    }
                    .buttonStyle(.glass).accessibilityLabel(since == nil ? app.t("Start the clock", "Iniciar el cronómetro") : app.t("Pause", "Pausa"))
                }
                Button { dismiss() } label: { Image(systemName: "xmark").frame(width: 30, height: 30) }.buttonStyle(.glass).accessibilityLabel(app.t("Close", "Cerrar")).accessibilityIdentifier("close-player")
            }
            .padding(.horizontal, 18).padding(.vertical, 10)
            ProgressView(value: Double(at + 1), total: Double(frames.count)).tint(.accent).padding(.horizontal, 18)
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(f.caption).font(.headline).foregroundStyle(Color.muted)
                    if let t = f.title { Text(t).font(.display(34)) }
                    RichText(blocks: f.blocks).font(.title2)
                    if let t = f.then { RichText(t).font(.title3).foregroundStyle(Color.muted) }
                }
                .padding(22).frame(maxWidth: 700).frame(maxWidth: .infinity)
            }
            .id(at).transition(.opacity)
            HStack {
                Button(app.t("Back", "Atrás")) { withAnimation(.snappy) { at -= 1 } }.buttonStyle(.glass).controlSize(.large).disabled(at == 0)
                Text(f.plan ?? "").font(.subheadline).foregroundStyle(Color.muted).frame(maxWidth: .infinity)
                Button { if last { dismiss() } else { withAnimation(.snappy) { at += 1 } } } label: {
                    Text(last ? app.t("Finish", "Terminar") : app.t("Next", "Siguiente")).foregroundStyle(Color.accentInk)
                }
                .primaryGlass().accessibilityIdentifier("next-step")
            }
            .padding(.horizontal, 18).padding(.vertical, 12)
        }
        .foregroundStyle(Color.ink)
        .background { Felt(animated: false) }
        .environment(\.openURL, OpenURLAction { url in
            guard app.library.open(url) else { return .systemAction }
            dismiss()
            return .handled
        })
        .modifier(Look(app: app, reduceMotion: reduceMotion))
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
}
