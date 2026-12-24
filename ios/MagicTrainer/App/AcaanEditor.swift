import SwiftUI

/// Where the owner of the instructions enters them. Nothing about the method is built in.
struct AcaanEditor: View {
    @Environment(AppModel.self) private var app
    @State private var coverage: Coverage?
    @State private var card = "AS"
    @State private var number = 10
    @State private var json = ""

    var body: some View {
        @Bindable var app = app
        let d = app.acaanDraft
        Form {
            Section {
                Text(app.t("The break calculation and the handling must come from the original instructions, so the app contains neither. Write them here as formulas; the app checks all 2,704 card and number combinations before it uses them.",
                           "El cálculo de la break y el manejo deben salir de las instrucciones originales, así que la app no incluye ninguno. Escríbelos aquí como fórmulas; la app comprueba las 2.704 combinaciones de carta y número antes de usarlos."))
                    .font(.subheadline)
                field(app.t("Source (book, page, video)", "Fuente (libro, página, vídeo)"), $app.acaanDraft.source)
            }
            Section {
                field(app.t("Question (optional)", "Pregunta (opcional)"), $app.acaanDraft.breakQuestion)
                ForEach($app.acaanDraft.breakRules) { $r in
                    VStack(alignment: .leading, spacing: 8) {
                        formula(app.t("When (empty = always)", "Cuándo (vacío = siempre)"), $r.when)
                        formula(app.t("Break is (use ; for alternatives)", "La break es (usa ; para alternativas)"), Binding { r.accept.joined(separator: ";") } set: { r.accept = $0.components(separatedBy: ";") })
                    }
                }
                .onDelete { app.acaanDraft.breakRules.remove(atOffsets: $0) }
                .onMove { app.acaanDraft.breakRules.move(fromOffsets: $0, toOffset: $1) }
                Button(app.t("Add break rule", "Añadir regla de break"), systemImage: "plus") { app.acaanDraft.breakRules.append(.init(accept: [""])) }
            } header: { Text(app.t("2 · Break", "2 · Break")) } footer: {
                Text(app.t("The first rule whose condition is true decides. The result must be 0 to 52.\nNames: pos (stack position), num (the number), deck (52), value (1–13), suit (1–4: ♠♥♦♣), red (1 or 0).\nOperators: + - * / %, == != < >, and or not, a ? b : c, mod(a, n), abs, min, max, floor, ceil, round.",
                           "Decide la primera regla cuya condición se cumple. El resultado debe ir de 0 a 52.\nNombres: pos (posición en la baraja), num (el número), deck (52), value (1–13), suit (1–4: ♠♥♦♣), red (1 o 0).\nOperadores: + - * / %, == != < >, and or not, a ? b : c, mod(a, n), abs, min, max, floor, ceil, round."))
            }
            Section(app.t("3 · Handling: options", "3 · Manejo: opciones")) {
                field(app.t("Question (optional)", "Pregunta (opcional)"), $app.acaanDraft.handlingQuestion)
                ForEach($app.acaanDraft.handlingOptions) { $o in field(app.t("Way of taking the deck", "Manera de coger el mazo"), $o.label) }
                    .onDelete {
                        app.acaanDraft.handlingOptions.remove(atOffsets: $0)
                        let ids = Set(app.acaanDraft.handlingOptions.map(\.id))
                        for i in app.acaanDraft.handlingRules.indices { app.acaanDraft.handlingRules[i].accept.removeAll { !ids.contains($0) } }
                    }
                Button(app.t("Add option", "Añadir opción"), systemImage: "plus") {
                    let used = Set(app.acaanDraft.handlingOptions.map(\.id)), n = (1...).first { !used.contains("option\($0)") }!
                    app.acaanDraft.handlingOptions.append(.init(id: "option\(n)", label: ""))
                }
            }
            Section {
                ForEach($app.acaanDraft.handlingRules) { $r in
                    VStack(alignment: .leading, spacing: 8) {
                        formula(app.t("When (empty = always)", "Cuándo (vacío = siempre)"), $r.when)
                        ForEach(d.handlingOptions) { o in
                            Toggle(o.label.isEmpty ? o.id : o.label, isOn: Binding { r.accept.contains(o.id) } set: { on in
                                if on { r.accept.append(o.id) } else { r.accept.removeAll { $0 == o.id } }
                            })
                        }
                    }
                }
                .onDelete { app.acaanDraft.handlingRules.remove(atOffsets: $0) }
                .onMove { app.acaanDraft.handlingRules.move(fromOffsets: $0, toOffset: $1) }
                Button(app.t("Add handling rule", "Añadir regla de manejo"), systemImage: "plus") { app.acaanDraft.handlingRules.append(.init()) }
                    .disabled(d.handlingOptions.count < 2)
            } header: { Text(app.t("3 · Handling: rules", "3 · Manejo: reglas")) } footer: {
                Text(app.t("Same names as above, plus brk: the break found in stage 2.", "Los mismos nombres de arriba y además brk: la break de la fase 2."))
            }
            Section(app.t("Challenge time in seconds", "Tiempo del desafío en segundos")) {
                Count(label: app.t("Easy", "Fácil"), value: $app.acaanDraft.challengeSeconds.easy, range: 5...300)
                Count(label: "Normal", value: $app.acaanDraft.challengeSeconds.normal, range: 5...300)
                Count(label: app.t("Hard", "Difícil"), value: $app.acaanDraft.challengeSeconds.hard, range: 5...300, step: 1)
            }
            if d.hasRules { check(d) }
            Section(app.t("Copy between devices", "Copiar entre dispositivos")) {
                ShareLink(app.t("Share these rules", "Compartir estas reglas"), item: (try? Transfer.encoder.encode(d)).map { String(decoding: $0, as: UTF8.self) } ?? "")
                TextField(app.t("Paste exported rules", "Pegar reglas exportadas"), text: $json, axis: .vertical).lineLimit(1...4).autocorrectionDisabled().textInputAutocapitalization(.never)
                if !json.isEmpty {
                    Button(app.t("Load pasted rules", "Cargar las reglas pegadas")) {
                        if let c = Merge.decode(Data(json.utf8), over: AcaanConfig()) { app.acaanDraft = c; json = "" }
                        else { app.alert = app.t("These are not exported ACAAN rules.", "Esto no son reglas de ACAAN exportadas.") }
                    }
                }
            }
            if app.config.acaan.hasRules {
                Button(app.t("Remove the rules in use", "Quitar las reglas en uso"), role: .destructive) {
                    var c = AcaanConfig(); c.challengeSeconds = app.config.acaan.challengeSeconds
                    app.config.acaan = c
                }
                .foregroundStyle(Color.bad)
            }
        }
        .felt()
        .navigationTitle(app.t("ACAAN rules", "Reglas del ACAAN"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button(app.t("Use", "Usar")) { app.config.acaan = d }.disabled(!ready(d))
            }
            ToolbarItem(placement: .topBarTrailing) { EditButton() }
        }
        .task(id: d) {
            coverage = nil
            try? await Task.sleep(for: .seconds(0.4))
            if !Task.isCancelled { coverage = d.hasRules ? Coverage.check(d, app.stack) : nil }
        }
    }
    /// Rules need a source and an answer for every case. Times alone can always be saved.
    private func ready(_ d: AcaanConfig) -> Bool {
        d != app.config.acaan && (d.hasRules ? coverage?.isValid == true && !d.source.allSatisfy(\.isWhitespace) : true)
    }
    @ViewBuilder private func check(_ d: AcaanConfig) -> some View {
        Section(app.t("Check", "Comprobación")) {
            if let c = coverage {
                if c.isValid {
                    Label(app.t("All \(c.checked.formatted()) combinations have an answer.", "Las \(c.checked.formatted()) combinaciones tienen respuesta."), systemImage: "checkmark.circle.fill").foregroundStyle(Color.good)
                    if d.source.allSatisfy(\.isWhitespace) { Text(app.t("Write the source at the top to use the rules.", "Escribe la fuente arriba para usar las reglas.")) }
                    Picker(app.t("Try card", "Probar carta"), selection: $card) { ForEach(Card.standard, id: \.self) { Text(Card.label($0)).tag($0) } }
                    Count(label: app.t("and number", "y número"), value: $number, range: 1...52, step: 1)
                    let s = AcaanEngine(d).solve(app.stack, card: card, number: number)
                    if let b = s.breaks { LabeledContent("Break", value: b.map { String(Int($0)) }.joined(separator: " / ")) }
                    if let h = s.handling { LabeledContent(app.t("Handling", "Manejo"), value: h.map { id in d.handlingOptions.first { $0.id == id }?.label ?? id }.joined(separator: " / ")) }
                } else {
                    ForEach(Array((c.errors + c.problems).enumerated()), id: \.offset) { Label($0.element, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color.bad).font(.subheadline) }
                    if c.problemCount > c.problems.count { Text(app.t("and \(c.problemCount - c.problems.count) more", "y \(c.problemCount - c.problems.count) más")).foregroundStyle(Color.muted) }
                }
            } else { ProgressView() }
        }
    }
    private func field(_ label: String, _ text: Binding<String>) -> some View { TextField(label, text: text, axis: .vertical) }
    private func formula(_ label: String, _ text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.caption).foregroundStyle(Color.muted)
            TextField("", text: text).font(.body.monospaced()).autocorrectionDisabled().textInputAutocapitalization(.never)
                .padding(8).background(Color.ink.opacity(0.07), in: .rect(cornerRadius: 8)).accessibilityLabel(label)
        }
    }
}
