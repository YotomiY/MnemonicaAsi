import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// The website account this iPhone is signed in to.
struct CloudAccount: Codable, Equatable {
    /// The website, as shown to the person.
    var site: String
    /// Its Supabase project and publishable key.
    var url: URL
    var key: String
    var user: String
    var email: String
    var access: String
    var refresh: String
    var expires: Date
    /// What is remembered about a sync belongs to one account of one project.
    var owner: String { "\(url.host ?? "")/\(user)" }
}

enum CloudError: Error, Equatable {
    case badSite, noAccounts, wrongPassword, signedOut, waiting, noTable, tooLarge, offline, server(String)
    var message: Phrase {
        switch self {
        case .badSite: Phrase("Card Magic was not found at this address. Copy it from the browser, and check that the latest version is deployed.", "No se encontró Card Magic en esta dirección. Cópiala del navegador y comprueba que está desplegada la última versión.")
        case .noAccounts: Phrase("This website runs without accounts, so there is nothing to sync with. Connect it to Supabase first.", "Esta web funciona sin cuentas, así que no hay con qué sincronizar. Conéctala antes a Supabase.")
        case .wrongPassword: Phrase("Wrong email or password.", "Correo o contraseña incorrectos.")
        case .signedOut: Phrase("Sign in again to continue syncing.", "Inicia sesión de nuevo para seguir sincronizando.")
        case .waiting: Phrase("This account is waiting for approval by the website's administrator.", "Esta cuenta espera la aprobación del administrador de la web.")
        case .noTable: Phrase("The database needs supabase/migrations/0002_library.sql. Run it in Supabase → SQL Editor.", "A la base de datos le falta supabase/migrations/0002_library.sql. Ejecútalo en Supabase → SQL Editor.")
        case .tooLarge: Phrase("PDFs over 50 MB can't be stored online.", "Los PDF de más de 50 MB no se pueden guardar en línea.")
        case .offline: Phrase("No connection. Changes are kept and sync later.", "Sin conexión. Los cambios se guardan y se sincronizan después.")
        case .server(let s): Phrase("The server answered: \(s)", "El servidor respondió: \(s)")
        }
    }
}

