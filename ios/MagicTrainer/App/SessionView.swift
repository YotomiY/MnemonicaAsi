import SwiftUI

/// Training, then its report. "Train again" and "Repeat mistakes" stay inside.
struct SessionFlowView: View {
    let flow: SessionFlow
    @Environment(AppModel.self) private var app
    @State private var runner: Runner
    @State private var report: TrainingSession?

    init(flow: SessionFlow) {
        self.flow = flow
        _runner = State(initialValue: Runner(flow.run))
    }
    var body: some View {
        ZStack {
            Felt(animated: report != nil)
            if let report {
                ReportView(session: report) { restart(flow.make()) } review: {
                    restart(app.reviewRequest(report.attempts.filter { !$0.ok }.map(\.spec), module: report.module))
                } close: { app.flow = nil }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            } else {
                SessionView(runner: runner, finish: finish).id(runner.run.id).transition(.opacity)
            }
        }
        .foregroundStyle(Color.ink)
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
    private func finish() {
        guard report == nil else { return }
        guard let s = runner.result else { app.flow = nil; return }
        app.add(s)
        if app.settings.sound { Sound.play(.done) }
        withAnimation(.smooth(duration: 0.5)) { report = s }
    }
    private func restart(_ r: RunRequest) {
        guard let run = app.build(r) else { app.flow = nil; return }
        runner = Runner(run)
        withAnimation(.smooth) { report = nil }
    }
}

struct SessionView: View {
    @Bindable var runner: Runner
    let finish: () -> Void
    @Environment(AppModel.self) private var app
    @Environment(\.scenePhase) private var phase
    @Namespace private var glass
    private var engine: Engine { runner.engine }

