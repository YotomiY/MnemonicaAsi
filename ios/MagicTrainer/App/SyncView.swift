import SwiftUI

/// Settings → Sync: signing in, and how it is going.
struct SyncView: View {
    @Environment(AppModel.self) private var app
    @State private var site = ""
    @State private var email = ""
    @State private var password = ""
    @State private var working = false
    @State private var wrong: Phrase?
    @State private var leaving = false
    @FocusState private var focus: Field?
    private enum Field { case site, email, password }

    private var sync: SyncModel { app.sync }

    var body: some View {
        @Bindable var sync = app.sync
        Form {
            if let who = sync.who {
                Section {
                    LabeledContent(app.t("Website", "Web"), value: who.site)
                    LabeledContent(app.t("Account", "Cuenta"), value: who.email)
                    status
                    if !sync.needsPassword {
                        Button { Task { await sync.now() } } label: { Label(app.t("Sync now", "Sincronizar ahora"), systemImage: "arrow.triangle.2.circlepath") }.disabled(sync.busy)
                    }
                } footer: {
                    Text(app.t("Your library, its PDFs and your training history. It syncs by itself when you open the app and after each change. Settings, stack order and ACAAN rules are separate on each.",
                               "Tu biblioteca, sus PDF y tu historial. Se sincroniza solo al abrir la app y después de cada cambio. Los ajustes, el orden de la baraja y las reglas del ACAAN son propios de cada uno."))
                }
                if sync.needsPassword { form(again: true) }
                Section {
                    Toggle(app.t("Keep all PDFs on this iPhone", "Tener todos los PDF en este iPhone"), isOn: $sync.keepAll)
                    Toggle(app.t("Use mobile data for PDFs", "Usar datos móviles para los PDF"), isOn: $sync.cellular)
                } header: { Text("PDF") } footer: {
                    Text(app.t("When off, each PDF downloads the first time you open it. The free Supabase plan stores 1 GB, and up to 50 MB per PDF.",
                               "Si no, cada PDF se descarga al abrirlo por primera vez. El plan gratuito de Supabase guarda 1 GB, y hasta 50 MB por PDF."))
                }
                if !sync.tooLarge.isEmpty {
                    Section(app.t("On this iPhone only: over 50 MB", "Solo en este iPhone: más de 50 MB")) {
                        ForEach(sync.tooLarge, id: \.self) { Text(app.library.lib.byId[$0]?.name ?? "?") }
                    }
                }
                Section {
                    Button(role: .destructive) { leaving = true } label: { Text(app.t("Sign out", "Cerrar sesión")).foregroundStyle(Color.bad) }
                }
            } else {
                Section {
                    Text(app.t("Sign in with your website account. Your library, book PDFs and training history are then the same on both.",
                               "Inicia sesión con tu cuenta de la web. Tu biblioteca, los PDF y el historial serán los mismos en ambos."))
                }
                form(again: false)
            }
        }
        .felt()
        .tint(.good)
        .navigationTitle(app.t("Sync", "Sincronización"))
        .navigationBarTitleDisplayMode(.inline)
        .onAppear(perform: fill)
        .onChange(of: sync.suggested) { fill() }
        .confirmationDialog(app.t("Sign out? What is on this iPhone stays, and changes stop syncing.", "¿Cerrar sesión? Lo que hay en este iPhone se queda y los cambios dejan de sincronizarse."), isPresented: $leaving, titleVisibility: .visible) {
            Button(app.t("Sign out", "Cerrar sesión"), role: .destructive) { Task { await sync.signOut() } }
        }
    }

    @ViewBuilder private var status: some View {
        if let p = sync.problem { Text(app.t(p)).foregroundStyle(sync.stuck ? Color.bad : Color.warn) }
        else if sync.busy { working(app.t("Syncing…", "Sincronizando…")) }
        else if !sync.moving.isEmpty {
            let up = sync.moving.values.contains(true)
            working(up ? app.t("Sending PDFs…", "Enviando PDF…") : app.t("Downloading PDFs…", "Descargando PDF…"))
        } else if let d = sync.last {
            LabeledContent(app.t("Last sync", "Última sincronización")) { Text(d, format: .relative(presentation: .named)) }
        }
        if sync.waitsForWifi && sync.problem == nil {
            Text(app.t("Some PDFs are waiting for Wi-Fi.", "Algunos PDF esperan una red Wi-Fi.")).foregroundStyle(Color.muted)
        }
    }
    private func working(_ s: String) -> some View { HStack(spacing: 10) { ProgressView(); Text(s) } }

    private func form(again: Bool) -> some View {
        Section {
            TextField(app.t("Website address", "Dirección de la web"), text: $site, prompt: Text("my-site.vercel.app"))
                .keyboardType(.URL).textContentType(.URL).focused($focus, equals: .site).submitLabel(.next).onSubmit { focus = .email }
                .accessibilityIdentifier("sync-site")
            TextField(app.t("Email", "Correo"), text: $email).keyboardType(.emailAddress).textContentType(.username)
                .focused($focus, equals: .email).submitLabel(.next).onSubmit { focus = .password }.accessibilityIdentifier("sync-email")
            SecureField(app.t("Password", "Contraseña"), text: $password).textContentType(.password)
                .focused($focus, equals: .password).submitLabel(.go).onSubmit(signIn).accessibilityIdentifier("sync-password")
            if let wrong { Text(app.t(wrong)).foregroundStyle(Color.bad).accessibilityIdentifier("sync-error") }
            Button(action: signIn) { if working { working(app.t("Signing in…", "Iniciando sesión…")) } else { Text(app.t("Sign in", "Iniciar sesión")) } }
                .disabled(working || site.isEmpty || email.isEmpty || password.isEmpty).accessibilityIdentifier("sync-sign-in")
        } header: { if again { Text(app.t("Sign in again", "Inicia sesión de nuevo")) } } footer: {
            if !again {
                Text(app.t("The address you see in the browser. No account yet? Create it on the website first. If the entries here are also there, nothing is duplicated.",
                           "La dirección que ves en el navegador. ¿Aún no tienes cuenta? Créala antes en la web. Si las entradas de aquí también están allí, no se duplica nada."))
            }
        }
        .textInputAutocapitalization(.never).autocorrectionDisabled()
    }
    private func fill() {
        if let s = sync.suggested, sync.who == nil { site = s; sync.suggested = nil }
        else if let who = sync.who { site = who.site; email = who.email }
    }
    private func signIn() {
        guard !working, !site.isEmpty, !email.isEmpty, !password.isEmpty else { return }
        focus = nil; wrong = nil; working = true
        Task {
            defer { working = false }
            do { try await sync.signIn(site: site, email: email, password: password); password = "" }
            catch { wrong = (error as? CloudError)?.message ?? Phrase(error.localizedDescription, error.localizedDescription) }
        }
    }
}
