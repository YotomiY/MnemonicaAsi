import SwiftUI

struct SetupView: View {
    let module: ModuleID
    @Environment(AppModel.self) private var app

    var body: some View {
        @Bindable var app = app
        Form {
            switch module {
            case .butterfly: ButterflyForm(o: $app.settings.butterfly)
            case .mnemonica: MnemonicaForm(o: $app.settings.mnemonica)
            case .acaan: AcaanForm(o: $app.settings.acaan)
            case .custom: CustomForm(counts: $app.settings.custom)
            }
        }
        .felt()
        .navigationTitle(app.t(Labels.module(module)))
        .toolbar(.hidden, for: .tabBar)
        .safeAreaInset(edge: .bottom) {
            Button { start() } label: { PrimaryLabel(text: app.t("Start training", "Empezar"), icon: "play.fill") }
                .primaryGlass().padding(.horizontal, 20).padding(.bottom, 8).frame(maxWidth: 640)
                .accessibilityIdentifier("start")
        }
    }
    private func start() {
        switch module {
        case .butterfly: app.start(app.butterflyRequest)
        case .mnemonica: app.start(app.mnemonicaRequest)
        case .acaan: app.start(app.acaanRequest)
        case .custom: app.start(app.customRequest)
        }
    }
}

/// Number with a stepper, for counts.
struct Count: View {
    let label: String
    @Binding var value: Int
    var range = 1...200
    var step = 5
    var zero: String?
    var body: some View {
        Stepper {
            LabeledContent(label) {
                Text(value == 0 && zero != nil ? zero! : String(value)).monospacedDigit().contentTransition(.numericText(value: Double(value))).foregroundStyle(Color.ink)
            }
        } onIncrement: { withAnimation(.snappy) { value = min(range.upperBound, value < step ? step : value + step) } }
          onDecrement: { withAnimation(.snappy) { value = max(range.lowerBound, value - step) } }
    }
}
struct DifficultyPicker: View {
    @Binding var value: Difficulty
    @Environment(AppModel.self) private var app
    var body: some View {
        Picker(app.t("Difficulty", "Dificultad"), selection: $value) { ForEach(Difficulty.allCases, id: \.self) { Text(app.t(Labels.difficulty($0))).tag($0) } }
            .pickerStyle(.segmented)
    }
}
struct RangeField: View {
    let label: String
    @Binding var text: String
    var except = ""
    var optional = false
    @Environment(AppModel.self) private var app
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            LabeledContent(label) {
                TextField(optional ? app.t("none", "ninguna") : "1-52", text: $text).multilineTextAlignment(.trailing)
                    .keyboardType(.numbersAndPunctuation).autocorrectionDisabled()
            }
            if Ranges.parse(text) == nil {
                Text(app.t("Use positions from 1 to 52, like 1-10, 14, 40-52.", "Usa posiciones del 1 al 52, como 1-10, 14, 40-52.")).font(.footnote).foregroundStyle(Color.bad)
            } else if !optional {
                let n = Ranges.select(text, except: except)?.count ?? 0
                Text(app.t("\(n) positions", "\(n) posiciones")).font(.footnote).foregroundStyle(n == 0 ? Color.bad : .muted)
            }
        }
    }
}

private struct ButterflyForm: View {
    @Binding var o: ButterflyOptions
    @Environment(AppModel.self) private var app
    var body: some View {
        Section {
            DifficultyPicker(value: $o.difficulty)
        } header: { Text(app.t("Difficulty", "Dificultad")) } footer: {
            Text(o.difficulty == .easy ? app.t("The back stays visible.", "El dorso queda a la vista.")
                 : o.difficulty == .normal ? app.t("The back is covered after 8 seconds.", "El dorso se tapa a los 8 segundos.")
                 : app.t("The back is covered after 2.5 seconds.", "El dorso se tapa a los 2,5 segundos."))
        }
        Section {
            Count(label: app.t("Cards", "Cartas"), value: $o.count)
            Toggle(app.t("In order", "En orden"), isOn: $o.sequential)
            Toggle(app.t("Include blank and Jokers", "Incluir la blanca y los Jokers"), isOn: $o.includeSpecials)
        } footer: {
            Text(app.t("Pinch or double-tap a card to look closer. After you answer, tap it to turn it over.", "Pellizca o toca dos veces la carta para verla de cerca. Después de responder, tócala para darle la vuelta."))
        }
    }
}

