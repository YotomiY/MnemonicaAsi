import SwiftUI

enum Route: Hashable { case setup(ModuleID), review }

struct HomeView: View {
    @Environment(AppModel.self) private var app
    @Namespace private var zoom
    @State private var path: [Route] = []

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(spacing: 16) {
                    hero
                    ForEach(ModuleID.trainers, id: \.self) { m in
                        NavigationLink(value: Route.setup(m)) { ModuleTile(module: m) }.buttonStyle(TileStyle())
                            .matchedTransitionSource(id: Route.setup(m), in: zoom)
                            .accessibilityIdentifier("tile-\(m.rawValue)")
                    }
                    GlassEffectContainer(spacing: 10) {
                        HStack(spacing: 10) {
                            small(.setup(.custom), "slider.horizontal.3", app.t("Custom mix", "Sesión a medida"), app.t("All three together", "Los tres juntos"))
                            let n = Stats.mistakes(app.sessions).count
                            small(.review, "arrow.uturn.backward", app.t("Mistakes", "Errores"), n == 0 ? app.t("Nothing to review", "Nada que repasar") : app.t("\(n) to review", "\(n) por repasar"))
                        }
                    }
                    recommended
                }
                .padding(.horizontal, 16).padding(.bottom, 24).frame(maxWidth: 700).frame(maxWidth: .infinity)
            }
            .felt(animated: path.isEmpty && app.flow == nil && app.tab == .train)
            .navigationDestination(for: Route.self) { r in
                Group { switch r { case .setup(let m): SetupView(module: m); case .review: ReviewListView() } }
                    .navigationTransition(.zoom(sourceID: r, in: zoom))
            }
            .toolbar(.hidden, for: .navigationBar)
        }
    }

    private var hero: some View {
        let streak = Stats.streak(app.sessions), name = app.settings.name.trimmingCharacters(in: .whitespaces)
        return VStack(spacing: 14) {
            Fan(cards: Array(app.config.stack.prefix(5)))
            VStack(spacing: 5) {
                Text(name.isEmpty ? app.t("Ready to practise?", "¿Listo para practicar?") : app.t("Hello, \(name)", "Hola, \(name)"))
                    .font(.display(32)).multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
                Text(streak == 0 ? app.t("Train today to start a streak.", "Entrena hoy para empezar una racha.")
                     : app.t("\(streak)-day training streak", "Racha de \(streak) \(streak == 1 ? "día" : "días")"))
                    .foregroundStyle(Color.muted)
            }
        }
        .padding(.top, 20).padding(.bottom, 6)
    }
    private func small(_ r: Route, _ icon: String, _ title: String, _ note: String) -> some View {
        NavigationLink(value: r) {
            VStack(alignment: .leading, spacing: 8) {
                Image(systemName: icon).font(.title3)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.headline)
                    Text(note).font(.footnote).foregroundStyle(Color.muted).multilineTextAlignment(.leading)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(16).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 24, style: .continuous))
        .matchedTransitionSource(id: r, in: zoom)
    }
    @ViewBuilder private var recommended: some View {
        let recs = Stats.recommend(app.sessions)
        if !recs.isEmpty {
            Panel(title: app.t("Practise next", "Qué practicar ahora")) {
                VStack(spacing: 10) {
                    ForEach(recs) { r in
                        HStack {
                            Text(app.item(r.spec)).font(.headline).monospacedDigit()
                            Text(app.t(r.spec.kind.label)).font(.footnote).foregroundStyle(Color.muted).lineLimit(1)
                            Spacer()
                            Text("\(Format.percent(r.stat.accuracy)) · \(Format.time(r.stat.avgMs))").font(.footnote).monospacedDigit().foregroundStyle(Color.muted)
                        }
                    }
                }
                Button { app.start { app.reviewRequest(recs.map(\.spec), module: .custom, mode: "custom") } } label: {
                    Text(app.t("Train these", "Entrenar estas")).font(.headline).frame(maxWidth: .infinity, minHeight: 28)
                }
                .buttonStyle(.glass)
            }
        }
    }
}

/// The first cards of the stack, dealt into a fan. Tap to deal again.
private struct Fan: View {
    let cards: [String]
    @State private var open = false
    var body: some View {
        ZStack {
            ForEach(Array(cards.enumerated()), id: \.element) { i, c in
                let k = Double(i) - Double(cards.count - 1) / 2
                CardFace(code: c, width: 74)
                    .rotationEffect(.degrees(open ? k * 11 : 0), anchor: .bottom)
                    .offset(x: open ? k * 26 : 0, y: open ? abs(k) * 3 : 26)
                    .opacity(open ? 1 : 0)
                    .animation(.bouncy(duration: 0.6).delay(Double(i) * 0.05), value: open)
            }
        }
        .frame(height: 124)
        .contentShape(.rect)
        .onTapGesture { open = false; Task { try? await Task.sleep(for: .seconds(0.4)); open = true } }
        .onAppear { open = true }
        .accessibilityHidden(true)
    }
}

