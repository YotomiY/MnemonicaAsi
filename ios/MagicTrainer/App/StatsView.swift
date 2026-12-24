import Charts
import SwiftUI

struct StatsView: View {
    @Environment(AppModel.self) private var app
    @State private var module: ModuleID?
    @State private var day: Date?

    var body: some View {
        let sessions = Stats.slice(app.sessions, module), s = Summary(sessions)
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    Picker(app.t("Trainer", "Entrenador"), selection: $module.animation(.smooth)) {
                        Text(app.t("All", "Todo")).tag(ModuleID?.none)
                        ForEach(ModuleID.trainers, id: \.self) { Text(app.t(Labels.module($0))).tag(ModuleID?.some($0)) }
                    }
                    .pickerStyle(.segmented)
                    if sessions.isEmpty {
                        ContentUnavailableView(app.t("No sessions yet", "Aún no hay sesiones"), systemImage: "chart.line.uptrend.xyaxis",
                                               description: Text(app.t("Finish a session and your progress appears here.", "Termina una sesión y aquí verás tu progreso.")))
                            .padding(.top, 60)
                    } else {
                        Panel {
                            Figures {
                                Figure(label: app.t("Accuracy", "Precisión"), value: Format.percent(s.accuracy))
                                Figure(label: app.t("Average time", "Tiempo medio"), value: Format.time(s.avgMs))
                                Figure(label: app.t("Exercises", "Ejercicios"), value: s.exercises.formatted())
                                Figure(label: app.t("Training time", "Tiempo entrenado"), value: Format.duration(s.durationMs))
                                Figure(label: app.t("Best session", "Mejor sesión"), value: Format.percent(s.bestAccuracy), note: app.t("10 answers or more", "10 respuestas o más"))
                                Figure(label: app.t("Fastest correct", "Acierto más rápido"), value: Format.time(s.fastestMs.map(Double.init)))
                            }
                        }
                        charts(Stats.byDay(sessions))
                        items(sessions.flatMap(\.attempts))
                        NavigationLink { HistoryView(module: module) } label: {
                            HStack { Label(app.t("All sessions", "Todas las sesiones"), systemImage: "clock.arrow.circlepath"); Spacer(); Text("\(sessions.count)").foregroundStyle(Color.muted); Image(systemName: "chevron.right").foregroundStyle(Color.muted) }
                                .font(.headline).padding(18).contentShape(.rect)
                        }
                        .buttonStyle(.plain).glassEffect(.regular.interactive(), in: .rect(cornerRadius: 24, style: .continuous))
                    }
                }
                .padding(.horizontal, 16).padding(.bottom, 24).frame(maxWidth: 700).frame(maxWidth: .infinity)
            }
            .felt()
            .navigationTitle(app.t("Progress", "Progreso"))
        }
    }

    @ViewBuilder private func charts(_ days: [DayPoint]) -> some View {
        let recent = Array(days.suffix(30))
        let sel = day.flatMap { d in recent.min { abs($0.day.timeIntervalSince(d)) < abs($1.day.timeIntervalSince(d)) } }
        chart(app.t("Accuracy by day", "Precisión por día"), recent, sel, y: { $0.accuracy * 100 }, domain: 0...100, unit: "%", text: { Format.percent($0.accuracy) })
        chart(app.t("Average time by day", "Tiempo medio por día"), recent, sel, y: { $0.avgMs / 1000 }, domain: nil, unit: "s", text: { Format.time($0.avgMs) })
    }
    private func chart(_ title: String, _ days: [DayPoint], _ sel: DayPoint?, y: @escaping (DayPoint) -> Double, domain: ClosedRange<Double>?, unit: String, text: @escaping (DayPoint) -> String) -> some View {
        let top = domain?.upperBound ?? max(1, (days.map(y).max() ?? 1) * 1.15)
        let shown = sel ?? days.last
        return Panel {
            HStack(alignment: .firstTextBaseline) {
                Text(title).font(.system(.title3, design: .serif, weight: .semibold))
                Spacer()
                if let shown {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text(text(shown)).font(.headline).monospacedDigit().contentTransition(.numericText())
                        Text(shown.day, format: .dateTime.day().month(.abbreviated)).font(.caption).foregroundStyle(Color.muted)
                    }
                }
            }
            Chart {
                ForEach(days) { d in
                    LineMark(x: .value("Day", d.day), y: .value(title, y(d))).lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                    PointMark(x: .value("Day", d.day), y: .value(title, y(d))).symbolSize(d.id == shown?.id ? 90 : 34)
                }
                .foregroundStyle(Color.chartLine)
                if let sel { RuleMark(x: .value("Day", sel.day)).foregroundStyle(Color.muted.opacity(0.5)).lineStyle(StrokeStyle(lineWidth: 1)) }
            }
            .chartXSelection(value: $day)
            .chartYScale(domain: 0...top)
            .chartXScale(range: .plotDimension(padding: 18))
            .chartYAxis {
                AxisMarks(values: .automatic(desiredCount: 4)) { v in
                    AxisGridLine().foregroundStyle(Color.line)
                    AxisValueLabel { if let n = v.as(Double.self) { Text(n.formatted() + unit) } }.foregroundStyle(Color.muted)
                }
            }
            .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in AxisValueLabel(format: .dateTime.day().month(.abbreviated)).foregroundStyle(Color.muted) } }
            .frame(height: 170)
        }
    }

    @ViewBuilder private func items(_ attempts: [Attempt]) -> some View {
        let byCard = Stats.items(attempts) { $0.card }
        let missed = Stats.mostMissed(byCard)
        if module != .butterfly, attempts.contains(where: { $0.pos != nil }) { StackMap(attempts: attempts) }
        if !missed.isEmpty {
            Panel(title: app.t("Most missed", "Más falladas")) { rows(missed) { app.t("\($0.missed) of \($0.seen) wrong", "\($0.missed) de \($0.seen) falladas") } }
        }
        Panel(title: app.t("Slowest", "Más lentas")) { rows(Stats.slowest(byCard)) { Format.time($0.avgMs) } }
    }
    private func rows(_ list: [ItemStat], _ detail: @escaping (ItemStat) -> String) -> some View {
        VStack(spacing: 10) {
            ForEach(list) { i in
                HStack {
                    Text(Card.label(i.id, app.lang)).font(.headline)
                    if let p = app.stack.position(of: i.id), module != .butterfly { Text(String(p)).font(.subheadline).foregroundStyle(Color.muted) }
                    Spacer()
                    Text(detail(i)).font(.subheadline).foregroundStyle(Color.muted)
                }
                .monospacedDigit()
            }
        }
    }
}