private struct MnemonicaForm: View {
    @Binding var o: MnemonicaOptions
    @Environment(AppModel.self) private var app
    var body: some View {
        Section(app.t("Mode", "Modo")) {
            Picker(app.t("Mode", "Modo"), selection: $o.mode.animation()) { ForEach(MnemonicaMode.allCases, id: \.self) { Text(app.t(Labels.mode($0.rawValue))).tag($0) } }
            if o.mode == .challenge {
                ForEach([Kind.next, .previous, .missing, .difference], id: \.self) { k in
                    Toggle(app.t(k.label), isOn: Binding { o.challenges.contains(k) } set: { on in
                        if on { o.challenges.append(k) } else if o.challenges.count > 1 { o.challenges.removeAll { $0 == k } }
                    })
                }
                if o.challenges.contains(.difference) {
                    Picker(app.t("Difference", "Diferencia"), selection: $o.diffMode) {
                        Text(app.t("Counting forward", "Contando adelante")).tag(DiffMode.forward)
                        Text(app.t("Plain subtraction", "Resta simple")).tag(DiffMode.absolute)
                    }
                }
            } else {
                Picker(app.t("Direction", "Dirección"), selection: $o.direction) {
                    Text(app.t("Number → card", "Número → carta")).tag(Direction.n2c)
                    Text(app.t("Card → number", "Carta → número")).tag(Direction.c2n)
                    Text(app.t("Both, mixed", "Ambas, mezcladas")).tag(Direction.mixed)
                }
            }
        }
        if o.mode == .timed || o.mode == .choice {
            Section {
                DifficultyPicker(value: $o.difficulty)
                if o.mode == .timed { Count(label: app.t("Seconds per answer", "Segundos por respuesta"), value: $o.limitSeconds, range: 1...120, step: 1) }
            } footer: {
                Text(o.mode == .timed ? app.t("Easy gives 50% more time, hard 40% less.", "Fácil da un 50 % más de tiempo; difícil, un 40 % menos.")
                     : app.t("The harder it is, the closer the options are in the stack.", "Cuanto más difícil, más cerca están las opciones en la baraja."))
            }
        }
        Section(app.t("Positions", "Posiciones")) {
            RangeField(label: app.t("Range", "Rango"), text: $o.range)
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(["1-52", "1-13", "14-26", "27-39", "40-52", "1-26", "27-52"], id: \.self) { p in
                        Button(p) { withAnimation { o.range = p } }.buttonStyle(.bordered).tint(o.range == p ? .accent : .muted).monospacedDigit()
                    }
                }
            }
            .scrollIndicators(.hidden)
            Picker(app.t("Order", "Orden"), selection: $o.order) {
                Text(app.t("Random, no repeats", "Aleatorio sin repetir")).tag(Order.shuffle)
                Text(app.t("Fully random", "Totalmente aleatorio")).tag(Order.random)
                Text(app.t("Ascending", "Ascendente")).tag(Order.asc)
                Text(app.t("Reverse", "Inverso")).tag(Order.desc)
            }
        }
        Section {
            Count(label: app.t("Questions", "Preguntas"), value: $o.count)
            if o.order == .shuffle || o.order == .random {
                Toggle(app.t("Prioritise weak spots", "Priorizar lo que más te cuesta"), isOn: $o.prioritize)
            }
        }
    }
}

