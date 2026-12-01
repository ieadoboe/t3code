import { describe, expect, it } from "vite-plus/test";

import { parseCsv, proposeImport, readBankRows, toCents, toIsoDate } from "./bankImport";

// Fake sample files only.
const headerFile = [
  "Date,Description,Amount",
  "2026-12-01,Sample Pay,2000.00",
  '2026-12-01,"SAMPLE INSURANCE, MONTHLY",-198.69',
  "2026-12-01,SAMPLE GROCER,-42.00",
  "2026-12-01,SQ *SAMPLE CAFE,-6.75",
  "not a date,broken,-1.00",
].join("\n");

const scotiaFile = [
  "12/01/2026,-11.50,-,Debit,SAMPLE STREAMING",
  "12/02/2026,25.00,-,Credit,SAMPLE REFUND",
].join("\r\n");

describe("parsing", () => {
  it("handles quoted commas and CRLF", () => {
    expect(parseCsv('a,"b, c",d\r\ne,f,g')).toEqual([
      ["a", "b, c", "d"],
      ["e", "f", "g"],
    ]);
  });

  it("reads dates and amounts", () => {
    expect(toIsoDate("12/1/2026")).toBe("2026-12-01");
    expect(toIsoDate("2026-13-40")).toBeNull();
    expect(toCents("$1,234.56")).toBe(123_456);
    expect(toCents("(6.75)")).toBe(-675);
    expect(toCents("abc")).toBeNull();
  });

  it("reads Scotia's headerless layout", () => {
    expect(readBankRows(scotiaFile).rows).toEqual([
      { line: 1, date: "2026-12-01", description: "SAMPLE STREAMING", amountCents: -1150 },
      { line: 2, date: "2026-12-02", description: "SAMPLE REFUND", amountCents: 2500 },
    ]);
  });

  it("reads debit and credit columns", () => {
    const { rows } = readBankRows(
      "Date,Details,Debit,Credit\n2026-12-03,SAMPLE FEE,4.00,\n2026-12-04,SAMPLE PAY,,10.00",
    );
    expect(rows.map((row) => row.amountCents)).toEqual([-400, 1000]);
  });
});

describe("proposeImport", () => {
  const bills = [
    { id: "bill-insurance", what: "Sample insurance", amountCents: 19_869, dueDate: "2026-12-01" },
  ];
  const existing = [
    {
      date: "2026-11-20",
      description: "SAMPLE GROCER",
      amountCents: -3_000,
      category: "Groceries",
    },
  ];

  it("places income, matches bills, learns categories and asks about the rest", () => {
    const proposal = proposeImport({ text: headerFile, existing, bills });
    expect(proposal.entries.map((e) => [e.row.description, e.table, e.category, e.billId])).toEqual(
      [
        ["Sample Pay", "income", null, null],
        ["SAMPLE INSURANCE, MONTHLY", "bills", null, "bill-insurance"],
        ["SAMPLE GROCER", "spending", "Groceries", null],
      ],
    );
    expect(proposal.needsYou.map((e) => e.row.description)).toEqual(["SQ *SAMPLE CAFE"]);
    expect(proposal.unreadable).toEqual([6]);
  });

  it("adds nothing when the same file is imported twice", () => {
    const first = proposeImport({ text: headerFile, existing, bills });
    const accepted = [...first.entries, ...first.needsYou].map((e) => ({
      date: e.row.date,
      description: e.row.description,
      amountCents: e.row.amountCents,
      category: e.category,
    }));
    const second = proposeImport({ text: headerFile, existing: [...existing, ...accepted], bills });
    expect(second.entries).toEqual([]);
    expect(second.needsYou).toEqual([]);
    expect(second.duplicates).toHaveLength(4);
  });

  it("doesn't match a bill with a different amount or a far date", () => {
    const text =
      "Date,Description,Amount\n2026-12-20,SAMPLE INSURANCE,-198.69\n2026-12-01,SAMPLE INSURANCE,-150.00";
    const proposal = proposeImport({ text, existing: [], bills });
    expect(proposal.entries.filter((e) => e.billId !== null)).toEqual([]);
  });

  it("keeps two identical purchases on one day, and re-importing still adds nothing", () => {
    const text =
      "Date,Description,Amount\n2026-12-02,SAMPLE COFFEE,-5.00\n2026-12-02,SAMPLE COFFEE,-5.00";
    const learnedCoffee = [
      {
        date: "2026-11-01",
        description: "SAMPLE COFFEE",
        amountCents: -500,
        category: "Eating out",
      },
    ];
    const first = proposeImport({ text, existing: learnedCoffee, bills: [] });
    expect(first.entries).toHaveLength(2);
    const accepted = first.entries.map((e) => ({
      date: e.row.date,
      description: e.row.description,
      amountCents: e.row.amountCents,
      category: e.category,
    }));
    const second = proposeImport({ text, existing: [...learnedCoffee, ...accepted], bills: [] });
    expect(second.entries).toEqual([]);
    expect(second.duplicates).toHaveLength(2);
  });

  it("adds only the new one when a file has one more identical purchase than recorded", () => {
    const text =
      "Date,Description,Amount\n2026-12-02,SAMPLE COFFEE,-5.00\n2026-12-02,SAMPLE COFFEE,-5.00";
    const existing = [
      {
        date: "2026-12-02",
        description: "SAMPLE COFFEE",
        amountCents: -500,
        category: "Eating out",
      },
    ];
    const proposal = proposeImport({ text, existing, bills: [] });
    expect(proposal.duplicates).toHaveLength(1);
    expect(proposal.entries).toHaveLength(1);
  });
});
