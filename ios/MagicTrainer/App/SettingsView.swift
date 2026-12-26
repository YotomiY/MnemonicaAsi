import SwiftUI
import UniformTypeIdentifiers

struct SettingsView: View {
    @Environment(AppModel.self) private var app
    @State private var importing = false
    @State private var confirm = false

    private var syncState: String {
        if app.sync.who == nil { return app.t("Off", "No") }
        return app.sync.stuck ? app.t("Problem", "Problema") : app.t("On", "Sí")
    }

    var body: some View {
        @Bindable var app = app
        NavigationStack {
            Form {
                Section {
                    Button { app.sync.opened = true } label: {
                        HStack {
                            Label(app.t("Sync with the website", "Sincronizar con la web"), systemImage: "arrow.triangle.2.circlepath").foregroundStyle(Color.ink)
                            Spacer()
                            Text(syncState).foregroundStyle(app.sync.stuck ? Color.bad : Color.muted)
                            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.muted).accessibilityHidden(true)
                        }
                    }
                    .accessibilityIdentifier("sync")
                }
                Section {
                    LabeledContent(app.t("Name", "Nombre")) { TextField(app.t("Optional", "Opcional"), text: $app.settings.name).multilineTextAlignment(.trailing) }
                    Picker(app.t("Language", "Idioma"), selection: $app.settings.lang) { Text("English").tag(Lang.en); Text("Español").tag(Lang.es) }
                    Picker(app.t("Appearance", "Aspecto"), selection: $app.settings.theme) {
                        Text(app.t("Dark", "Oscuro")).tag(Theme.dark); Text(app.t("Light", "Claro")).tag(Theme.light); Text(app.t("Like iOS", "Como iOS")).tag(Theme.system)
                    }
                }
                Section(app.t("Training", "Entrenamiento")) {
                    Toggle(app.t("Show the timer", "Mostrar el cronómetro"), isOn: $app.settings.timer)
                    Toggle(app.t("Show results while training", "Mostrar resultados al entrenar"), isOn: $app.settings.showStats)
                    Toggle(app.t("Continue automatically", "Continuar automáticamente"), isOn: $app.settings.autoAdvance)
                    Toggle(app.t("Answer as soon as a card is chosen", "Responder al elegir la carta"), isOn: $app.settings.autoSubmit)
                }
                Section {
                    Toggle(app.t("Sounds", "Sonidos"), isOn: $app.settings.sound)
                    Toggle(app.t("Vibration", "Vibración"), isOn: $app.settings.haptics)
                    Toggle(app.t("Animations", "Animaciones"), isOn: $app.settings.animations)
                }
                Section {
                    ForEach(ModuleID.trainers, id: \.self) { m in
                        Count(label: app.t(Labels.module(m)), value: Binding { app.settings.goals[m.rawValue] ?? 0 } set: { app.settings.goals[m.rawValue] = $0 },
                              range: 0...500, zero: app.t("No goal", "Sin objetivo"))
                    }
                } header: { Text(app.t("Daily goals", "Objetivos diarios")) } footer: { Text(app.t("Exercises per day.", "Ejercicios al día.")) }
                Section(app.t("Cards and rules", "Cartas y reglas")) {
                    NavigationLink { StackEditor() } label: { LabeledContent(app.t("Stack order", "Orden de la baraja"), value: app.stack == .mnemonica ? "Mnemonica" : app.t("Your own", "Propio")) }
                    NavigationLink { BacksEditor() } label: { LabeledContent(app.t("Marked cards in use", "Cartas marcadas en uso"), value: "\(55 - app.disabled.count) / 55") }
                    NavigationLink { AcaanEditor() } label: { LabeledContent(app.t("ACAAN rules", "Reglas del ACAAN"), value: app.config.acaan == .book ? app.t("From the book", "Del libro") : app.t("Your own", "Propias")) }
                        .accessibilityIdentifier("acaan-rules")
                }
                Section {
                    if !app.sessions.isEmpty {
                        ShareLink(item: HistoryFile(sessions: app.sessions, csv: false), preview: SharePreview("card-magic-history.json")) { Label(app.t("Export history (backup)", "Exportar historial (copia)"), systemImage: "square.and.arrow.up") }
                        ShareLink(item: HistoryFile(sessions: app.sessions, csv: true), preview: SharePreview("card-magic-history.csv")) { Label(app.t("Export as spreadsheet (CSV)", "Exportar como hoja de cálculo (CSV)"), systemImage: "tablecells") }
                    }
                    Button { importing = true } label: { Label(app.t("Import history", "Importar historial"), systemImage: "square.and.arrow.down") }
                    if !app.sessions.isEmpty { Button(role: .destructive) { confirm = true } label: { Label(app.t("Delete history", "Borrar historial"), systemImage: "trash").foregroundStyle(Color.bad) } }
                } header: { Text(app.t("Your data", "Tus datos")) } footer: {
                    Text(app.t("Without sync, everything stays on this iPhone and deleting the app deletes it, so export a backup first. Files from the web app can be imported too. The library has its own file: Library → ⋯ → Export library.",
                               "Sin sincronización, todo se queda en este iPhone y se borra con la app, así que exporta antes una copia. También se pueden importar los archivos de la web. La biblioteca tiene su propio archivo: Biblioteca → ⋯ → Exportar biblioteca."))
                }
            }
            .felt()
            .tint(.good)
            .navigationTitle(app.t("Settings", "Ajustes"))
            .navigationDestination(isPresented: Bindable(app.sync).opened) { SyncView() }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { r in
                do {
                    let url = try r.get(), open = url.startAccessingSecurityScopedResource()
                    defer { if open { url.stopAccessingSecurityScopedResource() } }
                    let n = try app.importHistory(Data(contentsOf: url))
                    app.alert = app.t("\(n) sessions added.", "\(n) sesiones añadidas.")
                } catch { app.alert = app.t("This file is not an exported history.", "Este archivo no es un historial exportado.") }
            }
            .confirmationDialog(app.t("Delete all \(app.sessions.count) sessions? This can't be undone.", "¿Borrar las \(app.sessions.count) sesiones? No se puede deshacer."), isPresented: $confirm, titleVisibility: .visible) {
                Button(app.t("Delete history", "Borrar historial"), role: .destructive) { app.delete(Set(app.sessions.map(\.id))) }
            }
        }
    }
}