private struct AcaanForm: View {
    @Binding var o: AcaanOptions
    @Environment(AppModel.self) private var app
    private var about: String {
        switch o.mode {
        case .practice: app.t("No clock and no limits.", "Sin reloj ni límites.")
        case .speed: app.t("Against the clock; moves on by itself. Faster answers score more.", "A contrarreloj; avanza solo. Cuanto más rápido, más puntos.")
        case .accuracy: app.t("Only correct answers count. Missed exercises come back until you get them.", "Solo cuenta acertar. Los ejercicios fallados vuelven hasta que salgan.")
        case .challenge: app.t("All stages under one time limit.", "Todas las fases con un único límite de tiempo.")
        case .review: app.t("Repeats the exercises you last got wrong.", "Repite los ejercicios que fallaste la última vez.")
        }
    }
    var body: some View {
        Section {
            Picker(app.t("Mode", "Modo"), selection: $o.mode.animation()) { ForEach(AcaanMode.allCases, id: \.self) { Text(app.t(Labels.mode($0.rawValue))).tag($0) } }
        } footer: {
            Text(about)
        }
        if o.mode != .review {
            Section {
                ForEach([Kind.position, .breakPoint, .handling], id: \.self) { k in
                    let n = k.stage!
                    if app.openStages.contains(n) {
                        Toggle(app.t(k.label), isOn: Binding { o.stages.contains(n) } set: { on in
                            // At least one stage that can be asked stays on.
                            if on { o.stages.append(n) } else if app.openStages.contains(where: { $0 != n && o.stages.contains($0) }) { o.stages.removeAll { $0 == n } }
                        })
                    } else {
                        LabeledContent(app.t(k.label)) { Label(app.t("Needs rules", "Faltan reglas"), systemImage: "lock.fill").font(.subheadline) }
                    }
                }
                if app.openStages.count < 3 { NavigationLink(app.t("Enter the trick's rules", "Introducir las reglas del juego")) { AcaanEditor() } }
            } header: { Text(app.t("Stages", "Fases")) } footer: {
                if app.openStages.count < 3 {
                    Text(app.t("The break and handling methods come from Asi Wind's instructions, which the app does not contain. Enter them once and these stages open.",
                               "Los métodos de la break y del manejo están en las instrucciones de Asi Wind, que la app no contiene. Introdúcelos una vez y estas fases se abren."))
                }
            }
        }
        Section {
            DifficultyPicker(value: $o.difficulty)
        } header: { Text(app.t("Difficulty", "Dificultad")) } footer: {
            Text(o.difficulty == .easy ? app.t("Later stages remind you of the position.", "Las fases siguientes te recuerdan la posición.")
                 : o.difficulty == .normal ? app.t("The card stays visible; the position is not repeated.", "La carta queda a la vista; la posición no se repite.")
                 : app.t("The card is hidden after the first stage.", "La carta se oculta después de la primera fase."))
        }
        if o.mode != .review {
            Section(app.t("Cards and numbers", "Cartas y números")) {
                RangeField(label: app.t("Stack positions", "Posiciones de la baraja"), text: $o.include, except: o.exclude)
                RangeField(label: app.t("Except", "Excepto"), text: $o.exclude, optional: true)
                Count(label: app.t("Lowest number", "Número mínimo"), value: $o.numMin, range: 1...52, step: 1)
                Count(label: app.t("Highest number", "Número máximo"), value: $o.numMax, range: 1...52, step: 1)
                Toggle(app.t("Cards in stack order", "Cartas en orden de baraja"), isOn: $o.sequential)
            }
        }
        Section {
            Count(label: app.t("Exercises", "Ejercicios"), value: $o.count)
            Toggle(app.t("Show answers at the end of each exercise", "Mostrar las soluciones al final de cada ejercicio"), isOn: $o.answersAtEnd)
            if o.mode == .speed || o.mode == .challenge {
                Count(label: app.t("Seconds per exercise", "Segundos por ejercicio"), value: $o.maxSeconds, range: 0...300,
                      zero: o.mode == .challenge ? app.t("Auto (\(app.config.acaan.challengeSeconds[o.difficulty]))", "Auto (\(app.config.acaan.challengeSeconds[o.difficulty]))") : app.t("No limit", "Sin límite"))
            }
        }
    }
}

private struct CustomForm: View {
    @Binding var counts: [String: Int]
    @Environment(AppModel.self) private var app
    var body: some View {
        Section {
            row(Kind.identify.rawValue, app.t("Marked cards", "Cartas marcadas"))
            row(Kind.numberToCard.rawValue, app.t("Number → card", "Número → carta"))
            row(Kind.cardToNumber.rawValue, app.t("Card → number", "Carta → número"))
            row(Kind.difference.rawValue, app.t("Position differences", "Diferencias de posición"))
            row("acaan", app.t("ACAAN exercises", "Ejercicios de ACAAN"))
        } footer: {
            Text(app.t("Asked in random order. Difficulty, positions and stages come from each trainer's own options.", "Se preguntan en orden aleatorio. La dificultad, las posiciones y las fases son las de cada entrenador."))
        }
    }
    private func row(_ key: String, _ label: String) -> some View {
        Count(label: label, value: Binding { counts[key] ?? 0 } set: { counts[key] = $0 }, range: 0...100, step: 1)
    }
}