    var body: some View {
        VStack(spacing: 0) {
            header
            if engine.phase == .done {
                Spacer()
            } else if engine.phase == .exercise {
                ScrollView { ExerciseSummary(questions: engine.exercise, attempts: engine.current, speedScore: runner.run.request.speedScore).padding(.top, 20) }
                    .transition(.blurReplace)
            } else {
                let q = runner.question
                VStack(spacing: 0) {
                    QuestionDisplay(q: q, revealed: !runner.asking)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .padding(.vertical, 12)
                    Text(app.t(q.prompt)).font(.system(.title3, design: .serif, weight: .medium)).multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true).padding(.bottom, 14)
                }
                .id(engine.step)
                .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity), removal: .move(edge: .leading).combined(with: .opacity)))
            }
            controls
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 8)
        .frame(maxWidth: 640)
        .animation(.smooth(duration: 0.35), value: engine.step)
        .animation(.bouncy(duration: 0.45, extraBounce: 0.05), value: engine.phase)
        .onAppear { runner.restartClock() }
        .onChange(of: phase) { _, p in runner.active(p == .active) }
        .onChange(of: engine.attempts.count) {
            if app.settings.sound, engine.phase != .question { Sound.play(engine.attempts.last?.ok == true ? .good : .bad) }
        }
        .sensoryFeedback(trigger: engine.attempts.count) { _, _ in
            !app.settings.haptics || engine.phase == .question ? nil : engine.attempts.last?.ok == true ? .success : .error
        }
        // The time limit of the current question.
        .task(id: runner.asking ? engine.step : "resting") {
            guard runner.asking, let limit = engine.limit else { return }
            let step = engine.step
            try? await Task.sleep(for: .seconds(max(0, limit - runner.elapsed)))
            if !Task.isCancelled { runner.timeout(step: step) }
        }
        // Automatic progression.
        .task(id: "\(engine.step) \(engine.phase)") {
            if engine.phase == .done { finish(); return }
            guard runner.run.request.autoAdvance, runner.resting else { return }
            try? await Task.sleep(for: .seconds(runner.restSeconds))
            if !Task.isCancelled { runner.advance() }
        }
    }

    private var header: some View {
        VStack(spacing: 12) {
            GlassEffectContainer {
                HStack(spacing: 10) {
                    Button { finish() } label: { Image(systemName: "xmark").font(.headline).frame(width: 22, height: 26) }
                        .buttonStyle(.glass).buttonBorderShape(.circle)
                        .accessibilityLabel(app.t("End session", "Terminar la sesión")).accessibilityIdentifier("end")
                    VStack(alignment: .leading, spacing: 1) {
                        Text(app.t(runner.question.spec.kind.label)).font(.subheadline.weight(.semibold)).lineLimit(1)
                        Text("\(min(engine.e + 1, engine.queue.count)) / \(engine.queue.count)").font(.footnote).monospacedDigit().foregroundStyle(Color.muted)
                            .contentTransition(.numericText())
                    }
                    Spacer()
                    if app.settings.showStats, !engine.attempts.isEmpty {
                        let right = engine.attempts.filter(\.ok).count
                        HStack(spacing: 10) {
                            Label("\(right)", systemImage: "checkmark").foregroundStyle(Color.good)
                            Label("\(engine.attempts.count - right)", systemImage: "xmark").foregroundStyle(Color.bad)
                        }
                        .labelStyle(Tally()).font(.subheadline.weight(.semibold)).monospacedDigit().contentTransition(.numericText())
                    }
                    if runner.run.request.showTimer { TimerChip(runner: runner) }
                }
            }
            GeometryReader { g in
                Capsule().fill(Color.ink.opacity(0.14))
                    .overlay(alignment: .leading) { Capsule().fill(Color.accent).frame(width: max(5, g.size.width * engine.progress)) }
            }
            .frame(height: 5)
            .accessibilityElement().accessibilityLabel(app.t("Session progress", "Progreso de la sesión")).accessibilityValue(Format.percent(engine.progress))
        }
        .padding(.top, 8)
    }

    @ViewBuilder private var controls: some View {
        GlassEffectContainer(spacing: 14) {
            VStack(spacing: 12) {
                if runner.resting {
                    if engine.phase == .feedback, let a = engine.current.last {
                        FeedbackBar(q: runner.question, a: a).glassEffectID("answer", in: glass)
                    }
                    Button { runner.advance() } label: { PrimaryLabel(text: app.t("Continue", "Continuar"), icon: "arrow.right") }
                        .primaryGlass().accessibilityIdentifier("continue")
                } else if engine.phase == .question {
                    pad.id(engine.step)
                }
            }
        }
        .transition(.blurReplace)
    }

    @ViewBuilder private var pad: some View {
        let q = runner.question
        switch q.input {
        case .card(let specials): CardPad(specials: specials) { runner.submit($0) }
        case .number(let range): NumberPad(range: range) { runner.submit($0) }
        case .cards, .options: ChoicePad(input: q.input) { runner.submit($0) }
        case .flash:
            if runner.asking {
                Button { withAnimation(.bouncy) { runner.reveal() } } label: { PrimaryLabel(text: app.t("Reveal", "Mostrar"), icon: "eye") }.primaryGlass()
            } else {
                Group {
                    if let c = q.solutionCard { CardFace(code: c, width: 110) } else { Text(q.solution).font(.display(64, .bold)) }
                }
                .padding(.bottom, 10).transition(.scale(scale: 0.6).combined(with: .opacity))
                HStack(spacing: 10) {
                    Key(height: 58) { runner.submit("missed") } label: { Label(app.t("Missed it", "No la sabía"), systemImage: "xmark").font(.headline).foregroundStyle(Color.bad) }
                    Key(height: 58) { runner.submit("known") } label: { Label(app.t("Knew it", "La sabía"), systemImage: "checkmark").font(.headline).foregroundStyle(Color.good) }
                }
            }
        }
    }
}

private struct Tally: LabelStyle {
    func makeBody(configuration: Configuration) -> some View { HStack(spacing: 3) { configuration.icon.imageScale(.small); configuration.title } }
}

/// Counts up, or down when there is a limit.
struct TimerChip: View {
    let runner: Runner
    @Environment(AppModel.self) private var app
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 15, paused: !runner.asking)) { _ in
            let e = runner.asking ? runner.elapsed : Double(runner.engine.current.last?.ms ?? 0) / 1000
            let limit = runner.engine.limit
            let shown = runner.asking ? (limit.map { max(0, $0 - e) } ?? e) : e
            let low = runner.asking && limit.map { $0 - e < min(3, $0 * 0.3) } ?? false
            Text(shown < 100 ? String(format: "%.1f", shown) : Format.time(shown * 1000))
                .font(.system(.headline, design: .rounded)).monospacedDigit()
                .foregroundStyle(low ? Color.bad : .ink)
                .frame(minWidth: 44).padding(.horizontal, 10).padding(.vertical, 9)
                .glassEffect(low ? .regular.tint(.bad.opacity(0.25)) : .regular)
        }
        .accessibilityLabel(app.t("Time", "Tiempo"))
    }
}

