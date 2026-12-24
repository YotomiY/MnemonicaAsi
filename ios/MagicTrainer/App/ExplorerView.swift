import SwiftUI

/// The whole stack: browse, search, compare two cards, or hide the faces to test yourself.
struct ExplorerView: View {
    @Environment(AppModel.self) private var app
    @State private var query = ""
    @State private var picked: [Int] = []
    @State private var hide = false
    @State private var shown: Set<Int> = []

    var body: some View {
        let stack = app.stack, q = query.trimmingCharacters(in: .whitespaces)
        NavigationStack {
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 62), spacing: 8)], spacing: 14) {
                    ForEach(1...52, id: \.self) { pos in
                        let code = stack.card(at: pos), covered = hide && !shown.contains(pos)
                        let hit = q.isEmpty || String(pos) == q || Card.matches(code, q)
                        Button { tap(pos) } label: {
                            VStack(spacing: 5) {
                                ZStack {
                                    CardFace(code: code, width: 54, hidden: true).opacity(covered ? 1 : 0)
                                    CardFace(code: code, width: 54).rotation3DEffect(.degrees(180), axis: (0, 1, 0)).opacity(covered ? 0 : 1)
                                }
                                .rotation3DEffect(.degrees(covered ? 0 : 180), axis: (0, 1, 0), perspective: 0.5)
                                Text(String(pos)).font(.footnote.weight(.semibold)).monospacedDigit()
                            }
                            .padding(5)
                            .background { if picked.contains(pos) { RoundedRectangle(cornerRadius: 12).fill(Color.accent.opacity(0.22)).stroke(Color.accent, lineWidth: 2) } }
                        }
                        .buttonStyle(.plain)
                        .opacity(hit ? 1 : 0.13).scaleEffect(hit ? 1 : 0.92)
                        .accessibilityElement()
                        .accessibilityLabel(covered ? app.t("Position \(pos)", "Posición \(pos)") : "\(pos), \(Card.spoken(code, app.lang))")
                        .accessibilityAddTraits(picked.contains(pos) ? [.isButton, .isSelected] : .isButton)
                    }
                }
                .padding(.horizontal, 14).padding(.bottom, 30)
                .animation(.smooth(duration: 0.3), value: q)
            }
            .felt()
            .navigationTitle(app.t("Stack", "Baraja"))
            .searchable(text: $query, prompt: app.t("KS, 10 of hearts, 27", "KS, 10 de corazones, 27"))
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { withAnimation(.bouncy(duration: 0.6)) { hide.toggle(); shown = []; picked = [] } } label: {
                        Label(hide ? app.t("Show cards", "Mostrar cartas") : app.t("Hide cards", "Ocultar cartas"), systemImage: hide ? "eye" : "eye.slash")
                            .contentTransition(.symbolEffect(.replace))
                    }
                }
            }
            .safeAreaInset(edge: .bottom) { if let a = picked.first { info(a, picked.dropFirst().first).transition(.move(edge: .bottom).combined(with: .opacity)) } }
        }
    }
    private func tap(_ pos: Int) {
        withAnimation(.bouncy(duration: 0.5)) {
            if hide, !shown.contains(pos) { shown.insert(pos) }
            else if picked.contains(pos) { picked.removeAll { $0 == pos } }
            else { picked = Array(picked.suffix(1)) + [pos] }
        }
    }
    private func name(_ p: Int) -> String { "\(Card.label(app.stack.card(at: p), app.lang)) (\(p))" }
    private func info(_ a: Int, _ b: Int?) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if let b {
                Text("\(name(a)) → \(name(b))").font(.display(22)).monospacedDigit()
                Text(app.t("Forward \(Stack.difference(a, b, .forward)) · backward \(Stack.difference(b, a, .forward))",
                           "Hacia delante \(Stack.difference(a, b, .forward)) · hacia atrás \(Stack.difference(b, a, .forward))"))
            } else {
                Text(name(a)).font(.display(22)).monospacedDigit()
                Text(app.t("Before \(name(Stack.wrap(a - 1))) · after \(name(Stack.wrap(a + 1)))", "Antes \(name(Stack.wrap(a - 1))) · después \(name(Stack.wrap(a + 1)))"))
                Text(app.t("Tap another card to compare positions.", "Toca otra carta para comparar posiciones.")).font(.footnote).foregroundStyle(Color.muted)
            }
        }
        .monospacedDigit().contentTransition(.numericText())
        .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20).padding(.vertical, 14)
        .glassEffect(.regular, in: .rect(cornerRadius: 26, style: .continuous))
        .padding(.horizontal, 14).padding(.bottom, 8)
    }
}
