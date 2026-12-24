import SwiftUI

/// A card table at night. Primary actions have the colour of card stock.
extension Color {
    private static func pair(_ dark: UInt32, _ light: UInt32) -> Color {
        func ui(_ h: UInt32) -> UIColor {
            UIColor(red: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1)
        }
        return Color(UIColor { $0.userInterfaceStyle == .dark ? ui(dark) : ui(light) })
    }
    static let ink = pair(0xF1EDE2, 0x17211D)
    static let muted = pair(0xA9B6B0, 0x4F5B55)
    static let accent = pair(0xF1EAD8, 0x17392E)
    static let accentInk = pair(0x17211D, 0xFBF8EF)
    static let good = pair(0x4CC38A, 0x0F7A50)
    static let bad = pair(0xF27A7A, 0xBD2B35)
    static let warn = pair(0xE5B34A, 0x835B00)
    static let panel = pair(0x15211D, 0xFFFFFF)
    static let line = pair(0x2C3A35, 0xD5D1C3)
    static let chartLine = pair(0x338CED, 0x257DE0)
    static let felt0 = pair(0x0A1110, 0xF1EFE7)
    static let felt1 = pair(0x12342B, 0xDDE8DC)
    static let felt2 = pair(0x14234F, 0xDCE2F0)
    static let felt3 = pair(0x0E1D1A, 0xF6F1E2)
    static let cardStock = Color(red: 0.985, green: 0.975, blue: 0.945)
    static let cardRed = Color(red: 0.76, green: 0.12, blue: 0.16)
    static let cardBlack = Color(red: 0.09, green: 0.11, blue: 0.11)
}

extension Font {
    static func display(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font { .system(size: size, weight: weight, design: .serif) }
}

/// Slow green and midnight-blue light behind the glass, so the glass has something to bend.
struct Felt: View {
    var animated = true
    @Environment(\.motion) private var motion
    @Environment(\.scenePhase) private var phase
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 20, paused: !animated || !motion || phase != .active)) { c in
            let t = c.date.timeIntervalSinceReferenceDate * 0.22
            let x = Float(sin(t)) * 0.16, y = Float(cos(t * 0.8)) * 0.13
            MeshGradient(width: 3, height: 3, points: [
                [0, 0], [0.5 + x, 0], [1, 0],
                [0, 0.45 - y], [0.5 - x, 0.42 + y], [1, 0.5 + y],
                [0, 1], [0.5 + x, 1], [1, 1],
            ], colors: [.felt1, .felt3, .felt2, .felt3, .felt1, .felt0, .felt0, .felt2, .felt3])
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

struct Panel<Content: View>: View {
    var title: String?
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let title { Text(title).font(.system(.title3, design: .serif, weight: .semibold)).accessibilityAddTraits(.isHeader) }
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .background(Color.panel.opacity(0.72), in: .rect(cornerRadius: 26, style: .continuous))
    }
}

struct Figure: View {
    let label: String, value: String
    var note: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value).font(.system(.title2, design: .serif, weight: .semibold)).monospacedDigit().contentTransition(.numericText())
                .lineLimit(1).minimumScaleFactor(0.6)
            Text(label).font(.subheadline).foregroundStyle(Color.muted)
            if let note { Text(note).font(.caption).foregroundStyle(Color.muted) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}
struct Figures<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 16) { content }
    }
}

struct PrimaryLabel: View {
    let text: String
    var icon: String?
    @Environment(\.isEnabled) private var enabled
    var body: some View {
        HStack(spacing: 8) {
            if let icon { Image(systemName: icon) }
            Text(text)
        }
        .font(.headline)
        .foregroundStyle(enabled ? Color.accentInk : .muted)
        .frame(maxWidth: .infinity, minHeight: 34)
    }
}
extension View {
    /// The one prominent action of a screen.
    func primaryGlass() -> some View { buttonStyle(.glassProminent).tint(.accent).controlSize(.large) }
    func felt(animated: Bool = false) -> some View {
        scrollContentBackground(.hidden).background { Felt(animated: animated) }.foregroundStyle(Color.ink)
    }
}

