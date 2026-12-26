import { describe, expect, it } from "vitest";
import { blank, cleanItem, exportLibrary, mergeItems, parseLibrary, stampAfter, type Item } from "@/modules/library/model";
import { applyFile, guessOffset, matchBook, offsetFrom, printedOn, sampleSheets, sheetFor, splitNames, suggestCode, usefulTitle } from "@/modules/library/pages";
import { createLibrary, parseBlocks, search, slides } from "@/modules/library/text";

const item = (id: string, kind: Item["kind"], name: string, over: Partial<Item> = {}) => blank(kind, { id, name, ...over });
const items = [
  item("b1", "book", "Card Lessons 1", { code: "CL1", offset: 15, pages: 267, authors: ["a1"] }),
  item("b2", "book", "Old Tricks", { code: "OT", contents: [{ title: "Chapter III. Locations", sheet: 6 }, { title: "Chapter I", sheet: 2 }] }),
  item("a1", "author", "Ana Pérez"),
  item("m1", "move", "Break", { refs: [{ book: "b1", page: 28 }] }),
  item("m2", "move", "Faro shuffle", { aliases: ["faro", "faro shuffles"] }),
  item("t1", "trick", "First", { refs: [{ book: "b1", page: 51 }], text: { method: "1. Hold a break. Keep the break.\n2. Do two faro shuffles (**CL1 40 to 42**).\n3. See OT ch. III and [[second]]." } }),
  item("t2", "trick", "Second", { text: { notes: "CL1 224 and 217, not CL10 or XCL1. https://example.com/a. _CL1_ and snake_case_name" } }),
  item("r1", "routine", "Evening", { steps: [{ trick: "t1", link: "Then CL1 60." }, { trick: "t2" }] }),
];
const lib = createLibrary(items);

describe("texts", () => {
  it("reads lists, nested points, tables and titles", () => {
    expect(parseBlocks("Intro\nline two\n\n1. One\n   - inside\n2. Two\n\n1. New list\n\n## Part\n| a | b |\n| --- | --- |\n| 1 | 2 |\n- x")).toEqual([
      { t: "p", text: "Intro\nline two" },
      { t: "ol", items: [{ text: "One", sub: ["inside"] }, { text: "Two", sub: [] }] },
      { t: "ol", items: [{ text: "New list", sub: [] }] },
      { t: "h", text: "Part" },
      { t: "table", rows: [["a", "b"], ["1", "2"]] },
      { t: "ul", items: [{ text: "x", sub: [] }] },
    ]);
  });
  it("turns book codes, names, moves and addresses into links", () => {
    const [method, notes] = [items[5].text!.method, items[6].text!.notes];
    expect(lib.tokens(method, "t1").filter((t) => t.t !== "text")).toEqual([
      { t: "item", id: "m1", text: "break" }, // only the first time
      { t: "item", id: "m2", text: "faro shuffles" },
      { t: "ref", ref: { book: "b1", page: 40, to: 42 }, bold: true },
      { t: "ref", ref: { book: "b2", label: "ch. III" } },
      { t: "item", id: "t2", text: "second" },
    ]);
    expect(lib.tokens(notes, "t2").filter((t) => t.t !== "text")).toEqual([
      { t: "ref", ref: { book: "b1", page: 224 } }, { t: "ref", ref: { book: "b1", page: 217 }, short: true },
      { t: "url", url: "https://example.com/a" }, { t: "ref", ref: { book: "b1" }, italic: true },
    ]);
    expect(lib.tokens("a [[nobody]] **b").map((t) => t.t === "text" && t.text).join("")).toBe("a [[nobody]] **b");
  });
  it("knows what points at a book, a trick, a move and an author", () => {
    expect(lib.mentions.get("b1")!.map((m) => [m.item.id, m.ref.page])).toEqual([["t2", undefined], ["m1", 28], ["t1", 40], ["t1", 51], ["r1", 60], ["t2", 217], ["t2", 224]]);
    const uses = (id: string) => lib.uses.get(id)?.map((i) => i.id);
    expect([uses("t1"), uses("t2"), uses("m2"), uses("a1")]).toEqual([["r1"], ["t1", "r1"], ["t1"], ["b1"]]);
  });
  it("searches names first, without accents", () => {
    expect(search(lib, "perez").map((i) => i.id)).toEqual(["a1", "b1"]);
    expect(search(lib, "second", "trick").map((i) => i.id)).toEqual(["t2", "t1"]);
    expect(search(lib, "", "book")).toHaveLength(2);
  });
  it("splits a method into steps", () => {
    expect(slides("Before.\n\n## Part A\n1. x\n2. y").map((s) => [s.part, s.step, s.of])).toEqual([[undefined, undefined, undefined], ["Part A", 1, 2], ["Part A", 2, 2]]);
  });
});

