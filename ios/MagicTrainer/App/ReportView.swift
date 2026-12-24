import SwiftUI

struct ReportView: View {
    let session: TrainingSession
    let again: () -> Void, review: () -> Void, close: () -> Void
    @Environment(AppModel.self) private var app
    @State private var shown = false

    private var records: [String] {
        let before = Summary(app.sessions.filter { $0.id != session.id && $0.module == session.module && $0.mode == session.mode }), now = Summary([session])
        guard session.total >= Summary.recordMinimum, before.sessions > 0 else { return [] }
        var r: [String] = []
        if let a = now.bestAccuracy, a > before.bestAccuracy ?? 2 { r.append(app.t("best accuracy", "mejor precisión")) }
        if let m = now.bestAvgMs, m < before.bestAvgMs ?? 0 { r.append(app.t("best average time", "mejor tiempo medio")) }
        return r
    }
    var body: some View {
        let missed = session.attempts.filter { !$0.ok }, records = records
        ScrollView {
            VStack(spacing: 18) {
                VStack(spacing: 4) {
                    Text("\(app.t(Labels.module(session.module))) · \(app.t(Labels.mode(session.mode)))").font(.subheadline).foregroundStyle(Color.muted)
                    Text(app.t("Session report", "Informe de la sesión")).font(.display(32)).accessibilityAddTraits(.isHeader)
                }
                .padding(.top, 24)
                ring.padding(.vertical, 8)
                if !records.isEmpty {
                    Label(app.t("New record: ", "Nuevo récord: ") + records.joined(separator: ", "), systemImage: "trophy.fill")
                        .font(.headline).symbolRenderingMode(.multicolor).padding(.horizontal, 18).padding(.vertical, 12)
                        .glassEffect(.regular.tint(.warn.opacity(0.25)))
                }
                Panel {
                    Figures {
                        Figure(label: app.t("Accuracy", "Precisión"), value: Format.percent(session.accuracy))
                        Figure(label: app.t("Average time", "Tiempo medio"), value: Format.time(Double(session.avgMs)))
                        Figure(label: app.t("Correct", "Aciertos"), value: "\(session.correct) / \(session.total)")
                        Figure(label: app.t("Fastest correct", "Acierto más rápido"), value: Format.time(Summary([session]).fastestMs.map(Double.init)))
                        Figure(label: app.t("Total time", "Tiempo total"), value: Format.time(Double(session.durationMs)))
                    }
                }
                if !missed.isEmpty { Panel(title: app.t("Mistakes", "Fallos")) { AttemptList(attempts: missed) } }
                Panel(title: app.t("Slowest answers", "Respuestas más lentas")) {
                    AttemptList(attempts: Array(session.attempts.sorted { $0.ms > $1.ms }.prefix(5)))
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 24).frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            GlassEffectContainer(spacing: 10) {
                VStack(spacing: 10) {
                    Button(action: again) { PrimaryLabel(text: app.t("Train again", "Entrenar otra vez"), icon: "arrow.clockwise") }.primaryGlass()
                    HStack(spacing: 10) {
                        if !missed.isEmpty {
                            Button(action: review) {
                                Text(missed.count == 1 ? app.t("Repeat mistake", "Repetir el fallo") : app.t("Repeat \(missed.count) mistakes", "Repetir \(missed.count) fallos"))
                                    .font(.headline).frame(maxWidth: .infinity, minHeight: 30)
                            }
                        }
                        Button(action: close) { Text(app.t("Done", "Listo")).font(.headline).frame(maxWidth: .infinity, minHeight: 30) }.accessibilityIdentifier("done")
                    }
                    .buttonStyle(.glass)
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 8).frame(maxWidth: 640)
        }
        .overlay { if !records.isEmpty || (session.total >= 5 && missed.isEmpty) { SuitRain() } }
        .onAppear { withAnimation(.smooth(duration: 1.1).delay(0.2)) { shown = true } }
        .sensoryFeedback(trigger: shown) { _, _ in app.settings.haptics ? .impact(weight: .medium) : nil }
    }
    private var ring: some View {
        ZStack {
            Circle().stroke(Color.ink.opacity(0.12), lineWidth: 13)
            Circle().trim(from: 0, to: shown ? max(0.001, Double(session.score) / 100) : 0)
                .stroke(session.score >= 80 ? Color.good : session.score >= 50 ? .accent : .bad, style: StrokeStyle(lineWidth: 13, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text(String(shown ? session.score : 0)).font(.display(58, .bold)).monospacedDigit().contentTransition(.numericText(value: Double(shown ? session.score : 0)))
                Text(app.t("out of 100", "de 100")).font(.footnote).foregroundStyle(Color.muted)
            }
        }
        .frame(width: 172, height: 172)
        .accessibilityElement().accessibilityLabel(app.t("Score", "Puntuación")).accessibilityValue(String(session.score))
    }
}

struct AttemptList: View {
    let attempts: [Attempt]
    @Environment(AppModel.self) private var app
    var body: some View {
        VStack(spacing: 10) {
            ForEach(Array(attempts.enumerated()), id: \.offset) { i, a in
                if i > 0 { Divider() }
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Image(systemName: a.ok ? "checkmark" : "xmark").font(.subheadline.weight(.bold)).foregroundStyle(a.ok ? Color.good : .bad)
                        .accessibilityLabel(a.ok ? app.t("Correct", "Correcto") : app.t("Wrong", "Incorrecto"))
                    VStack(alignment: .leading, spacing: 1) {
                        // For Butterfly the card is the answer, so the line below would repeat it.
                        Text(a.kind == .identify ? app.answer(a.expected, a.kind) : "\(app.item(a.spec)) → \(app.answer(a.expected, a.kind))").font(.headline).monospacedDigit()
                        Text(app.t(a.kind.label) + (a.ok ? "" : app.t(". You: ", ". Tú: ") + app.answer(a.given, a.kind))).font(.footnote).foregroundStyle(Color.muted)
                    }
                    Spacer()
                    Text(Format.time(Double(a.ms))).font(.subheadline).monospacedDigit().foregroundStyle(Color.muted)
                }
            }
        }
    }
}

/// Falling suits for a perfect session or a record. Plays once.
struct SuitRain: View {
    @Environment(\.motion) private var motion
    @State private var start = Date.now
    @State private var over = false
    private let drops = (0..<46).map { i in
        (x: Double.random(in: 0...1), delay: Double.random(in: 0...1.2), speed: Double.random(in: 0.35...0.6), size: Double.random(in: 14...30),
         spin: Double.random(in: -3...3), suit: Suit.allCases[i % 4])
    }
    var body: some View {
        if motion, !over {
            TimelineView(.animation) { c in
                Canvas { ctx, size in
                    let t = c.date.timeIntervalSince(start)
                    for d in drops {
                        let y = (t - d.delay) * d.speed
                        guard y > 0, y < 1.1 else { continue }
                        var g = ctx
                        g.opacity = min(1, (1.1 - y) * 3)
                        g.translateBy(x: d.x * size.width + sin(t * 2 + d.x * 9) * 14, y: y * size.height - 30)
                        g.rotate(by: .radians(d.spin * t))
                        g.draw(Text(Image(systemName: d.suit.icon)).font(.system(size: d.size)).foregroundStyle(d.suit.isRed ? Color.bad : .accent), at: .zero)
                    }
                }
            }
            .ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true)
            .task { try? await Task.sleep(for: .seconds(4.6)); over = true }
        }
    }
}