/// Written only when it is shared.
struct HistoryFile: Transferable {
    let sessions: [TrainingSession], csv: Bool
    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .json) { try $0.write() }.exportingCondition { !$0.csv }
        FileRepresentation(exportedContentType: .commaSeparatedText) { try $0.write() }.exportingCondition { $0.csv }
    }
    private func write() throws -> SentTransferredFile {
        let url = FileManager.default.temporaryDirectory.appending(path: "card-magic-history." + (csv ? "csv" : "json"))
        try (csv ? Data(("\u{FEFF}" + Transfer.csv(sessions)).utf8) : Transfer.encoder.encode(sessions)).write(to: url, options: .atomic)
        return SentTransferredFile(url)
    }
}

private struct StackEditor: View {
    @Environment(AppModel.self) private var app
    @State private var text = ""
    @State private var from: Int?
    var body: some View {
        Form {
            Section {
                ForEach(1...52, id: \.self) { p in
                    Button {
                        withAnimation(.snappy) {
                            if let f = from { app.config.stack.swapAt(f - 1, p - 1); from = nil } else { from = p }
                        }
                    } label: {
                        HStack {
                            Text(String(p)).foregroundStyle(Color.muted).frame(width: 34, alignment: .leading)
                            Text(Card.label(app.stack.card(at: p))).font(.headline)
                            Spacer()
                            if from == p { Text(app.t("Swap with…", "Cambiar por…")).foregroundStyle(Color.muted) }
                        }
                        .monospacedDigit().contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
            } footer: { Text(app.t("Tap two cards to swap them.", "Toca dos cartas para intercambiarlas.")) }
            Section(app.t("Paste an order", "Pegar un orden")) {
                TextField("4C 2H 7D 3C…", text: $text, axis: .vertical).lineLimit(3...6).autocorrectionDisabled().textInputAutocapitalization(.characters)
                Button(app.t("Use this order", "Usar este orden")) {
                    if let s = Stack.parse(text) { app.config.stack = s.cards; text = "" }
                    else { app.alert = app.t("The order must contain each of the 52 cards exactly once.", "El orden debe tener cada una de las 52 cartas una sola vez.") }
                }
                .disabled(text.isEmpty)
            }
        }
        .felt()
        .navigationTitle(app.t("Stack order", "Orden de la baraja"))
        .toolbar { if app.stack != .mnemonica { Button("Mnemonica") { withAnimation { app.config.stack = Stack.mnemonica.cards } } } }
    }
}

private struct BacksEditor: View {
    @Environment(AppModel.self) private var app
    var body: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 74), spacing: 10)], spacing: 14) {
                ForEach(Card.standard + Card.specials, id: \.self) { c in
                    let off = app.disabled.contains(c)
                    Button { withAnimation(.snappy) { if off { app.config.disabledCards.removeAll { $0 == c } } else { app.config.disabledCards.append(c) } } } label: {
                        VStack(spacing: 5) {
                            Thumb(code: c).opacity(off ? 0.25 : 1)
                            Label(Card.label(c, app.lang), systemImage: off ? "circle" : "checkmark.circle.fill").font(.footnote.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
                        }
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(off ? [] : .isSelected)
                }
            }
            .padding(16)
        }
        .felt()
        .navigationTitle(app.t("Marked cards", "Cartas marcadas"))
    }
}
/// Small decode, so scrolling 55 photos stays smooth.
private struct Thumb: View {
    let code: String
    @State private var image: UIImage?
    var body: some View {
        Group { if let image { Image(uiImage: image).resizable() } else { Color.panel } }
            .aspectRatio(1 / 1.4, contentMode: .fit).clipShape(.rect(cornerRadius: 5))
            .task { if image == nil { image = await Backs.image(code)?.byPreparingThumbnail(ofSize: CGSize(width: 240, height: 336)) } }
    }
}
