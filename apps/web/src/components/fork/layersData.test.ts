import { describe, expect, it } from "vite-plus/test";

import { formatCents, groupLifeTasks, shiftMonth, type LifeTask } from "./layersData";

const task = (over: Partial<LifeTask>): LifeTask => ({
  id: "x",
  title: "x",
  projectKey: null,
  due: "2026-12-10",
  doneAt: null,
  ...over,
});

describe("groupLifeTasks", () => {
  it("splits open, carried over and done for the month", () => {
    const groups = groupLifeTasks(
      [
        task({ id: "open" }),
        task({ id: "carried", due: "2026-11-02" }),
        task({ id: "done", doneAt: "2026-12-03" }),
        task({ id: "next", due: "2027-01-02" }),
        task({ id: "doneBefore", doneAt: "2026-11-30" }),
      ],
      "2026-12",
    );
    expect(groups.open.map((t) => t.id)).toEqual(["open"]);
    expect(groups.carried.map((t) => t.id)).toEqual(["carried"]);
    expect(groups.done.map((t) => t.id)).toEqual(["done"]);
  });
});

describe("shiftMonth", () => {
  it("crosses year boundaries", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
});

describe("formatCents", () => {
  it("formats negatives with a minus sign", () => {
    expect(formatCents(-45_594)).toBe("−$455.94");
  });
});