struct FeedbackBar: View {
    let q: Question, a: Attempt
    @Environment(AppModel.self) private var app
    @State private var shown = false
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            row
            if let note = q.note { Text(AcaanConfig.pick(note, app.lang)).font(.footnote).foregroundStyle(Color.muted) }
        }
        .padding(.horizontal, 18).padding(.vertical, 14)
        .glassEffect(.regular.tint((a.ok ? Color.good : .bad).opacity(0.22)), in: .rect(cornerRadius: 26, style: .continuous))
        .accessibilityElement(children: .contain)
        .onAppear { shown = true }
    }
    private var row: some View {
        HStack(spacing: 14) {
            Image(systemName: a.ok ? "checkmark.circle.fill" : "xmark.circle.fill").font(.system(size: 32))
                .foregroundStyle(a.ok ? Color.good : .bad)
                .symbolEffect(.bounce, value: shown)
            VStack(alignment: .leading, spacing: 1) {
                Text(a.ok ? app.t("Correct", "Correcto") : a.given == nil ? app.t("Out of time", "Se acabó el tiempo") : app.t("Not quite", "Incorrecto"))
                    .font(.headline).accessibilityIdentifier(a.ok ? "correct" : "wrong")
                if !a.ok, let g = a.given, g != "missed" {
                    Text(app.t("You said ", "Dijiste ") + app.answer(g, a.kind)).font(.subheadline).foregroundStyle(Color.muted)
                }
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 0) {
                Text(app.lang == .es && q.solution == "Blank" ? "Blanca" : q.solution).font(.display(q.solution.count > 8 ? 18 : 28, .bold)).multilineTextAlignment(.trailing)
                Text(Format.time(Double(a.ms))).font(.footnote).monospacedDigit().foregroundStyle(Color.muted)
            }
        }
    }
}

/// End of an ACAAN exercise: each stage with its answer, solution and time.
struct ExerciseSummary: View {
    let questions: [Question], attempts: [Attempt], speedScore: Bool
    @Environment(AppModel.self) private var app
    var body: some View {
        Panel(title: app.t("Exercise result", "Resultado del ejercicio")) {
            HStack(spacing: 18) {
                CardFace(code: questions[0].spec.card, width: 68)
                Figure(label: app.t("Time", "Tiempo"), value: Format.time(Double(attempts.reduce(0) { $0 + $1.ms })))
                Figure(label: app.t("Score", "Puntos"), value: String(Scoring.score(attempts, withSpeed: speedScore)))
            }
            ForEach(Array(zip(questions, attempts).enumerated()), id: \.offset) { _, pair in
                let (q, a) = pair
                Divider()
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Image(systemName: a.ok ? "checkmark" : "xmark").font(.headline).foregroundStyle(a.ok ? Color.good : .bad)
                        .accessibilityLabel(a.ok ? app.t("Correct", "Correcto") : app.t("Wrong", "Incorrecto"))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(app.t(q.spec.kind.label)).font(.headline)
                        if !a.ok { Text(app.t("You: ", "Tú: ") + app.answer(a.given, a.kind)).font(.subheadline).foregroundStyle(Color.muted) }
                    }
                    Spacer()
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(q.solution).font(.headline).multilineTextAlignment(.trailing)
                        Text(Format.time(Double(a.ms))).font(.footnote).monospacedDigit().foregroundStyle(Color.muted)
                    }
                }
                if let note = q.note { Text(AcaanConfig.pick(note, app.lang)).font(.footnote).foregroundStyle(Color.muted) }
            }
            Text(app.t("Number", "Número") + " \(questions[0].spec.num ?? 0)").font(.footnote).foregroundStyle(Color.muted)
        }
    }
}