describe("pages", () => {
  it("converts printed pages to sheets and back", () => {
    expect([sheetFor(items[0], { page: 51 }), sheetFor(items[0], { page: 999 }), sheetFor(items[0], {})]).toEqual([66, 267, 1]);
    expect([sheetFor(items[1], { page: 5 }), sheetFor(items[1], { label: "ch. III" }), sheetFor(items[1], { label: "ch. I" }), sheetFor(items[1], { label: "ch. IX" })]).toEqual([null, 6, 2, null]);
    const spread = { ...items[0], perSheet: 2 as const, offset: 1 };
    expect([sheetFor(spread, { page: 88 }), sheetFor(spread, { page: 89 }), printedOn(spread, 45), printedOn(spread, 1)]).toEqual([45, 45, [88, 89], [1]]);
    expect(printedOn(items[0], 15)).toEqual([]);
    expect(offsetFrom(66, 51, 1)).toBe(15);
  });
  it("finds the page shift from the printed numbers, or says nothing", () => {
    const at = (sheets: number[], f: (s: number) => string[], per: 1 | 2 = 1) => guessOffset(sheets.map((sheet) => ({ sheet, lines: f(sheet) })), per);
    const many = sampleSheets(200);
    expect(at(many, (s) => (s % 2 ? [`${s - 13} CARD LESSONS`, "In 1998 we cut 26 cards"] : ["The Break", `${s - 13}`]))).toBe(13);
    // Volume two continues the numbers of volume one.
    expect(at(many, (s) => [`– ${s + 239} –`])).toBe(-239);
    expect(at(many, (s) => [`${2 * (s - 3)}   ${2 * (s - 3) + 1}`], 2)).toBe(3);
    expect(at(many, () => ["Take the 7 of Hearts", "1. Cut the deck"])).toBeUndefined();
    expect(at([5, 6], (s) => [String(s - 2)])).toBeUndefined();
    expect(guessOffset(many.map((sheet) => ({ sheet, lines: [], label: String(sheet - 8) })), 1)).toBe(8);
    expect(guessOffset(many.map((sheet) => ({ sheet, lines: [], label: String(sheet) })), 1)).toBeUndefined();
  });
  it("recognises the book of a file", () => {
    const books = [item("1", "book", "Card Lessons 1", { pages: 267 }), item("2", "book", "Card Lessons 2", { pages: 257 }), item("3", "book", "Lessons", { pages: 90 })];
    const find = (name: string, pages = 1, taken: string[] = []) => matchBook({ name, pages }, books, (id) => taken.includes(id))?.id;
    expect([find("card-lessons_Vol.02.pdf"), find("Card Lessons Volume 1 (2nd).pdf"), find("Lessons.pdf"), find("scan003.pdf", 257), find("scan003.pdf", 257, ["2"]), find("Other.pdf")])
      .toEqual(["2", "1", "3", "2", undefined, undefined]);
  });
  it("keeps known page numbers only for the same edition", () => {
    const b = items[0], info = { pages: 267, perSheet: 1 as const, contents: [] };
    expect(applyFile(b, info).offset).toBe(15);
    expect(applyFile(b, { ...info, pages: 300 }).offset).toBeUndefined();
    expect(applyFile(b, { ...info, pages: 300, offset: 9 })).toMatchObject({ offset: 9, pages: 300 });
    expect(applyFile(items[1], { ...info, contents: [{ title: "New", sheet: 4 }] }).contents).toEqual([{ title: "New", sheet: 4 }]);
  });
  it("reads author names", () => {
    expect([splitNames("Ana Pérez and Ben Ruiz"), splitNames("A; B & C"), splitNames("anonymous")]).toEqual([["Ana Pérez", "Ben Ruiz"], ["A", "B", "C"], []]);
  });
  it("suggests free codes and ignores useless titles", () => {
    expect([suggestCode("Card Lessons: Volume 2", []), suggestCode("Card Lessons 2", []), suggestCode("Sonata", []), suggestCode("Sonata", ["SO"]), suggestCode("魔術", [])]).toEqual(["CL", "CL2", "SO", "SO2", "BK"]);
    expect([usefulTitle("Microsoft Word - x"), usefulTitle("book.indd"), usefulTitle(" "), usefulTitle(" The Vernon Touch ")]).toEqual([undefined, undefined, undefined, "The Vernon Touch"]);
  });
});

describe("files", () => {
  it("round-trips and drops what it doesn't understand", () => {
    expect(parseLibrary(exportLibrary(items))).toEqual(items);
    expect(cleanItem({ id: "x", kind: "trick", name: "X", updatedAt: "bad", url: "javascript:alert(1)", refs: [{ page: 2 }], level: 9, cover: "https://track.example" }))
      .toEqual({ id: "x", kind: "trick", name: "X", updatedAt: "1970-01-01T00:00:00.000Z" });
    expect([cleanItem(null), cleanItem({ id: "x", kind: "spell", name: "X" })]).toEqual([null, null]);
    expect(() => parseLibrary("[]")).toThrow();
  });
  it("keeps the newer copy when merging", () => {
    expect(stampAfter("2099-01-01T00:00:00.000Z")).toBe("2099-01-01T00:00:00.001Z");
    const a = item("x", "trick", "Old", { updatedAt: "2026-01-01T00:00:00.000Z" }), b = { ...a, name: "New", updatedAt: "2026-02-01T00:00:00.000Z" };
    expect([mergeItems([b], [a]), mergeItems([a], [b]), mergeItems([a], [a]), mergeItems([a], [])]).toEqual([[b], [], [], [a]]);
  });
});
