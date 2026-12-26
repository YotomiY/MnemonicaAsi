import SwiftUI

@main
struct MagicTrainerApp: App {
    @State private var app = AppModel()
    var body: some Scene {
        WindowGroup { RootView().environment(app) }
    }
}

struct RootView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var phase

    var body: some View {
        @Bindable var app = app
        TabView(selection: $app.tab) {
            Tab(app.t("Train", "Entrenar"), systemImage: "suit.spade.fill", value: AppModel.TabID.train) { HomeView() }
            Tab(app.t("Library", "Biblioteca"), systemImage: "books.vertical.fill", value: AppModel.TabID.library) { LibraryView() }
            Tab(app.t("Stack", "Baraja"), systemImage: "square.stack.3d.up.fill", value: AppModel.TabID.stack) { ExplorerView() }
            Tab(app.t("Progress", "Progreso"), systemImage: "chart.line.uptrend.xyaxis", value: AppModel.TabID.stats) { StatsView() }
            Tab(app.t("Settings", "Ajustes"), systemImage: "gearshape.fill", value: AppModel.TabID.settings) { SettingsView() }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .tint(.accent)
        .fullScreenCover(item: $app.flow) { flow in
            SessionFlowView(flow: flow)
                .environment(app)
                .modifier(Look(app: app, reduceMotion: reduceMotion))
        }
        .modifier(Look(app: app, reduceMotion: reduceMotion))
        .onOpenURL { app.receive([$0]) }
        // Opening the app and leaving it, and every minute in between for changes made on the website.
        .task(id: phase) {
            if phase == .background { await app.sync.now(); return }
            while phase == .active && !Task.isCancelled {
                Task { await app.sync.now() }
                try? await Task.sleep(for: .seconds(60))
            }
        }
        .alert(app.alert ?? "", isPresented: Binding { app.alert != nil } set: { if !$0 { app.alert = nil } }) {
            Button("OK") {}
        }
    }
}

/// Theme, language and the animation setting. Covers need it again: they don't inherit it.
struct Look: ViewModifier {
    let app: AppModel, reduceMotion: Bool
    func body(content: Content) -> some View {
        let motion = app.settings.animations && !reduceMotion
        content
            .preferredColorScheme(app.settings.theme == .system ? nil : app.settings.theme == .dark ? .dark : .light)
            .environment(\.locale, Locale(identifier: app.settings.lang.rawValue))
            .environment(\.motion, motion)
            .transaction { if !motion { $0.animation = nil } }
    }
}

extension EnvironmentValues {
    /// False when animations are off in the app or in iOS.
    @Entry var motion = true
}