/// A playing card face, drawn so it's sharp at any size.
struct CardFace: View {
    let code: String
    var width: CGFloat = 120
    var hidden = false
    @Environment(AppModel.self) private var app
    var body: some View {
        let c = Card.parse(code)
        ZStack {
            RoundedRectangle(cornerRadius: width * 0.09, style: .continuous)
                .fill(hidden ? AnyShapeStyle(LinearGradient(colors: [Color(red: 0.1, green: 0.17, blue: 0.4), Color(red: 0.05, green: 0.09, blue: 0.25)], startPoint: .topLeading, endPoint: .bottomTrailing))
                             : AnyShapeStyle(Color.cardStock))
            if hidden {
                Image(systemName: "suit.spade.fill").font(.system(size: width * 0.3)).foregroundStyle(.white.opacity(0.18))
            } else if let c {
                let color = c.suit.isRed ? Color.cardRed : .cardBlack
                VStack(spacing: width * 0.03) {
                    Text(c.value).font(.display(width * 0.46, .bold)).fixedSize()
                    Image(systemName: c.suit.icon).font(.system(size: width * 0.34))
                }
                .foregroundStyle(color)
            } else {
                Text(Card.label(code, app.lang)).font(.display(width * 0.2)).foregroundStyle(Color.cardBlack).minimumScaleFactor(0.5).padding(6)
            }
        }
        .frame(width: width, height: width * 1.4)
        .shadow(color: .black.opacity(0.28), radius: width * 0.06, y: width * 0.04)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(hidden ? app.t("Hidden card", "Carta oculta") : Card.spoken(code, app.lang))
    }
}

enum Backs {
    /// Photo of the marked back, from the folder shared with the web app (public/cards).
    static func image(_ code: String) -> UIImage? {
        Bundle.main.url(forResource: code, withExtension: "jpeg", subdirectory: "cards").flatMap { UIImage(contentsOfFile: $0.path) }
    }
}

enum Labels {
    static func module(_ m: ModuleID) -> Phrase {
        switch m {
        case .butterfly: Phrase("Butterfly", "Butterfly")
        case .mnemonica: Phrase("Mnemonica", "Mnemónica")
        case .acaan: Phrase("ACAAN", "ACAAN")
        case .custom: Phrase("Custom", "A medida")
        }
    }
    static func icon(_ m: ModuleID) -> String {
        switch m { case .butterfly: "eye.fill"; case .mnemonica: "square.stack.3d.up.fill"; case .acaan: "wand.and.stars"; case .custom: "slider.horizontal.3" }
    }
    static func mode(_ m: String) -> Phrase {
        [
            "identify": Phrase("Identification", "Identificación"), "flashcard": Phrase("Flashcards", "Tarjetas"),
            "choice": Phrase("Multiple choice", "Opción múltiple"), "typed": Phrase("Active recall", "Recuerdo activo"),
            "timed": Phrase("Timed recall", "Contrarreloj"), "challenge": Phrase("Challenge", "Desafío"),
            "practice": Phrase("Practice", "Práctica"), "speed": Phrase("Speed", "Velocidad"), "accuracy": Phrase("Accuracy", "Precisión"),
            "review": Phrase("Mistake review", "Repaso de errores"), "custom": Phrase("Custom session", "Sesión a medida"),
        ][m] ?? Phrase(m, m)
    }
    static func difficulty(_ d: Difficulty) -> Phrase {
        switch d { case .easy: Phrase("Easy", "Fácil"); case .normal: Phrase("Normal", "Normal"); case .hard: Phrase("Hard", "Difícil") }
    }
}
extension AppModel {
    /// What a question was about, without giving the answer: "27", "4♣", "4♣ → 9♦".
    func item(_ s: QuestionSpec) -> String {
        if s.kind == .numberToCard || s.kind == .missing { return stack.position(of: s.card).map(String.init) ?? "–" }
        let c = Card.label(s.card, lang)
        if let o = s.other { return "\(c) → \(Card.label(o, lang))" }
        return s.num.map { "\(c) · \($0)" } ?? c
    }
    func answer(_ a: String?, _ kind: Kind) -> String {
        guard let a else { return t("Out of time", "Sin tiempo") }
        if a == "known" { return t("Known", "La sabía") }
        if a == "missed" { return t("Not known", "No la sabía") }
        if kind == .handling { return config.acaan.handlingOptions.first { $0.id == a }.map { AcaanConfig.pick($0.label, lang) } ?? a }
        return Card.label(a, lang)
    }
}