/// Error rate at each stack position.
private struct StackMap: View {
    let attempts: [Attempt]
    @Environment(AppModel.self) private var app
    var body: some View {
        let stats = Dictionary(uniqueKeysWithValues: Stats.items(attempts) { $0.pos.map(String.init) }.map { ($0.id, $0) })
        Panel(title: app.t("Your stack", "Tu baraja")) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 9), spacing: 4) {
                ForEach(1...52, id: \.self) { p in
                    let s = stats[String(p)]
                    let miss = s.map { 1 - $0.accuracy } ?? 0
                    Text(String(p)).font(.footnote.weight(.semibold)).monospacedDigit().foregroundStyle(s == nil ? Color.muted : .ink)
                        .frame(maxWidth: .infinity, minHeight: 32)
                        .background {
                            RoundedRectangle(cornerRadius: 7).fill(s == nil ? Color.clear : Color.bad.opacity(miss * 0.75))
                                .stroke(s == nil ? Color.line : miss == 0 ? Color.good.opacity(0.7) : .clear, lineWidth: 1)
                        }
                        .accessibilityLabel(app.t("Position \(p)", "Posición \(p)"))
                        .accessibilityValue(s.map { Format.percent($0.accuracy) } ?? app.t("not practised", "sin practicar"))
                }
            }
            Text(app.t("Green outline: no mistakes. The redder, the more often you miss it. Empty: not practised.", "Borde verde: sin fallos. Cuanto más rojo, más la fallas. Vacío: sin practicar."))
                .font(.footnote).foregroundStyle(Color.muted)
        }
    }
}

struct HistoryView: View {
    let module: ModuleID?
    @Environment(AppModel.self) private var app
    var body: some View {
        let list = Array(Stats.slice(app.sessions, module).reversed())
        List {
            ForEach(list) { s in
                NavigationLink {
                    ScrollView { Panel { AttemptList(attempts: s.attempts) }.padding(16) }.felt()
                        .navigationTitle(Text(s.startedAt, format: .dateTime.day().month().hour().minute()))
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(app.t(Labels.module(s.module))) · \(app.t(Labels.mode(s.mode)))").font(.headline)
                            Text(s.startedAt, format: .dateTime.weekday().day().month().hour().minute()).font(.footnote).foregroundStyle(Color.muted)
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 2) {
                            Text("\(s.correct)/\(s.total)").font(.headline)
                            Text(Format.time(Double(s.avgMs))).font(.footnote).foregroundStyle(Color.muted)
                        }
                        .monospacedDigit()
                    }
                }
            }
            .onDelete { app.delete(Set($0.map { list[$0].id })) }
        }
        .felt()
        .navigationTitle(app.t("Sessions", "Sesiones"))
        .toolbar { EditButton() }
    }
}
