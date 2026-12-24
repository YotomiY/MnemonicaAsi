import { describe, expect, it } from "vitest";
import { formatRanges, parseRanges, selectPositions } from "@/utils/range";
import { compile } from "@/utils/expression";
import { drawFromPool, mulberry32 } from "@/utils/random";
import { formatDuration, formatMs } from "@/utils/time";
import { sessionsToCsv } from "@/utils/export";

describe("ranges", () => {
  it("parses ranges, singles and several at once", () => {
    expect(parseRanges("1-3, 7, 10–11").values).toEqual([1, 2, 3, 7, 10, 11]);
    expect(parseRanges("5-3").values).toEqual([3, 4, 5]);
  });
  it.each(["0-3", "50-53", "a", "1-2-3"])("rejects %s", (s) => expect(parseRanges(s).error).toBeTruthy());
  it("excludes and formats", () => {
    expect(selectPositions("1-5", "2, 4").values).toEqual([1, 3, 5]);
    expect(formatRanges([3, 1, 2, 7])).toBe("1-3, 7");
  });
});

describe("expressions", () => {
  const run = (s: string, v = {}) => compile(s, Object.keys(v))(v);
  it.each([
    ["1 + 2 * 3", 7], ["(1+2)*3", 9], ["10 - 3 - 2", 5], ["mod(-3, 52)", 49], ["-3 % 52", -3], ["2 > 1 && 1 > 2", 0],
    ["not 0 or 0", 1], ["1 ? 5 : 6", 5], ["0 ? 1 : 0 ? 2 : 3", 3], ["max(1, 4, 2)", 4], ["1 + 1 == 2", 1], ["--2", 2],
  ])("%s = %d", (s, n) => expect(run(s)).toBe(n));
  it("reads variables", () => expect(run("pos - num", { pos: 9, num: 4 })).toBe(5));
  it.each(["", "1 +", "foo", "constructor", "1 2", "mod(1)", "(1", "alert(1)", "a = 1", "1; 2"])("rejects %j", (s) =>
    expect(() => run(s)).toThrow());
});

describe("drawing", () => {
  it("prefers heavier items when weighted", () => {
    const n = drawFromPool([1, 2, 3], 3000, "random", mulberry32(3), (x) => (x === 2 ? 8 : 1)).filter((x) => x === 2).length;
    expect(n / 3000).toBeCloseTo(0.8, 1);
  });
  it("never repeats back to back across shuffled passes", () => {
    const d = drawFromPool([1, 2, 3], 600, "shuffle", mulberry32(4));
    expect(d.some((x, i) => i > 0 && x === d[i - 1])).toBe(false);
  });
  it("handles an empty pool", () => expect(drawFromPool([], 5, "random")).toEqual([]));
});

it("formats times", () => {
  expect([formatMs(1840), formatMs(59_900), formatMs(75_000), formatMs(null)]).toEqual(["1.84s", "59.9s", "1:15", "–"]);
  expect([formatDuration(30_000), formatDuration(3_900_000)]).toEqual(["30s", "1h 05m"]);
});

it("escapes CSV", () => {
  const csv = sessionsToCsv([{ id: "=x", module: "acaan", mode: 'a,"b"', startedAt: "t", durationMs: 1, total: 1, correct: 0, avgMs: 1, score: 0,
    attempts: [{ kind: "ac_position", module: "acaan", card: "AS", given: null, expected: "7", ok: false, ms: 5 }] }]);
  expect(csv.split("\r\n")[1]).toBe(`'=x,t,acaan,"a,""b""",acaan,ac_position,AS,,,,,timeout,7,0,5`);
});