/// Talks to the website's Supabase project, with the same tables and rules as the browser.
actor Cloud {
    static let maxFile = 50 * 1024 * 1024
    struct RemoteFile: Codable, Equatable { var version: String; var size: Int }

    private(set) var account: CloudAccount
    /// Called with every new token, because the old one stops working.
    private let renewed: @Sendable (CloudAccount) -> Void
    private var renewing: Task<CloudAccount, Error>?
    init(_ a: CloudAccount, renewed: @escaping @Sendable (CloudAccount) -> Void) { account = a; self.renewed = renewed }

    // MARK: Signing in

    /// "my-site.vercel.app", with or without https:// and a path.
    static func site(_ typed: String) -> URL? {
        var s = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.contains("://") { s = "https://" + s }
        guard var c = URLComponents(string: s), let host = c.host, !host.isEmpty, c.scheme == "https" || ["localhost", "127.0.0.1"].contains(host) else { return nil }
        c.path = ""; c.query = nil; c.fragment = nil; c.user = nil; c.password = nil
        return c.url
    }
    private struct Site: Decodable { var app: String; var url: URL?; var key: String? }
    private struct Tokens: Decodable {
        struct User: Decodable { var id: String; var email: String? }
        var access_token: String; var refresh_token: String; var expires_in: Double; var user: User
    }

    static func signIn(site typed: String, email: String, password: String) async throws -> CloudAccount {
        guard let base = site(typed) else { throw CloudError.badSite }
        let (data, _) = try await load(URLRequest(url: base.appendingPathComponent("auth/app")))
        guard let s = try? JSONDecoder().decode(Site.self, from: data), s.app == "card-magic" else { throw CloudError.badSite }
        guard let url = s.url, let key = s.key else { throw CloudError.noAccounts }
        let t = try await token(url, key, "password", ["email": email.trimmingCharacters(in: .whitespacesAndNewlines), "password": password], refused: .wrongPassword)
        return CloudAccount(site: base.host.map { $0 + (base.port.map { ":\($0)" } ?? "") } ?? typed, url: url, key: key, user: t.user.id, email: t.user.email ?? email,
                            access: t.access_token, refresh: t.refresh_token, expires: Date().addingTimeInterval(t.expires_in))
    }
    private static func token(_ url: URL, _ key: String, _ grant: String, _ body: [String: String], refused: CloudError) async throws -> Tokens {
        var c = URLComponents(url: url.appendingPathComponent("auth/v1/token"), resolvingAgainstBaseURL: false)!
        c.queryItems = [URLQueryItem(name: "grant_type", value: grant)]
        var r = URLRequest(url: c.url!)
        r.httpMethod = "POST"
        r.setValue(key, forHTTPHeaderField: "apikey")
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try JSONEncoder().encode(body)
        let (data, code) = try await load(r)
        if code == 400 || code == 401 || code == 403 { throw refused }
        guard code == 200, let t = try? JSONDecoder().decode(Tokens.self, from: data) else { throw failure(data, code) }
        return t
    }
    func signOut() async {
        _ = try? await send("POST", "auth/v1/logout", [URLQueryItem(name: "scope", value: "local")])
    }

    /// One at a time: a refresh token works once.
    private func fresh(force: Bool = false) async throws -> CloudAccount {
        if let renewing { return try await renewing.value }
        if !force, account.expires.timeIntervalSinceNow > 60 { return account }
        let a = account
        let task = Task { () throws -> CloudAccount in
            let t = try await Self.token(a.url, a.key, "refresh_token", ["refresh_token": a.refresh], refused: .signedOut)
            var n = a
            n.access = t.access_token; n.refresh = t.refresh_token; n.expires = Date().addingTimeInterval(t.expires_in)
            return n
        }
        renewing = task
        defer { renewing = nil }
        account = try await task.value
        renewed(account)
        return account
    }

    // MARK: Requests

    private static func load(_ r: URLRequest) async throws -> (Data, Int) {
        do {
            let (d, res) = try await URLSession.shared.data(for: r)
            return (d, (res as? HTTPURLResponse)?.statusCode ?? 0)
        } catch let e as URLError { throw e.code == .cancelled ? CancellationError() : CloudError.offline }
    }
    private static func failure(_ data: Data, _ code: Int) -> CloudError {
        let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        let text = (j["message"] ?? j["msg"] ?? j["error_description"] ?? j["error"]) as? String ?? "HTTP \(code)"
        if j["code"] as? String == "PGRST205" || text.contains("library_items") && code == 404 || text.contains("Bucket not found") { return .noTable }
        return code == 413 || text.contains("exceeded the maximum") ? .tooLarge : .server(text)
    }
    private func request(_ method: String, _ path: String, _ query: [URLQueryItem], _ a: CloudAccount) -> URLRequest {
        var c = URLComponents(url: a.url.appendingPathComponent(path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { c.queryItems = query }
        var r = URLRequest(url: c.url!)
        r.httpMethod = method
        r.setValue(a.key, forHTTPHeaderField: "apikey")
        r.setValue("Bearer " + a.access, forHTTPHeaderField: "Authorization")
        return r
    }
    /// Sends once, and once more with a new token when the old one was refused.
    private func authorized<T>(_ go: (CloudAccount) async throws -> (T, Int)) async throws -> (T, Int) {
        let first = try await go(try await fresh())
        return first.1 == 401 ? try await go(try await fresh(force: true)) : first
    }
    @discardableResult
    private func send(_ method: String, _ path: String, _ query: [URLQueryItem] = [], body: Data? = nil, prefer: String? = nil) async throws -> Data {
        let (data, code) = try await authorized { a in
            var r = self.request(method, path, query, a)
            if let body { r.httpBody = body; r.setValue("application/json", forHTTPHeaderField: "Content-Type") }
            if let prefer { r.setValue(prefer, forHTTPHeaderField: "Prefer") }
            return try await Self.load(r)
        }
        guard (200..<300).contains(code) else { throw code == 401 ? CloudError.signedOut : Self.failure(data, code) }
        return data
    }
    private func pages<T: Decodable>(_ path: String, _ select: String, _ type: T.Type) async throws -> [T] {
        let size = 1000
        var out: [T] = []
        while true {
            let d = try await send("GET", path, [.init(name: "select", value: select), .init(name: "user_id", value: "eq.\(account.user)"), .init(name: "order", value: "id"),
                                                 .init(name: "limit", value: "\(size)"), .init(name: "offset", value: "\(out.count)")])
            let page = try JSONDecoder().decode([T].self, from: d)
            out += page
            if page.count < size { return out }
        }
    }
    private static func any(_ ids: some Sequence<String>) -> URLQueryItem {
        .init(name: "id", value: "in.(" + ids.map { "\"" + $0.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\"" }.joined(separator: ",") + ")")
    }
    private var mine: URLQueryItem { .init(name: "user_id", value: "eq.\(account.user)") }

    /// Throws unless the account may use the app. Without this, a blocked account would look like an empty library.
    func check() async throws {
        struct P: Decodable { var status: String }
        let d = try await send("GET", "rest/v1/profiles", [.init(name: "select", value: "status"), .init(name: "id", value: "eq.\(account.user)")])
        guard try JSONDecoder().decode([P].self, from: d).first?.status == "active" else { throw CloudError.waiting }
    }

    // MARK: Library

    /// When each entry was last changed.
    func itemStamps() async throws -> [String: String] {
        struct R: Decodable { var id: String; var at: String? }
        return Dictionary(try await pages("rest/v1/library_items", "id,at:data->>updatedAt", R.self).map { ($0.id, $0.at ?? "") }, uniquingKeysWith: { a, _ in a })
    }
    func items(_ ids: [String]) async throws -> [RepertoireItem] {
        struct R: Decodable {
            var item: RepertoireItem?
            enum K: CodingKey { case data }
            init(from d: Decoder) throws { item = try? d.container(keyedBy: K.self).decode(RepertoireItem.self, forKey: .data) }
        }
        var out: [RepertoireItem] = []
        for part in ids.chunks(40) {
            let d = try await send("GET", "rest/v1/library_items", [.init(name: "select", value: "data"), mine, Self.any(part)])
            out += try JSONDecoder().decode([R].self, from: d).compactMap(\.item)
        }
        return out
    }
    func save(_ items: [RepertoireItem]) async throws {
        struct R: Encodable { var user_id: String, id: String, data: RepertoireItem, updated_at: String }
        for part in items.chunks(40) {
            let body = try JSONEncoder().encode(part.map { R(user_id: account.user, id: $0.id, data: $0, updated_at: $0.updatedAt) })
            try await send("POST", "rest/v1/library_items", [.init(name: "on_conflict", value: "user_id,id")], body: body, prefer: "resolution=merge-duplicates,return=minimal")
        }
    }
    func removeItems(_ ids: [String]) async throws {
        for part in ids.chunks(40) { try await send("DELETE", "rest/v1/library_items", [mine, Self.any(part)]) }
    }

    // MARK: Training

    func sessionIds() async throws -> Set<String> {
        struct R: Decodable { var id: String }
        return Set(try await pages("rest/v1/training_sessions", "id", R.self).map(\.id))
    }
    func sessions(_ ids: [String]) async throws -> [TrainingSession] {
        struct Lossy: Decodable { var row: SessionRow?; init(from d: Decoder) throws { row = try? SessionRow(from: d) } }
        var out: [TrainingSession] = []
        for part in ids.chunks(40) {
            let d = try await send("GET", "rest/v1/training_sessions", [.init(name: "select", value: SessionRow.columns), mine, Self.any(part)])
            out += try Transfer.decoder.decode([Lossy].self, from: d).compactMap { $0.row.map(TrainingSession.init) }
        }
        return out
    }
    /// Returns the ones that were new to the server.
    func save(_ sessions: [TrainingSession]) async throws -> [String] {
        struct R: Decodable { var id: String }
        var out: [String] = []
        for part in sessions.chunks(40) {
            let d = try await send("POST", "rest/v1/training_sessions", [.init(name: "on_conflict", value: "id"), .init(name: "select", value: "id")],
                                   body: try Transfer.encoder.encode(part.map(SessionRow.init)), prefer: "resolution=ignore-duplicates,return=representation")
            out += try JSONDecoder().decode([R].self, from: d).map(\.id)
        }
        return out
    }
    func removeSessions(_ ids: [String]) async throws {
        for part in ids.chunks(40) { try await send("DELETE", "rest/v1/training_sessions", [mine, Self.any(part)]) }
    }

    // MARK: PDFs

    private func path(_ id: String) -> String { "\(account.user)/\(id).pdf" }
    func files() async throws -> [String: RemoteFile] {
        struct R: Decodable { struct M: Decodable { var eTag: String?; var size: Int? }; var name: String; var updated_at: String?; var metadata: M? }
        struct Q: Encodable { var prefix: String, limit: Int, offset: Int }
        let size = 1000
        var out: [String: RemoteFile] = [:], offset = 0
        while true {
            let d = try await send("POST", "storage/v1/object/list/books", body: try JSONEncoder().encode(Q(prefix: account.user, limit: size, offset: offset)))
            let page = try JSONDecoder().decode([R].self, from: d)
            for f in page where f.name.hasSuffix(".pdf") { out[String(f.name.dropLast(4))] = RemoteFile(version: f.metadata?.eTag ?? f.updated_at ?? "", size: f.metadata?.size ?? 0) }
            if page.count < size { return out }
            offset += size
        }
    }
    func upload(_ id: String, _ file: URL, cellular: Bool) async throws {
        let (data, code) = try await authorized { a in
            var r = self.request("POST", "storage/v1/object/books/" + self.path(id), [], a)
            r.setValue("application/pdf", forHTTPHeaderField: "Content-Type")
            r.setValue("true", forHTTPHeaderField: "x-upsert")
            r.allowsCellularAccess = cellular
            r.timeoutInterval = 300
            do {
                let (d, res) = try await URLSession.shared.upload(for: r, fromFile: file)
                return (d, (res as? HTTPURLResponse)?.statusCode ?? 0)
            } catch let e as URLError { throw e.code == .cancelled ? CancellationError() : CloudError.offline }
        }
        guard (200..<300).contains(code) else { throw Self.failure(data, code) }
    }
    /// The caller owns the returned temporary file.
    func download(_ id: String, cellular: Bool) async throws -> URL {
        let (file, code) = try await authorized { a in
            var r = self.request("GET", "storage/v1/object/authenticated/books/" + self.path(id), [], a)
            r.allowsCellularAccess = cellular
            r.timeoutInterval = 300
            do {
                let (u, res) = try await URLSession.shared.download(for: r)
                return (u, (res as? HTTPURLResponse)?.statusCode ?? 0)
            } catch let e as URLError { throw e.code == .cancelled ? CancellationError() : CloudError.offline }
        }
        guard (200..<300).contains(code) else {
            let data = (try? Data(contentsOf: file)) ?? Data()
            try? FileManager.default.removeItem(at: file)
            throw Self.failure(data, code)
        }
        return file
    }
    func removeFiles(_ ids: [String]) async throws {
        guard !ids.isEmpty else { return }
        try await send("DELETE", "storage/v1/object/books", body: try JSONEncoder().encode(["prefixes": ids.map(path)]))
    }
}

/// A training session as the database stores it.
struct SessionRow: Codable {
    var id: String, module: ModuleID, mode: String, started_at: Date, duration_ms: Int, total: Int, correct: Int, avg_ms: Int, score: Int, attempts: [Attempt]
    static let columns = "id,module,mode,started_at,duration_ms,total,correct,avg_ms,score,attempts"
    init(_ s: TrainingSession) {
        id = s.id; module = s.module; mode = s.mode; started_at = s.startedAt; duration_ms = s.durationMs
        total = s.total; correct = s.correct; avg_ms = s.avgMs; score = s.score; attempts = s.attempts
    }
}
extension TrainingSession {
    init(_ r: SessionRow) {
        id = r.id; module = r.module; mode = r.mode; startedAt = r.started_at; durationMs = r.duration_ms
        total = r.total; correct = r.correct; avgMs = r.avg_ms; score = r.score; attempts = r.attempts
    }
}
extension Array {
    func chunks(_ n: Int) -> [[Element]] { stride(from: 0, to: count, by: n).map { Array(self[$0..<Swift.min($0 + n, count)]) } }
}
