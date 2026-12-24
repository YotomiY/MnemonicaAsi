import Foundation

/// The small formula language of the ACAAN rules, identical to the web app's:
/// + - * / %   == != < <= > >=   and or not (&& || !)   c ? a : b
/// mod(a, n) abs min max floor ceil round. True is 1 and false is 0.
struct Expression {
    struct Failure: Error, Equatable { let message: String }
    typealias Vars = [String: Double]
    private let run: (Vars) -> Double
    func callAsFunction(_ vars: Vars) -> Double { run(vars) }

    init(_ source: String, variables: Set<String>) throws {
        var p = Parser(tokens: try Self.tokenize(source), variables: variables)
        guard !p.tokens.isEmpty else { throw Failure(message: "Empty expression") }
        run = try p.ternary()
        if let extra = p.peek { throw Failure(message: "Unexpected \"\(extra)\"") }
    }

    private static func tokenize(_ s: String) throws -> [String] {
        var out: [String] = []
        let c = Array(s)
        var i = 0
        let words = ["and": "&&", "or": "||", "not": "!"]
        while i < c.count {
            if c[i].isWhitespace { i += 1; continue }
            var j = i
            if c[i].isASCII, c[i].isNumber {
                while j < c.count, c[j].isASCII, c[j].isNumber || c[j] == "." { j += 1 }
            } else if c[i].isASCII, c[i].isLetter || c[i] == "_" {
                while j < c.count, c[j].isASCII, c[j].isLetter || c[j].isNumber || c[j] == "_" { j += 1 }
                let w = String(c[i..<j]).lowercased()
                out.append(words[w] ?? w)
                i = j
                continue
            } else if i + 1 < c.count, ["||", "&&", "==", "!=", "<=", ">="].contains(String(c[i...i + 1])) {
                j = i + 2
            } else if "+-*/%<>!?:(),".contains(c[i]) {
                j = i + 1
            } else { throw Failure(message: "Unexpected \"\(c[i])\"") }
            out.append(String(c[i..<j]))
            i = j
        }
        return out
    }

    private struct Parser {
        typealias Node = (Vars) -> Double
        let tokens: [String], variables: Set<String>
        var i = 0
        init(tokens: [String], variables: Set<String>) { self.tokens = tokens; self.variables = variables }
        var peek: String? { i < tokens.count ? tokens[i] : nil }
        mutating func expect(_ t: String) throws {
            guard peek == t else { throw Failure(message: "Expected \"\(t)\"") }
            i += 1
        }
        static let binary: [String: (Int, (Double, Double) -> Double)] = [
            "||": (1, { $0 != 0 || $1 != 0 ? 1 : 0 }), "&&": (2, { $0 != 0 && $1 != 0 ? 1 : 0 }),
            "==": (3, { $0 == $1 ? 1 : 0 }), "!=": (3, { $0 != $1 ? 1 : 0 }),
            "<": (4, { $0 < $1 ? 1 : 0 }), "<=": (4, { $0 <= $1 ? 1 : 0 }),
            ">": (4, { $0 > $1 ? 1 : 0 }), ">=": (4, { $0 >= $1 ? 1 : 0 }),
            "+": (5, { $0 + $1 }), "-": (5, { $0 - $1 }),
            "*": (6, { $0 * $1 }), "/": (6, { $0 / $1 }), "%": (6, { fmod($0, $1) }),
        ]
        static let functions: [String: (Int?, ([Double]) -> Double)] = [
            "mod": (2, { a in let r = fmod(a[0], a[1]); return fmod(r + a[1], a[1]) }),
            "abs": (1, { Swift.abs($0[0]) }), "floor": (1, { $0[0].rounded(.down) }),
            "ceil": (1, { $0[0].rounded(.up) }), "round": (1, { ($0[0] + 0.5).rounded(.down) }),
            "min": (nil, { $0.min()! }), "max": (nil, { $0.max()! }),
        ]
        mutating func ternary() throws -> Node {
            let c = try binary(1)
            guard peek == "?" else { return c }
            i += 1
            let a = try ternary()
            try expect(":")
            let b = try ternary()
            return { c($0) != 0 ? a($0) : b($0) }
        }
        mutating func binary(_ minimum: Int) throws -> Node {
            var left = try unary()
            while let t = peek, let (precedence, f) = Self.binary[t], precedence >= minimum {
                i += 1
                let l = left, r = try binary(precedence + 1)
                left = { f(l($0), r($0)) }
            }
            return left
        }
        mutating func unary() throws -> Node {
            guard let t = peek else { throw Failure(message: "Unexpected end of expression") }
            i += 1
            if t == "-" { let a = try unary(); return { -a($0) } }
            if t == "!" { let a = try unary(); return { a($0) != 0 ? 0 : 1 } }
            if t == "(" { let a = try ternary(); try expect(")"); return a }
            if t.first!.isNumber {
                guard let n = Double(t) else { throw Failure(message: "Bad number \"\(t)\"") }
                return { _ in n }
            }
            if let (arity, f) = Self.functions[t] {
                try expect("(")
                var args = [try ternary()]
                while peek == "," { i += 1; args.append(try ternary()) }
                try expect(")")
                if let arity, args.count != arity { throw Failure(message: "\(t)() takes \(arity) argument(s)") }
                let a = args
                return { v in f(a.map { $0(v) }) }
            }
            if variables.contains(t) { return { $0[t] ?? .nan } }
            throw Failure(message: t.first!.isLetter ? "Unknown name \"\(t)\"" : "Unexpected \"\(t)\"")
        }
    }
}
