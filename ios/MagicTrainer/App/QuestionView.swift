import SwiftUI

/// The marked back. Pinch or double-tap to look closer, as the marks are small.
struct BackView: View {
    let code: String
    let exposure: Double?
    let revealed: Bool
    @Environment(AppModel.self) private var app
    @State private var image: UIImage?
    @State private var covered = false
    @State private var flipped = false
    @State private var zoom = 1.0
    @State private var offset = CGSize.zero
    @GestureState private var pinch = 1.0
    @GestureState private var drag = CGSize.zero

    var body: some View {
        GeometryReader { geo in
            let w = min(geo.size.width, geo.size.height / 1.4)
            let scale = max(1, min(6, zoom * pinch))
            ZStack {
                if flipped {
                    CardFace(code: code, width: w).rotation3DEffect(.degrees(180), axis: (0, 1, 0))
                } else {
                    back(w)
                        .scaleEffect(scale)
                        .offset(x: offset.width + drag.width, y: offset.height + drag.height)
                        .frame(width: w, height: w * 1.4)
                        .clipShape(.rect(cornerRadius: w * 0.05, style: .continuous))
                        .shadow(color: .black.opacity(0.35), radius: 16, y: 10)
                }
            }
            .rotation3DEffect(.degrees(flipped ? 180 : 0), axis: (0, 1, 0), perspective: 0.4)
            .frame(width: geo.size.width, height: geo.size.height)
            .contentShape(.rect)
            .gesture(MagnifyGesture()
                .updating($pinch) { v, s, _ in s = v.magnification }
                .onEnded { v in withAnimation(.snappy) { zoom = max(1, min(6, zoom * v.magnification)); settle(w) } })
            .simultaneousGesture(DragGesture()
                .updating($drag) { v, s, _ in if zoom > 1 { s = v.translation } }
                .onEnded { v in
                    guard zoom > 1 else { return }
                    offset.width += v.translation.width; offset.height += v.translation.height
                    withAnimation(.snappy) { settle(w) }
                })
            .onTapGesture(count: 2) { withAnimation(.bouncy) { if !flipped { zoom = zoom > 1 ? 1 : 2.6; offset = .zero } } }
            .onTapGesture { if revealed { withAnimation(.bouncy(duration: 0.6)) { reset(); flipped.toggle() } } }
        }
        .onAppear { image = Backs.image(code) }
        .task(id: revealed) {
            guard let exposure, !revealed else { return }
            try? await Task.sleep(for: .seconds(exposure))
            if !Task.isCancelled { withAnimation(.easeIn(duration: 0.25)) { covered = true } }
        }
        .onChange(of: revealed) { _, now in
            guard now else { return }
            covered = false
            withAnimation(.bouncy(duration: 0.65)) { reset(); flipped = true }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(revealed ? Card.spoken(code, app.lang) : app.t("Marked card back", "Dorso de carta marcada"))
        .accessibilityIdentifier("back")
    }

    @ViewBuilder private func back(_ w: CGFloat) -> some View {
        ZStack {
            if let image { Image(uiImage: image).resizable().interpolation(.high).blur(radius: covered ? 34 : 0) }
            else {
                Color.panel
                Text(app.t("Image missing", "Falta la imagen")).foregroundStyle(Color.muted)
            }
            if covered {
                Label(app.t("Time to look is over", "Se acabó el tiempo para mirar"), systemImage: "eye.slash.fill")
                    .font(.subheadline.weight(.semibold)).padding(.horizontal, 14).padding(.vertical, 10).glassEffect()
            }
        }
        .frame(width: w, height: w * 1.4)
    }
    private func reset() { zoom = 1; offset = .zero }
    /// Keeps the zoomed picture covering its frame.
    private func settle(_ w: CGFloat) {
        let x = w * (zoom - 1) / 2, y = w * 1.4 * (zoom - 1) / 2
        offset = CGSize(width: max(-x, min(x, offset.width)), height: max(-y, min(y, offset.height)))
    }
}

struct QuestionDisplay: View {
    let q: Question
    let revealed: Bool
    @Environment(AppModel.self) private var app

    var body: some View {
        switch q.display {
        case .back(let exposure):
            BackView(code: q.spec.card, exposure: exposure, revealed: revealed)
        case .card:
            CardFace(code: q.spec.card, width: 150)
        case .number(let n):
            Text(String(n)).font(.display(130, .bold)).monospacedDigit()
                .accessibilityIdentifier("position")
        case .pair(let a, let b):
            HStack(spacing: 18) {
                CardFace(code: a, width: 108)
                Image(systemName: app.settings.mnemonica.diffMode == .forward ? "arrow.right" : "arrow.left.and.right").font(.title2).foregroundStyle(Color.muted)
                CardFace(code: b, width: 108)
            }
        case .sequence(let positions):
            HStack(spacing: 8) {
                ForEach(positions, id: \.self) { p in
                    let gap = p == q.pos
                    VStack(spacing: 8) {
                        CardFace(code: app.stack.card(at: p), width: gap ? 66 : 58, hidden: gap && !revealed)
                        Text(String(p)).font(.footnote.weight(gap ? .bold : .regular)).monospacedDigit().foregroundStyle(gap ? Color.ink : .muted)
                    }
                }
            }
        case .acaan(let number, let showCard, let showPosition):
            HStack(spacing: 26) {
                CardFace(code: q.spec.card, width: 124, hidden: !showCard && !revealed)
                VStack(alignment: .leading, spacing: 4) {
                    Text(app.t("Number", "Número")).font(.subheadline).foregroundStyle(Color.muted)
                    Text(String(number)).font(.display(76, .bold)).monospacedDigit().accessibilityIdentifier("number")
                    if showPosition, let pos = q.pos {
                        Text(app.t("Card at \(pos)", "Carta en la \(pos)")).font(.headline).foregroundStyle(Color.muted)
                    }
                }
            }
        }
    }
}
