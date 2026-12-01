/* oxlint-disable t3code/no-untranslated-copy -- placeholder sample data, replaced by Coach in phase B */
// Phase A runs on sample data; the Coach adapter replaces `sampleLayersData` in phase B.

export interface LifeTask {
  readonly id: string;
  readonly title: string;
  readonly projectKey: string | null;
  /** ISO date, `YYYY-MM-DD`. */
  readonly due: string;
  readonly doneAt: string | null;
}

export type MoneyTableKind = "income" | "bills" | "spending";

export interface MoneyEntry {
  readonly id: string;
  readonly table: MoneyTableKind;
  /** ISO date, `YYYY-MM-DD`. */
  readonly date: string;
  readonly what: string;
  readonly category: string | null;
  readonly amountCents: number;
}

export interface MoneyAlert {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly age: string;
}

export interface TriageIssue {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly summary: string;
  readonly projectKey: string | null;
  readonly source: string;
  readonly age: string;
}

export interface LayersData {
  readonly tasks: ReadonlyArray<LifeTask>;
  readonly money: ReadonlyArray<MoneyEntry>;
  readonly balance: { readonly label: string; readonly cents: number; readonly asOf: string };
  readonly accounts: ReadonlyArray<{ readonly label: string; readonly cents: number }>;
  readonly moneyAlerts: ReadonlyArray<MoneyAlert>;
  readonly triageIssues: ReadonlyArray<TriageIssue>;
}

export const sampleLayersData: LayersData = {
  tasks: [
    {
      id: "t1",
      title: "Renew the sample passport",
      projectKey: null,
      due: "2026-11-20",
      doneAt: null,
    },
    {
      id: "t2",
      title: "Draft the example newsletter",
      projectKey: null,
      due: "2026-11-26",
      doneAt: null,
    },
    {
      id: "t3",
      title: "Book the demo dentist visit",
      projectKey: null,
      due: "2026-12-04",
      doneAt: null,
    },
    {
      id: "t4",
      title: "Try the sample recipe",
      projectKey: null,
      due: "2026-12-09",
      doneAt: "2026-12-01",
    },
  ],
  money: [
    {
      id: "m1",
      table: "income",
      date: "2026-12-01",
      what: "Sample client invoice",
      category: null,
      amountCents: 120_000,
    },
    {
      id: "m2",
      table: "bills",
      date: "2026-12-01",
      what: "Example phone plan",
      category: "Utilities",
      amountCents: 4_500,
    },
    {
      id: "m3",
      table: "bills",
      date: "2026-12-05",
      what: "Example rent",
      category: "Housing",
      amountCents: 90_000,
    },
    {
      id: "m4",
      table: "spending",
      date: "2026-12-02",
      what: "Sample groceries",
      category: "Food",
      amountCents: 6_250,
    },
  ],
  balance: { label: "Sample chequing", cents: 25_000, asOf: "2026-11-28" },
  accounts: [
    { label: "Sample chequing", cents: 25_000 },
    { label: "Sample savings", cents: 80_000 },
    { label: "Sample credit card", cents: -12_000 },
  ],
  moneyAlerts: [
    {
      id: "a1",
      title: "Update your sample balance before rent",
      detail: "Example rent is due Dec 5 and the last balance is a few days old.",
      age: "Today",
    },
  ],
  triageIssues: [
    {
      id: "i1",
      number: 101,
      title: "Sample issue: example emails land in spam",
      summary: "Placeholder until issues come from factory-hub in phase C.",
      projectKey: null,
      source: "sample data",
      age: "2d",
    },
  ],
};

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function formatCents(cents: number): string {
  const sign = cents < 0 ? "−" : "";
  return `${sign}$${(Math.abs(cents) / 100).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [year, monthIndex] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year!, monthIndex! - 1 + delta, 1));
  return shifted.toISOString().slice(0, 7);
}

/** Groups a month's tasks the way the Life table shows them. */
export function groupLifeTasks(tasks: ReadonlyArray<LifeTask>, month: string) {
  const open: LifeTask[] = [];
  const carried: LifeTask[] = [];
  const done: LifeTask[] = [];
  for (const task of tasks) {
    if (task.doneAt !== null) {
      if (monthKey(task.doneAt) === month) done.push(task);
    } else if (monthKey(task.due) === month) open.push(task);
    else if (monthKey(task.due) < month) carried.push(task);
  }
  return { open, carried, done };
}