private struct TileStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.scaleEffect(configuration.isPressed ? 0.97 : 1).animation(.snappy(duration: 0.2), value: configuration.isPressed)
    }
}

private struct ModuleTile: View {
    let module: ModuleID
    @Environment(AppModel.self) private var app
    var body: some View {
        let mine = Stats.slice(app.sessions, module), s = Summary(mine), today = Stats.today(mine), goal = app.settings.goals[module.rawValue] ?? 0
        Panel {
            HStack(alignment: .top, spacing: 14) {
                art.frame(width: 62, height: 84)
                VStack(alignment: .leading, spacing: 4) {
                    Text(app.t(Labels.module(module))).font(.display(24))
                    Text(app.t(about)).font(.subheadline).foregroundStyle(Color.muted).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.subheadline.weight(.semibold)).foregroundStyle(Color.muted).padding(.top, 8)
            }
            if s.exercises > 0 {
                HStack {
                    Figure(label: app.t("Accuracy", "Precisión"), value: Format.percent(s.accuracy))
                    Figure(label: app.t("Average", "Media"), value: Format.time(s.avgMs))
                    Figure(label: app.t("Exercises", "Ejercicios"), value: s.exercises.formatted())
                }
            }
            if goal > 0 {
                VStack(spacing: 6) {
                    HStack {
                        Text(app.t("Today's goal", "Objetivo de hoy")).foregroundStyle(Color.muted)
                        Spacer()
                        if today >= goal { Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.good) }
                        Text("\(today) / \(goal)").monospacedDigit()
                    }
                    .font(.footnote)
                    ProgressView(value: min(1, Double(today) / Double(goal))).tint(today >= goal ? .good : .accent)
                }
            }
        }
        .foregroundStyle(Color.ink)
        .accessibilityElement(children: .combine)
    }
    private var about: Phrase {
        switch module {
        case .butterfly: Phrase("Read the marks on the backs, faster and without doubt.", "Lee las marcas del dorso, más rápido y sin dudar.")
        case .mnemonica: Phrase("Every card and its number, in both directions.", "Cada carta y su número, en las dos direcciones.")
        default: Phrase("Position, break and handling, against the clock.", "Posición, break y manejo, contrarreloj.")
        }
    }
    @ViewBuilder private var art: some View {
        switch module {
        case .butterfly:
            if let i = Backs.image("Blank") { Image(uiImage: i).resizable().frame(width: 60, height: 84).clipShape(.rect(cornerRadius: 5)) }
        case .mnemonica: CardFace(code: app.stack.card(at: 1), width: 60)
        default: Text("?/52").font(.display(24, .bold)).minimumScaleFactor(0.5).frame(width: 60, height: 84)
                .background(Color.ink.opacity(0.1), in: .rect(cornerRadius: 6))
        }
    }
}

struct ReviewListView: View {
    @Environment(AppModel.self) private var app
    @State private var module: ModuleID?
    private let most = 40
    var body: some View {
        let list = Stats.mistakes(app.sessions, module)
        Form {
            Section {
                Picker(app.t("Trainer", "Entrenador"), selection: $module) {
                    Text(app.t("All", "Todo")).tag(ModuleID?.none)
                    ForEach(ModuleID.trainers, id: \.self) { Text(app.t(Labels.module($0))).tag(ModuleID?.some($0)) }
                }
                .pickerStyle(.segmented)
            } footer: {
                Text(app.t("Everything you last answered wrong. Get it right and it leaves the list.", "Todo lo que fallaste la última vez. Cuando lo aciertes, sale de la lista."))
            }
            if list.isEmpty {
                ContentUnavailableView(app.t("Nothing to review", "Nada que repasar"), systemImage: "checkmark.seal")
            } else {
                Section(app.t("\(list.count) to review", "\(list.count) por repasar")) {
                    ForEach(list.prefix(most), id: \.self) { s in
                        LabeledContent { Text(app.t(s.kind.label)).font(.footnote) } label: { Text(app.item(s)).font(.headline).monospacedDigit() }
                    }
                }
            }
        }
        .felt()
        .navigationTitle(app.t("Mistakes", "Errores"))
        .safeAreaInset(edge: .bottom) {
            if !list.isEmpty {
                Button { app.start { app.reviewRequest(Array(Stats.mistakes(app.sessions, module).prefix(most)), module: module ?? .custom) } } label: {
                    PrimaryLabel(text: list.count > most ? app.t("Review the latest \(most)", "Repasar las \(most) últimas") : app.t("Start review", "Empezar repaso"), icon: "play.fill")
                }
                .primaryGlass().padding(.horizontal, 20).padding(.bottom, 8)
            }
        }
    }
}
