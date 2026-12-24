/**
 * Small, safe expression language used by the ACAAN rule editor.
 * No eval: text is tokenised, parsed to a closure and run on plain numbers.
 *
 *   numbers, variables, ( )      + - * / %        == != < <= > >=
 *   && || !   (also and/or/not)  cond ? a : b     mod(a,n) abs min max floor ceil round
 *
 * Booleans are 1 / 0. mod(a,n) is always non-negative; % keeps the sign of a.
 */
export type Vars = Record<string, number>;
export type Compiled = (vars: Vars) => number;
export class ExpressionError extends Error {}

const FUNCS: Record<string, { arity: number; fn: (...a: number[]) => number }> = {
  mod: { arity: 2, fn: (a, n) => ((a % n) + n) % n },
  abs: { arity: 1, fn: Math.abs },
  floor: { arity: 1, fn: Math.floor },
  ceil: { arity: 1, fn: Math.ceil },
  round: { arity: 1, fn: Math.round },
  min: { arity: -1, fn: Math.min },
  max: { arity: -1, fn: Math.max },
};

const BINARY: Record<string, [prec: number, fn: (a: number, b: number) => number]> = {
  "||": [1, (a, b) => (a || b ? 1 : 0)],
  "&&": [2, (a, b) => (a && b ? 1 : 0)],
  "==": [3, (a, b) => +(a === b)],
  "!=": [3, (a, b) => +(a !== b)],
  "<": [4, (a, b) => +(a < b)],
  "<=": [4, (a, b) => +(a <= b)],
  ">": [4, (a, b) => +(a > b)],
  ">=": [4, (a, b) => +(a >= b)],
  "+": [5, (a, b) => a + b],
  "-": [5, (a, b) => a - b],
  "*": [6, (a, b) => a * b],
  "/": [6, (a, b) => a / b],
  "%": [6, (a, b) => a % b],
};
const WORDS: Record<string, string> = { and: "&&", or: "||", not: "!" };
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function tokenize(src: string): string[] {
  const out: string[] = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(\|\||&&|[=!<>]=|[-+*/%<>!?:(),]))/y;
  let i = 0;
  while (i < src.length) {
    if (!src.slice(i).trim()) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new ExpressionError(`Unexpected "${src.slice(i).trim()[0]}"`);
    const word = m[2]?.toLowerCase();
    out.push(m[1] ?? (word ? (has(WORDS, word) ? WORDS[word] : word) : m[3]));
    i = re.lastIndex;
  }
  return out;
}

export function compile(src: string, variables: readonly string[]): Compiled {
  if (src.length > 500) throw new ExpressionError("Expression is too long");
  const tokens = tokenize(src);
  if (!tokens.length) throw new ExpressionError("Empty expression");
  let p = 0;
  const expect = (t: string) => {
    if (tokens[p++] !== t) throw new ExpressionError(`Expected "${t}"`);
  };

  function ternary(): Compiled {
    const cond = binary(1);
    if (tokens[p] !== "?") return cond;
    p++;
    const a = ternary();
    expect(":");
    const b = ternary();
    return (v) => (cond(v) ? a(v) : b(v));
  }
  function binary(minPrec: number): Compiled {
    let left = unary();
    while (p < tokens.length && has(BINARY, tokens[p]) && BINARY[tokens[p]][0] >= minPrec) {
      const [prec, fn] = BINARY[tokens[p++]];
      const l = left;
      const r = binary(prec + 1);
      left = (v) => fn(l(v), r(v));
    }
    return left;
  }
  function unary(): Compiled {
    const t = tokens[p++];
    if (t === undefined) throw new ExpressionError("Unexpected end of expression");
    if (t === "-") {
      const a = unary();
      return (v) => -a(v);
    }
    if (t === "!") {
      const a = unary();
      return (v) => (a(v) ? 0 : 1);
    }
    if (t === "(") {
      const a = ternary();
      expect(")");
      return a;
    }
    if (/^\d/.test(t)) {
      const n = Number(t);
      return () => n;
    }
    if (has(FUNCS, t)) {
      const { arity, fn } = FUNCS[t];
      expect("(");
      const args = [ternary()];
      while (tokens[p] === ",") {
        p++;
        args.push(ternary());
      }
      expect(")");
      if (arity > 0 && args.length !== arity) throw new ExpressionError(`${t}() takes ${arity} argument(s)`);
      return (v) => fn(...args.map((a) => a(v)));
    }
    if (variables.includes(t)) return (v) => v[t];
    throw new ExpressionError(/^[a-z_]/.test(t) ? `Unknown name "${t}"` : `Unexpected "${t}"`);
  }

  const result = ternary();
  if (p < tokens.length) throw new ExpressionError(`Unexpected "${tokens[p]}"`);
  return result;
}
