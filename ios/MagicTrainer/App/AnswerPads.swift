import SwiftUI

/// Glass key. The label keeps text contrast independent of what is behind it.
struct Key<Label: View>: View {
    var selected = false
    var height: CGFloat = 48
    var action: () -> Void
    @ViewBuilder var label: Label
    var body: some View {
        Button(action: action) {
            label.font(.system(size: 21, weight: .semibold, design: .rounded))
                .foregroundStyle(selected ? Color.accentInk : .ink)
                .frame(maxWidth: .infinity, minHeight: height)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .glassEffect(selected ? .regular.tint(.accent).interactive() : .regular.interactive(), in: .rect(cornerRadius: 15, style: .continuous))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

struct CardPad: View {
    let specials: [String]
    let submit: (String) -> Void
    @Environment(AppModel.self) private var app
    @State private var value: String?
    @State private var suit: Suit?
    @State private var special: String?
    private var answer: String? { special ?? value.flatMap { v in suit.map { v + $0.rawValue } } }

    var body: some View {
        GlassEffectContainer(spacing: 4) {
            VStack(spacing: 7) {
                ForEach([Array(Card.values.prefix(7)), Array(Card.values.dropFirst(7))], id: \.self) { row in
                    HStack(spacing: 6) {
                        ForEach(row, id: \.self) { v in
                            Key(selected: value == v) { pick(v, suit) } label: { Text(v) }.accessibilityIdentifier("value-\(v)")
                        }
                    }
                }
                HStack(spacing: 6) {
                    ForEach(Suit.allCases, id: \.self) { s in
                        Key(selected: suit == s, height: 52) { pick(value, s) } label: {
                            Image(systemName: s.icon).foregroundStyle(suit == s ? Color.accentInk : s.isRed ? .bad : .ink)
                        }
                        .accessibilityLabel(app.t(s.name)).accessibilityIdentifier("suit-\(s.rawValue)")
                    }
                }
                if !specials.isEmpty {
                    HStack(spacing: 6) {
                        ForEach(specials, id: \.self) { x in
                            Key(selected: special == x, height: 42) {
                                withAnimation(.snappy(duration: 0.2)) { special = x; value = nil; suit = nil }
                                if app.settings.autoSubmit { submit(x) }
                            } label: { Text(Card.label(x, app.lang)).font(.subheadline.weight(.semibold)) }
                        }
                    }
                }
            }
        }
        if !app.settings.autoSubmit {
            Button { if let answer { submit(answer) } } label: {
                PrimaryLabel(text: answer.map { app.t("Answer \(Card.label($0, app.lang))", "Responder \(Card.label($0, app.lang))") } ?? app.t("Answer", "Responder"))
                    .contentTransition(.numericText())
            }
            .primaryGlass().disabled(answer == nil).accessibilityIdentifier("submit")
        }
    }
    private func pick(_ v: String?, _ s: Suit?) {
        withAnimation(.snappy(duration: 0.2)) { special = nil; value = v; suit = s }
        if app.settings.autoSubmit, let v, let s { submit(v + s.rawValue) }
    }
}

struct NumberPad: View {
    let range: ClosedRange<Int>
    /// Returns false when the number is outside the range.
    let submit: (String) -> Bool
    @Environment(AppModel.self) private var app
    @State private var text = ""
    @State private var rejected = 0

    var body: some View {
        VStack(spacing: 10) {
            Text(text.isEmpty ? "\(range.lowerBound)–\(range.upperBound)" : text)
                .font(.display(text.isEmpty ? 22 : 40)).monospacedDigit().contentTransition(.numericText())
                .foregroundStyle(text.isEmpty ? Color.muted : .ink)
                .frame(height: 46)
                .phaseAnimator([0.0, 10, -8, 5, 0], trigger: rejected) { v, x in v.offset(x: x) } animation: { _ in .linear(duration: 0.06) }
                .accessibilityLabel(app.t("Your answer", "Tu respuesta")).accessibilityValue(text)
            GlassEffectContainer(spacing: 4) {
                VStack(spacing: 7) {
                    ForEach([1, 4, 7], id: \.self) { row in
                        HStack(spacing: 7) { ForEach(row..<row + 3, id: \.self) { digit($0) } }
                    }
                    HStack(spacing: 7) {
                        Key { withAnimation(.snappy) { text = String(text.dropLast()) } } label: { Image(systemName: "delete.left") }
                            .accessibilityLabel(app.t("Delete", "Borrar"))
                        digit(0)
                        Key(selected: !text.isEmpty) { send() } label: { Image(systemName: "checkmark") }
                            .disabled(text.isEmpty).accessibilityLabel(app.t("Answer", "Responder")).accessibilityIdentifier("submit")
                    }
                }
            }
            .frame(maxWidth: 340)
        }
        .sensoryFeedback(trigger: rejected) { _, _ in app.settings.haptics ? .error : nil }
    }
    private func digit(_ d: Int) -> some View {
        Key { if text.count < 2 { withAnimation(.snappy(duration: 0.18)) { text += String(d) } } } label: { Text(String(d)) }
            .accessibilityIdentifier("digit-\(d)")
    }
    private func send() {
        guard !text.isEmpty else { return }
        if !submit(text) { rejected += 1; withAnimation(.snappy) { text = "" } }
    }
}

struct ChoicePad: View {
    let input: Question.Input
    let submit: (String) -> Void
    var body: some View {
        GlassEffectContainer(spacing: 6) {
            switch input {
            case .cards(let codes):
                HStack(spacing: 10) {
                    ForEach(codes, id: \.self) { c in
                        Button { submit(c) } label: { CardFace(code: c, width: 72).padding(6) }
                            .buttonStyle(.plain)
                            .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 16, style: .continuous))
                            .accessibilityIdentifier("choice-\(c)")
                    }
                }
            case .options(let options):
                let short = options.allSatisfy { $0.label.count < 4 }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: short ? 2 : 1), spacing: 8) {
                    ForEach(options) { o in
                        Key(height: 56) { submit(o.id) } label: { Text(o.label).multilineTextAlignment(.center).font(short ? .title3.weight(.semibold) : .headline).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 12).padding(.vertical, 6) }
                            .accessibilityIdentifier("option-\(o.id)")
                    }
                }
            default: EmptyView()
            }
        }
    }
}
