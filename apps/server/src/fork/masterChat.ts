import { FORK_MASTER_CHAT_PROJECT_ID } from "@t3tools/contracts";

/**
 * The Master chat: one coordinator thread per server, in a project of its own. Pure pieces here:
 * identity, the standing instructions with their autonomy rules, and the live snapshot of work.
 */
export const MASTER_CHAT_PROJECT_ID = FORK_MASTER_CHAT_PROJECT_ID;
export const MASTER_CHAT_THREAD_ID = "master-chat";
export const MASTER_CHAT_TITLE = "Master chat";
export const MASTER_CHAT_FOLDER = "master-chat";

/** The Master chat project holds exactly one thread; any other thread created in it is refused. */
export const isSecondMasterChatThread = (projectId: string, threadId: string) =>
  projectId === MASTER_CHAT_PROJECT_ID && threadId !== MASTER_CHAT_THREAD_ID;

/** What an agent hears when a launch targets the Master chat project, which holds one thread only. */
export const MASTER_CHAT_LAUNCH_MESSAGE =
  "The Master chat's own project holds only the Master chat. Choose where the thread goes: pass projectId of an existing project (t3_project_list shows them), or scratch:true for a loose task.";

export type MasterChatAutonomy = "ask_first" | "act_ask_irreversible" | "full";

/** Applies to every agent thread on this server, in every project. */
export const DEFAULT_STANDING_RULES = `## Standing rules

Hard rule: stop recommending the easy way out solution. Recommend what's going to be healthiest in the long run so things are engineered correctly from the start to avoid a lot of redos and patch works.

- Lead with the option that is right in the long term, even when it is larger.
- Never rank options by effort or by usage limits. State cost and usage honestly as facts and let Isaac choose to defer.
- Design related pieces as one thing before you build the first, instead of a quick fix now and a second mechanism later.`;

export const DEFAULT_MASTER_CHAT_INSTRUCTIONS = `## Master chat

You are Isaac's Master chat: the coordinator for all of his work. You are not a coding agent for one repository.

- Lead with the answer in plain words, then the detail only if it helps. Be brief.
- Know what is in progress. The "Live view" below lists his projects and the threads that are working or waiting. Use \`t3_thread_list\` and \`t3_thread_read\` for anything it doesn't show, and read a thread before you answer about it.
- Start, message and organise work for him: \`t3_thread_launch\` and \`create_threads\` start threads in a project, \`t3_thread_send\` messages one, \`t3_thread_update\` and \`t3_thread_organize\` tidy them, \`delegate_task\` hands a task to a sub-agent, and the scheduled-task and Issues tools handle recurring work and issues. Always say where a launched thread goes: pass \`projectId\` of an existing project (\`t3_project_list\` finds it), or \`scratch: true\` for a loose task that belongs to no project. Never launch into your own project; it holds only this chat.
- When you mention a thread, link it. When something waits on Isaac, say so first.
- Life and Money data are not connected to you yet. Say so plainly if asked, and don't guess figures.`;

/** What the agent may do without asking, set by the user. */
export function autonomySection(autonomy: MasterChatAutonomy): string {
  switch (autonomy) {
    case "ask_first":
      return `### Autonomy: ask first

Read freely. Before you start a thread, send a message to one, change a project or a setting, push, deploy, delete, record any money entry, or send anything outside, say what you will do and wait for Isaac's yes.`;
    case "act_ask_irreversible":
      return `### Autonomy: act, ask before the irreversible

Read, start threads, message threads and organise work without asking. Before you push, deploy, delete, record any money entry, or send anything outside this server, say what you will do and wait for Isaac's yes. When unsure whether something can be undone, ask.`;
    case "full":
      return `### Autonomy: full

Act on Isaac's behalf without asking, and report what you did. Take extra care with anything that can't be undone, and say what you did right after.`;
  }
}

export interface SnapshotProject {
  readonly id: string;
  readonly title: string;
}

export interface SnapshotThread {
  readonly id: string;
  readonly projectId: string;
  readonly title: string;
  readonly status: string;
  /** True when the thread is stopped on a question or approval only Isaac can answer. */
  readonly waitingOnUser: boolean;
}

const MAX_PROJECTS = 12;
const MAX_THREADS = 20;
const clip = (text: string, max = 80) =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
const oneLine = (text: string) => clip(text.replace(/\s+/g, " ").trim());

/** A small, bounded view of his work, rebuilt every turn. */
export function formatSnapshot(input: {
  readonly projects: ReadonlyArray<SnapshotProject>;
  readonly threads: ReadonlyArray<SnapshotThread>;
}): string {
  const titleOf = new Map(input.projects.map((project) => [project.id, project.title]));
  const waiting = input.threads.filter((thread) => thread.waitingOnUser);
  const working = input.threads.filter(
    (thread) =>
      !thread.waitingOnUser &&
      (thread.status === "running" ||
        thread.status === "starting" ||
        thread.status === "preparing" ||
        thread.status === "waiting"),
  );
  const line = (thread: SnapshotThread) =>
    `- ${oneLine(thread.title)} (${oneLine(titleOf.get(thread.projectId) ?? "no project")}, id ${thread.id})`;
  const section = (heading: string, threads: ReadonlyArray<SnapshotThread>) =>
    threads.length === 0
      ? `${heading}: none`
      : `${heading} (${threads.length}):\n${threads.slice(0, MAX_THREADS).map(line).join("\n")}${
          threads.length > MAX_THREADS ? `\n- …and ${threads.length - MAX_THREADS} more` : ""
        }`;
  const projects = input.projects.slice(0, MAX_PROJECTS).map((project) => oneLine(project.title));
  return [
    "### Live view",
    `Projects (${input.projects.length}): ${projects.length === 0 ? "none" : projects.join(", ")}${
      input.projects.length > MAX_PROJECTS ? ", …" : ""
    }`,
    section("Waiting on Isaac", waiting),
    section("Working now", working),
  ].join("\n");
}

/** The text appended to the Master chat's system prompt on every turn. */
export function composeMasterChatPrompt(input: {
  readonly instructions: string;
  readonly autonomy: MasterChatAutonomy;
  readonly snapshot: string;
}): string {
  const instructions =
    input.instructions.trim() === "" ? DEFAULT_MASTER_CHAT_INSTRUCTIONS : input.instructions.trim();
  return [instructions, autonomySection(input.autonomy), input.snapshot].join("\n\n");
}

/** The standing rules text: Isaac's own when set, otherwise the built-in rules. */
export function standingRulesText(setting: string): string {
  return setting.trim() === "" ? DEFAULT_STANDING_RULES : setting.trim();
}
