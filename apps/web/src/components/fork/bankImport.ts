/**
 * Bank file import: turns a bank CSV into a proposal the user accepts. Nothing here writes; the
 * caller appends accepted entries, and corrections later are reversing entries, never edits.
 */

export interface BankRow {
  readonly line: number;
  readonly date: string;
  readonly description: string;
  readonly amountCents: number;
}

export interface ExistingEntry {
  readonly date: string;
  readonly description: string;
  readonly amountCents: number;
  readonly category: string | null;
}

export interface PlannedBill {
  readonly id: string;
  readonly what: string;
  readonly amountCents: number;
  readonly dueDate: string;
}

export interface ProposedEntry {
  readonly row: BankRow;
  readonly table: "income" | "bills" | "spending";
  readonly category: string | null;
  readonly billId: string | null;
}

export interface ImportProposal {
  readonly entries: ReadonlyArray<ProposedEntry>;
  /** Rows already recorded, so importing the same file twice adds nothing. */
  readonly duplicates: ReadonlyArray<BankRow>;
  /** The questions for the chat: rows it couldn't place. */
  readonly needsYou: ReadonlyArray<ProposedEntry>;
  readonly unreadable: ReadonlyArray<number>;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

export function toIsoDate(value: string): string | null {
  const text = value.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const [year, month, day] = iso
    ? [iso[1], iso[2], iso[3]]
    : us
      ? [us[3], us[1], us[2]]
      : [undefined, undefined, undefined];
  if (!year || !month || !day) return null;
  const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ? null : date;
}

export function toCents(value: string): number | null {
  const text = value.trim().replace(/[$,\s]/g, "");
  if (text === "") return null;
  const negative = text.startsWith("(") && text.endsWith(")");
  const number = Number(negative ? text.slice(1, -1) : text);
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100) * (negative ? -1 : 1);
}

const column = (header: ReadonlyArray<string>, ...names: string[]) =>
  header.findIndex((cell) => names.includes(cell.trim().toLowerCase()));

/** Reads a header-based CSV, or Scotia's headerless layout: date, amount, -, type, description. */
export function readBankRows(text: string): { rows: BankRow[]; unreadable: number[] } {
  const table = parseCsv(text);
  const header = table[0]?.map((cell) => cell.trim().toLowerCase()) ?? [];
  const hasHeader = header.some((cell) => ["date", "transaction date"].includes(cell));
  const dateAt = hasHeader ? column(header, "date", "transaction date") : 0;
  const descriptionAt = hasHeader ? column(header, "description", "details", "merchant") : 4;
  const amountAt = hasHeader ? column(header, "amount") : 1;
  const debitAt = hasHeader ? column(header, "debit", "withdrawal") : -1;
  const creditAt = hasHeader ? column(header, "credit", "deposit") : -1;
  const rows: BankRow[] = [];
  const unreadable: number[] = [];
  table.slice(hasHeader ? 1 : 0).forEach((cells, index) => {
    const line = index + (hasHeader ? 2 : 1);
    const date = toIsoDate(cells[dateAt] ?? "");
    const debit = debitAt >= 0 ? toCents(cells[debitAt] ?? "") : null;
    const credit = creditAt >= 0 ? toCents(cells[creditAt] ?? "") : null;
    const amountCents =
      amountAt >= 0
        ? toCents(cells[amountAt] ?? "")
        : debit !== null
          ? -Math.abs(debit)
          : credit !== null
            ? Math.abs(credit)
            : null;
    const description = (cells[descriptionAt] ?? "").trim().replace(/\s+/g, " ");
    if (date === null || amountCents === null || amountCents === 0 || description === "") {
      unreadable.push(line);
      return;
    }
    rows.push({ line, date, description, amountCents });
  });
  return { rows, unreadable };
}

const normalise = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const rowKey = (date: string, description: string, amountCents: number) =>
  `${date}|${normalise(description)}|${amountCents}`;
const daysBetween = (a: string, b: string) =>
  Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;

/** A bill matches a money-out row with the same amount, a shared name word and a date within a week. */
function matchBill(row: BankRow, bills: ReadonlyArray<PlannedBill>, taken: Set<string>) {
  const words = new Set(normalise(row.description).split(" "));
  return bills.find(
    (bill) =>
      !taken.has(bill.id) &&
      -row.amountCents === bill.amountCents &&
      daysBetween(row.date, bill.dueDate) <= 7 &&
      normalise(bill.what)
        .split(" ")
        .some((word) => word.length >= 4 && words.has(word)),
  );
}

export function proposeImport(input: {
  readonly text: string;
  readonly existing: ReadonlyArray<ExistingEntry>;
  readonly bills: ReadonlyArray<PlannedBill>;
}): ImportProposal {
  const { rows, unreadable } = readBankRows(input.text);
  // Counted, not a set: two identical purchases on one day are two entries.
  const recorded = new Map<string, number>();
  for (const e of input.existing) {
    const key = rowKey(e.date, e.description, e.amountCents);
    recorded.set(key, (recorded.get(key) ?? 0) + 1);
  }
  // Past categories by description teach the import what a merchant is.
  const learned = new Map<string, string>();
  for (const entry of input.existing) {
    if (entry.category !== null) learned.set(normalise(entry.description), entry.category);
  }
  const taken = new Set<string>();
  const entries: ProposedEntry[] = [];
  const needsYou: ProposedEntry[] = [];
  const duplicates: BankRow[] = [];
  for (const row of rows) {
    const key = rowKey(row.date, row.description, row.amountCents);
    const left = recorded.get(key) ?? 0;
    if (left > 0) {
      recorded.set(key, left - 1);
      duplicates.push(row);
      continue;
    }
    if (row.amountCents > 0) {
      entries.push({ row, table: "income", category: null, billId: null });
      continue;
    }
    const bill = matchBill(row, input.bills, taken);
    if (bill) {
      taken.add(bill.id);
      entries.push({ row, table: "bills", category: null, billId: bill.id });
      continue;
    }
    const category = learned.get(normalise(row.description)) ?? null;
    const entry: ProposedEntry = { row, table: "spending", category, billId: null };
    (category === null ? needsYou : entries).push(entry);
  }
  return { entries, duplicates, needsYou, unreadable };
}
