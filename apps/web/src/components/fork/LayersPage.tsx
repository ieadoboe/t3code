import { useNavigate } from "@tanstack/react-router";
import { InboxIcon, MessagesSquareIcon } from "lucide-react";
import { T, useGT } from "gt-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Sheet, SheetPopup, SheetTitle } from "~/components/ui/sheet";
import { SidebarInset } from "~/components/ui/sidebar";
import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useScratchProject } from "~/hooks/useScratchProject";
import { useProjects, useVisibleThreadShells } from "~/state/entities";

import { findMasterChat } from "./factoryData";
import { sampleLayersData, type LayersData } from "./layersData";
import { MasterChatUnavailable } from "./ForkSidebarBody";
import { FactoryTab, LifeTab, MoneyTab } from "./LayersTabs";

type Layer = "life" | "money" | "factory";

const isLayer = (value: unknown): value is Layer =>
  value === "life" || value === "money" || value === "factory";

function InboxSheet(props: {
  data: LayersData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const gt = useGT();
  const [filter, setFilter] = useState<"all" | "issues" | "money">("all");
  const issues = filter === "money" ? [] : props.data.triageIssues;
  const alerts = filter === "issues" ? [] : props.data.moneyAlerts;
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetPopup side="right" className="max-w-xl">
        <div className="flex items-center gap-3 px-5 pt-5 pb-3 pe-12">
          <SheetTitle>
            <T>Inbox</T>
          </SheetTitle>
          <div className="flex-1" />
          <ToggleGroup
            aria-label={gt("Inbox filter")}
            variant="segmented"
            value={[filter]}
            onValueChange={(next) => {
              const value = next[0];
              if (value === "all" || value === "issues" || value === "money") setFilter(value);
            }}
          >
            <Toggle value="all">
              <T>All</T>
            </Toggle>
            <Toggle value="issues">
              <T>Issues</T>
            </Toggle>
            <Toggle value="money">
              <T>Money</T>
            </Toggle>
          </ToggleGroup>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-6">
          {issues.length + alerts.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground text-sm">
              <T>Nothing new.</T>
            </p>
          ) : null}
          {issues.map((issue) => (
            <article
              key={issue.id}
              className="flex flex-col gap-1.5 border-border border-t py-3 first:border-t-0"
            >
              <div className="flex items-center gap-2 text-muted-foreground text-xs">
                <span className="text-foreground/80">
                  {issue.projectKey ?? gt("No project yet")}
                </span>
                <span>
                  #{issue.number} · {issue.source}
                </span>
                <div className="flex-1" />
                <span>{issue.age}</span>
              </div>
              <h3 className="font-medium text-sm">{issue.title}</h3>
              <p className="text-muted-foreground text-sm">{issue.summary}</p>
              <SharedTooltipTrigger
                label={gt("Triage from the Inbox arrives in phase C. Use the Issues page for now.")}
                render={<div className="flex justify-end gap-2 pt-1" />}
              >
                <Button
                  size="compact"
                  disabled
                  title={gt("Starting agents from issues arrives in phase C")}
                >
                  <T>Start agent</T>
                </Button>
                <Button size="compact" variant="outline" disabled>
                  <T>Queue</T>
                </Button>
                <Button size="compact" variant="outline" disabled>
                  <T>Close</T>
                </Button>
              </SharedTooltipTrigger>
            </article>
          ))}
          {alerts.map((alert) => (
            <article
              key={alert.id}
              className="flex flex-col gap-1.5 border-border border-t py-3 first:border-t-0"
            >
              <div className="flex items-center gap-2 text-muted-foreground text-xs">
                <span className="text-foreground/80">
                  <T>Money</T>
                </span>
                <div className="flex-1" />
                <span>{alert.age}</span>
              </div>
              <h3 className="font-medium text-sm">{alert.title}</h3>
              <p className="text-muted-foreground text-sm">{alert.detail}</p>
            </article>
          ))}
          <p className="pt-4 text-muted-foreground text-xs">
            <T>Items leave the Inbox once you triage them.</T>
          </p>
        </div>
      </SheetPopup>
    </Sheet>
  );
}

function MasterChatColumn() {
  const navigate = useNavigate();
  const threads = useVisibleThreadShells();
  const projects = useProjects();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const scratchTarget = scratchEnvironmentId(null);
  const scratchKeys = new Set(
    projects
      .filter((project) => project.isScratch)
      .map((project) => `${project.environmentId}:${project.id}`),
  );
  const master = findMasterChat(threads, scratchKeys);
  return (
    <aside className="hidden w-80 shrink-0 flex-col gap-3 border-border border-s p-4 lg:flex">
      <div className="flex items-center gap-2 font-medium text-sm">
        <MessagesSquareIcon className="size-4" />
        <T>Master chat</T>
      </div>
      {master ? (
        <Button
          variant="outline"
          onClick={() =>
            void navigate({
              to: "/$environmentId/$threadId",
              params: { environmentId: master.environmentId, threadId: master.id },
            })
          }
        >
          <T>Open master chat</T>
        </Button>
      ) : (
        <>
          <Button
            variant="outline"
            disabled={scratchTarget === null}
            onClick={() => {
              if (scratchTarget !== null) void startScratchThread(scratchTarget);
            }}
          >
            <T>Start master chat</T>
          </Button>
          <p className="text-muted-foreground text-xs">
            {scratchTarget === null ? (
              <MasterChatUnavailable />
            ) : (
              <T>Starts a thread without a project. Name it “Master chat” to keep it here.</T>
            )}
          </p>
        </>
      )}
    </aside>
  );
}

export function LayersPage() {
  const gt = useGT();
  const [layer, setLayer] = useState<Layer>("life");
  const [inboxOpen, setInboxOpen] = useState(false);
  const data = sampleLayersData;
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const inboxCount = data.triageIssues.length + data.moneyAlerts.length;
  return (
    <SidebarInset
      {...workspaceAreaProps("layers", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
          <WorkspacePageHeader electron={isElectron} className="relative bg-background">
            <ToggleGroup
              aria-label={gt("Layer")}
              variant="segmented"
              value={[layer]}
              onValueChange={(next) => {
                if (isLayer(next[0])) setLayer(next[0]);
              }}
              className="[-webkit-app-region:no-drag]"
            >
              <Toggle value="life">
                <T>Life</T>
              </Toggle>
              <Toggle value="money">
                <T>Money</T>
              </Toggle>
              <Toggle value="factory">
                <T>Factory</T>
              </Toggle>
            </ToggleGroup>
            <div className="min-w-0 flex-1" />
            <Button
              size="compact"
              variant="outline"
              className="[-webkit-app-region:no-drag]"
              onClick={() => setInboxOpen(true)}
            >
              <InboxIcon />
              <T>Inbox</T>
              <span className="tabular-nums">{inboxCount}</span>
            </Button>
          </WorkspacePageHeader>
          <div className="topbar-scroll-fade min-h-0 flex-1 overflow-y-auto">
            <WorkspacePageContainer width="wide" className="min-h-full gap-4">
              {layer === "life" ? (
                <LifeTab data={data} today={today} />
              ) : layer === "money" ? (
                <MoneyTab data={data} today={today} />
              ) : (
                <FactoryTab />
              )}
            </WorkspacePageContainer>
          </div>
        </div>
        <MasterChatColumn />
      </div>
      <InboxSheet data={data} open={inboxOpen} onOpenChange={setInboxOpen} />
    </SidebarInset>
  );
}
