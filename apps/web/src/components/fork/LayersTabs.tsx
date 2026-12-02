import { useNavigate } from "@tanstack/react-router";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FilterIcon,
  PlusIcon,
  SearchIcon,
} from "lucide-react";
import { msg, T, useGT, useMessages } from "gt-react";
import { useState, type ReactNode } from "react";

import { cn, randomUUID } from "~/lib/utils";
import { useAtomValue } from "@effect/atom-react";
import { limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { Badge } from "~/components/ui/badge";
import { LimitWindows } from "~/components/usage/UsageLimits";
import { environmentPresentations } from "~/state/presentation";
import { Button } from "~/components/ui/button";
import { ProjectFavicon } from "~/components/ProjectFavicon";
import {
  Menu,
  MenuItem,
  MenuItemDetail,
  MenuItemLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "~/components/ui/menu";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { useVisibleThreadShells } from "~/state/entities";
import { useSidebarProjectGroups } from "~/hooks/useSidebarProjectGroups";

import { groupFactoryProjects, type AttentionKind } from "./factoryData";
import { isMasterChatProject } from "./useMasterChat";
import {
  formatCents,
  groupLifeTasks,
  monthKey,
  shiftMonth,
  type LayersData,
  type LifeTask,
  type MoneyEntry,
  type MoneyTableKind,
} from "./layersData";

function monthLabel(month: string, locale: string | undefined) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function MonthSwitcher(props: {
  month: string;
  currentMonth: string;
  onChange: (month: string) => void;
}) {
  const gt = useGT();
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 rounded-lg border border-border px-1">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={gt("Previous month")}
          onClick={() => props.onChange(shiftMonth(props.month, -1))}
        >
          <ChevronLeftIcon />
        </Button>
        <span className="min-w-32 text-center font-medium text-sm">
          {monthLabel(props.month, undefined)}
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={gt("Next month")}
          onClick={() => props.onChange(shiftMonth(props.month, 1))}
        >
          <ChevronRightIcon />
        </Button>
      </div>
      {props.month === props.currentMonth ? null : (
        <Button size="compact" variant="ghost" onClick={() => props.onChange(props.currentMonth)}>
          <T>This month</T>
        </Button>
      )}
    </div>
  );
}

function GroupHeader(props: { title: ReactNode; count: number; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-border border-b py-2 font-medium text-sm">
      <span>{props.title}</span>
      <span className="text-muted-foreground tabular-nums">{props.count}</span>
      <div className="flex-1" />
      {props.action}
    </div>
  );
}

function repoLabel(project: SidebarProjectSnapshot) {
  const repo = project.repositoryIdentity;
  return repo?.owner && repo.name ? `${repo.owner}/${repo.name}` : null;
}

function ProjectPicker(props: {
  projects: ReadonlyArray<SidebarProjectSnapshot>;
  value: string | null;
  onChange: (projectKey: string | null) => void;
}) {
  const gt = useGT();
  const selected = props.projects.find((project) => project.projectKey === props.value) ?? null;
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            size="compact"
            variant="ghost-muted"
            className="w-full justify-start"
            aria-label={gt("Project")}
          />
        }
      >
        {selected ? (
          <>
            <ProjectFavicon project={selected} className="size-3.5" />
            <span className="min-w-0 flex-1 truncate text-left text-foreground">
              {selected.displayName}
            </span>
          </>
        ) : (
          <span className="flex-1 text-left">{gt("Set project")}</span>
        )}
        <ChevronDownIcon className="size-3.5 opacity-60" />
      </MenuTrigger>
      <MenuPopup align="start">
        {props.projects.map((project) => (
          <MenuItem key={project.projectKey} onClick={() => props.onChange(project.projectKey)}>
            <ProjectFavicon project={project} className="size-3.5" />
            <MenuItemLabel>{project.displayName}</MenuItemLabel>
            <MenuItemDetail>{repoLabel(project) ?? gt("no repo")}</MenuItemDetail>
          </MenuItem>
        ))}
        {selected ? (
          <MenuItem onClick={() => props.onChange(null)}>
            <MenuItemLabel>{gt("No project")}</MenuItemLabel>
          </MenuItem>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}

const TASK_GRID = "grid grid-cols-[minmax(10rem,1fr)_minmax(7rem,11rem)_8rem] items-center gap-3";

function TaskRow(props: {
  task: LifeTask;
  projects: ReadonlyArray<SidebarProjectSnapshot>;
  onChange: (task: LifeTask) => void;
  today: string;
}) {
  const gt = useGT();
  const { task } = props;
  return (
    <div className={cn(TASK_GRID, "border-border border-b py-2 text-sm")}>
      <label className="flex min-w-0 items-center gap-3">
        <input
          type="checkbox"
          className="size-4 shrink-0 appearance-none rounded-full border border-muted-foreground/60 checked:border-primary checked:bg-primary"
          checked={task.doneAt !== null}
          aria-label={gt("Done")}
          onChange={(event) =>
            props.onChange({ ...task, doneAt: event.target.checked ? props.today : null })
          }
        />
        <input
          className="min-w-0 flex-1 truncate bg-transparent outline-none"
          value={task.title}
          aria-label={gt("Task")}
          onChange={(event) => props.onChange({ ...task, title: event.target.value })}
        />
      </label>
      <ProjectPicker
        projects={props.projects}
        value={task.projectKey}
        onChange={(projectKey) => props.onChange({ ...task, projectKey })}
      />
      <input
        type="date"
        className="h-7 bg-transparent font-mono text-muted-foreground text-xs outline-none"
        value={task.due}
        aria-label={gt("Due")}
        onChange={(event) => props.onChange({ ...task, due: event.target.value || task.due })}
      />
    </div>
  );
}

export function LifeTab(props: { data: LayersData; today: string }) {
  const gt = useGT();
  const currentMonth = monthKey(props.today);
  const [month, setMonth] = useState(currentMonth);
  const [tasks, setTasks] = useState(props.data.tasks);
  const [draft, setDraft] = useState("");
  const [carriedOpen, setCarriedOpen] = useState(false);
  const projects = useSidebarProjectGroups().filter(
    (group) =>
      !group.archived &&
      !group.memberProjects.some((member) => member.isScratch) &&
      !group.memberProjectRefs.some((ref) => isMasterChatProject(ref.projectId)),
  );
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const visibleTasks = tasks.filter(
    (task) =>
      task.title.toLowerCase().includes(query.trim().toLowerCase()) &&
      (projectFilter === "all" ||
        (projectFilter === "none" ? task.projectKey === null : task.projectKey === projectFilter)),
  );
  const groups = groupLifeTasks(visibleTasks, month);
  const monthOnly = (value: string) =>
    new Date(`${value}-01T12:00:00Z`).toLocaleDateString(undefined, {
      month: "long",
      timeZone: "UTC",
    });
  const monthName = monthOnly(month);
  const previousMonthName = monthOnly(shiftMonth(month, -1));
  const update = (next: LifeTask) =>
    setTasks((all) => all.map((task) => (task.id === next.id ? next : task)));
  const addTask = () => {
    const title = draft.trim();
    if (title === "") return;
    setTasks((all) => [
      ...all,
      { id: randomUUID(), title, projectKey: null, due: `${month}-28`, doneAt: null },
    ]);
    setDraft("");
  };
  const row = (task: LifeTask) => (
    <TaskRow key={task.id} task={task} projects={projects} onChange={update} today={props.today} />
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <MonthSwitcher month={month} currentMonth={currentMonth} onChange={setMonth} />
        <div className="flex-1" />
        <label className="flex h-8 w-44 min-w-0 shrink items-center gap-2 rounded-lg border border-border px-2 text-sm">
          <SearchIcon className="size-3.5 text-muted-foreground" />
          <input
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
            placeholder={gt("Search tasks")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <Menu>
          <MenuTrigger render={<Button size="compact" variant="outline" />}>
            <FilterIcon />
            <T>Filters</T>
          </MenuTrigger>
          <MenuPopup align="end">
            <MenuRadioGroup value={projectFilter} onValueChange={setProjectFilter}>
              <MenuRadioItem value="all">{gt("All projects")}</MenuRadioItem>
              <MenuRadioItem value="none">{gt("No project")}</MenuRadioItem>
              {projects.map((project) => (
                <MenuRadioItem key={project.projectKey} value={project.projectKey}>
                  {project.displayName}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuPopup>
        </Menu>
      </div>
      <div>
        <div className={cn(TASK_GRID, "border-border border-b pb-2 text-muted-foreground text-xs")}>
          <span>
            <T>Task</T>
          </span>
          <span>
            <T>Project</T>
          </span>
          <span>
            <T>Due</T>
          </span>
        </div>
        <GroupHeader
          title={gt("Open in {month}", { month: monthName })}
          count={groups.open.length}
        />
        {groups.open.map(row)}
        <label className="flex items-center gap-3 border-border border-b py-2 text-sm">
          <PlusIcon className="size-4 text-muted-foreground" />
          <input
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
            placeholder={gt("Add a task for {month}…", { month: monthName })}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") addTask();
            }}
          />
        </label>
        {groups.carried.length > 0 ? (
          <>
            <GroupHeader
              title={
                <button type="button" onClick={() => setCarriedOpen((open) => !open)}>
                  {gt("Carried over from {month}", { month: previousMonthName })}
                </button>
              }
              count={groups.carried.length}
              action={
                <Button
                  size="compact"
                  variant="ghost-muted"
                  onClick={() =>
                    setTasks((all) =>
                      all.map((task) =>
                        groups.carried.includes(task) ? { ...task, due: `${month}-28` } : task,
                      ),
                    )
                  }
                >
                  {gt("Move all to {month}", { month: monthName })}
                </Button>
              }
            />
            {carriedOpen ? groups.carried.map(row) : null}
          </>
        ) : null}
        <GroupHeader
          title={gt("Done in {month}", { month: monthName })}
          count={groups.done.length}
        />
        {groups.done.map(row)}
      </div>
    </div>
  );
}

const MONEY_TABLES = [
  { kind: "income", title: msg("Income") },
  { kind: "bills", title: msg("Bills and fixed payments") },
  { kind: "spending", title: msg("Other spending") },
] satisfies ReadonlyArray<{ kind: MoneyTableKind; title: unknown }>;

const MONEY_GRID = "grid grid-cols-[5rem_1fr_9rem_7rem] items-center gap-3";

function MoneyTable(props: {
  kind: MoneyTableKind;
  title: (typeof MONEY_TABLES)[number]["title"];
  entries: ReadonlyArray<MoneyEntry>;
  onAdd: (what: string, cents: number) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const [what, setWhat] = useState("");
  const [amount, setAmount] = useState("");
  const total = props.entries.reduce((sum, entry) => sum + entry.amountCents, 0);
  const add = () => {
    const cents = Math.round(Number(amount) * 100);
    if (what.trim() === "" || !Number.isFinite(cents) || cents <= 0) return;
    props.onAdd(what.trim(), cents);
    setWhat("");
    setAmount("");
  };
  return (
    <section className="flex flex-col">
      <h2 className="py-2 font-medium text-sm">{m(props.title)}</h2>
      <div className={cn(MONEY_GRID, "border-border border-b pb-2 text-muted-foreground text-xs")}>
        <span>
          <T>Date</T>
        </span>
        <span>
          <T>What</T>
        </span>
        <span>{props.kind === "income" ? <T>Project</T> : <T>Category</T>}</span>
        <span className="text-right">
          <T>Amount</T>
        </span>
      </div>
      {props.entries.map((entry) => (
        <div key={entry.id} className={cn(MONEY_GRID, "border-border border-b py-2 text-sm")}>
          <span className="font-mono text-muted-foreground text-xs">{dayLabel(entry.date)}</span>
          <span className="truncate">{entry.what}</span>
          <span className="min-w-0 truncate">
            {entry.category === null ? (
              <span className="text-muted-foreground">
                {props.kind === "income" ? gt("Set project") : ""}
              </span>
            ) : (
              <Badge variant="outline" size="sm">
                {entry.category}
              </Badge>
            )}
          </span>
          <span className="text-right font-mono tabular-nums">
            {formatCents(entry.amountCents)}
          </span>
        </div>
      ))}
      <div className={cn(MONEY_GRID, "border-border border-b py-2 text-sm")}>
        <PlusIcon className="size-4 text-muted-foreground" />
        <input
          className="min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
          placeholder={gt("Add a row")}
          value={what}
          onChange={(event) => setWhat(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
          }}
        />
        <span />
        <input
          className="bg-transparent text-right font-mono outline-none placeholder:text-muted-foreground"
          inputMode="decimal"
          placeholder="0.00"
          aria-label={gt("Amount")}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
          }}
        />
      </div>
      <div className={cn(MONEY_GRID, "py-2 text-sm")}>
        <span className="col-span-3 text-muted-foreground">
          <T>Total</T>
        </span>
        <span className="text-right font-medium font-mono tabular-nums">{formatCents(total)}</span>
      </div>
    </section>
  );
}

export function MoneyTab(props: { data: LayersData; today: string }) {
  const gt = useGT();
  const currentMonth = monthKey(props.today);
  const [month, setMonth] = useState(currentMonth);
  const [view, setView] = useState<"month" | "year">("month");
  const [entries, setEntries] = useState(props.data.money);
  const inMonth = entries.filter((entry) => monthKey(entry.date) === month);
  const sum = (list: ReadonlyArray<MoneyEntry>, kinds: ReadonlyArray<MoneyTableKind>) =>
    list.filter((e) => kinds.includes(e.table)).reduce((total, e) => total + e.amountCents, 0);
  const totalIn = sum(inMonth, ["income"]);
  const totalOut = sum(inMonth, ["bills", "spending"]);
  const year = month.slice(0, 4);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {view === "month" ? (
          <MonthSwitcher month={month} currentMonth={currentMonth} onChange={setMonth} />
        ) : (
          <span className="font-medium text-sm">{year}</span>
        )}
        <ToggleGroup
          aria-label={gt("Money view")}
          variant="segmented"
          value={[view]}
          onValueChange={(next) => {
            if (next[0] === "month" || next[0] === "year") setView(next[0]);
          }}
        >
          <Toggle value="month">
            <T>Month</T>
          </Toggle>
          <Toggle value="year">
            <T>Year</T>
          </Toggle>
        </ToggleGroup>
        <div className="flex-1" />
        {view === "month" ? (
          <div className="flex items-center gap-4 text-muted-foreground text-sm">
            <span>
              <T>In</T> <span className="font-mono text-foreground">{formatCents(totalIn)}</span>
            </span>
            <span>
              <T>Out</T> <span className="font-mono text-foreground">{formatCents(totalOut)}</span>
            </span>
            <span>
              <T>Left over</T>{" "}
              <span className="font-mono text-foreground">{formatCents(totalIn - totalOut)}</span>
            </span>
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-3 rounded-lg bg-card px-3 py-2 text-sm">
        <span className="text-muted-foreground">{props.data.balance.label}</span>
        <span className="font-mono">{formatCents(props.data.balance.cents)}</span>
        <span className="text-muted-foreground text-xs">{dayLabel(props.data.balance.asOf)}</span>
        <div className="flex-1" />
        <SharedTooltipTrigger label={gt("Writing to Coach arrives in phase B")} render={<span />}>
          <Button size="compact" disabled>
            <T>Update balance</T>
          </Button>
        </SharedTooltipTrigger>
      </div>
      {view === "year" ? (
        <YearTable
          year={year}
          entries={entries}
          accounts={props.data.accounts}
          currentMonth={currentMonth}
          onOpenMonth={(m) => {
            setMonth(m);
            setView("month");
          }}
        />
      ) : (
        MONEY_TABLES.map((table) => (
          <MoneyTable
            key={table.kind}
            kind={table.kind}
            title={table.title}
            entries={inMonth.filter((entry) => entry.table === table.kind)}
            onAdd={(what, cents) =>
              setEntries((all) => [
                ...all,
                {
                  id: randomUUID(),
                  table: table.kind,
                  date: month === currentMonth ? props.today : `${month}-01`,
                  what,
                  category: null,
                  amountCents: cents,
                },
              ])
            }
          />
        ))
      )}
    </div>
  );
}

function YearTable(props: {
  year: string;
  entries: ReadonlyArray<MoneyEntry>;
  accounts: LayersData["accounts"];
  currentMonth: string;
  onOpenMonth: (month: string) => void;
}) {
  const months = Array.from(
    { length: 12 },
    (_, index) => `${props.year}-${String(index + 1).padStart(2, "0")}`,
  );
  const total = (month: string, kind: MoneyTableKind) =>
    props.entries
      .filter((entry) => entry.table === kind && monthKey(entry.date) === month)
      .reduce((sum, entry) => sum + entry.amountCents, 0);
  const rows = [
    { key: "income", label: msg("Income"), value: (m: string) => total(m, "income") },
    { key: "bills", label: msg("Bills and fixed"), value: (m: string) => total(m, "bills") },
    { key: "spending", label: msg("Other spending"), value: (m: string) => total(m, "spending") },
    {
      key: "left",
      label: msg("Left over"),
      value: (m: string) => total(m, "income") - total(m, "bills") - total(m, "spending"),
    },
  ];
  const mm = useMessages();
  const cell = (cents: number) => (cents === 0 ? "" : formatCents(cents));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] border-collapse text-sm">
        <thead>
          <tr className="text-muted-foreground text-xs">
            <th className="py-2 pe-3 text-left font-normal" />
            {months.map((m) => (
              <th key={m} className="px-1 py-2 text-right font-normal">
                <button
                  type="button"
                  className={cn(
                    "hover:text-foreground",
                    m === props.currentMonth && "text-foreground",
                  )}
                  onClick={() => props.onOpenMonth(m)}
                >
                  {new Date(`${m}-01T12:00:00Z`).toLocaleDateString(undefined, {
                    month: "short",
                    timeZone: "UTC",
                  })}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-border border-t">
              <td className={cn("py-2 pe-3", row.key === "left" && "font-medium")}>
                {mm(row.label)}
              </td>
              {months.map((m) => (
                <td key={m} className="px-1 py-2 text-right font-mono text-xs tabular-nums">
                  {cell(row.value(m))}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-border border-t">
            <td className="pt-4 pb-1 font-medium text-muted-foreground text-xs" colSpan={13}>
              <T>Accounts</T>
            </td>
          </tr>
          {props.accounts.map((account) => (
            <tr key={account.label} className="border-border border-t">
              <td className="py-2 pe-3">{account.label}</td>
              {months.map((m) => (
                <td key={m} className="px-1 py-2 text-right font-mono text-xs tabular-nums">
                  {m === props.currentMonth ? formatCents(account.cents) : ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ATTENTION_LABEL = {
  answer: msg("Needs answer"),
  approve: msg("Needs approval"),
  review: msg("Ready to review"),
} satisfies Record<AttentionKind, unknown>;

function ClaudeUsage() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const [now] = useState(() => Date.now());
  const provider = [...presentations.values()]
    .flatMap((presentation) => presentation.serverConfig?.providers ?? [])
    .find(
      (candidate) =>
        candidate.enabled &&
        candidate.driver === "claudeAgent" &&
        candidate.usageLimits !== undefined &&
        limitsNotice(candidate.usageLimits) === null,
    );
  if (provider?.usageLimits === undefined) {
    return (
      <p className="text-muted-foreground text-xs">
        <T>Claude usage isn't available from this server yet.</T>
      </p>
    );
  }
  return (
    <LimitWindows
      compact
      driver={provider.driver}
      windows={provider.usageLimits.windows}
      now={now}
    />
  );
}

export function FactoryTab() {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const threads = useVisibleThreadShells();
  const projectGroups = useSidebarProjectGroups();
  const nameByKey = new Map(
    projectGroups.flatMap((group) =>
      group.memberProjectRefs.map(
        (ref) => [`${ref.environmentId}:${ref.projectId}`, group.displayName] as const,
      ),
    ),
  );
  const projects = groupFactoryProjects(
    threads.filter((thread) => !isMasterChatProject(thread.projectId)),
    nameByKey,
  );
  const agentCount = projects.reduce((n, p) => n + p.threads.length, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="font-medium text-sm">
          <T>Agents</T> <span className="tabular-nums">{agentCount}</span>
        </span>
        <div className="flex-1" />
        <Button size="compact" variant="ghost" onClick={() => void navigate({ to: "/usage" })}>
          <T>Open usage</T>
        </Button>
      </div>
      <ClaudeUsage />
      {projects.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground text-sm">
          <T>No agents are working and nothing is waiting on you.</T>
        </p>
      ) : (
        projects.map((project) => (
          <section key={project.key} className="flex flex-col">
            <h2 className="py-2 font-medium text-sm">{project.name}</h2>
            {project.threads.map(({ thread, attention }) => (
              <button
                key={`${thread.environmentId}:${thread.id}`}
                type="button"
                className="flex flex-col items-start gap-0.5 rounded-md px-3 py-2 text-left hover:bg-accent"
                onClick={() =>
                  void navigate({
                    to: "/$environmentId/$threadId",
                    params: { environmentId: thread.environmentId, threadId: thread.id },
                  })
                }
              >
                <span className="text-sm">{thread.title}</span>
                <span
                  className={cn(
                    "text-xs",
                    attention === null ? "text-muted-foreground" : "text-foreground/80",
                  )}
                >
                  {attention === null ? gt("Working") : m(ATTENTION_LABEL[attention])}
                  {thread.branch ? (
                    <span className="text-muted-foreground"> · {thread.branch}</span>
                  ) : null}
                </span>
              </button>
            ))}
          </section>
        ))
      )}
    </div>
  );
}
