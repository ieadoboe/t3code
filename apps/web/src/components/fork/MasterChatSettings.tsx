import { msg, useGT, useMessages } from "gt-react";

import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { SettingsRow, SettingsSection } from "../settings/settingsLayout";
import { useScopedSettings, useUpdateScopedSettings } from "../settings/useScopedSettings";

const AUTONOMY = ["ask_first", "act_ask_irreversible", "full"] as const;
type Autonomy = (typeof AUTONOMY)[number];

const AUTONOMY_LABELS = {
  ask_first: msg("Ask first"),
  act_ask_irreversible: msg("Act, ask before the irreversible"),
  full: msg("Full autonomy"),
} satisfies Record<Autonomy, ReturnType<typeof msg>>;

/** The rules every agent follows and how the Master chat coordinates. Empty text uses the built-in. */
export function MasterChatSettings() {
  const gt = useGT();
  const m = useMessages();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  return (
    <SettingsSection id="coordinator" title={gt("Coordinator")}>
      <SettingsRow
        serverScoped
        settingKeys={["forkStandingRules"]}
        title={gt("Standing rules")}
        description={gt(
          "Added to every agent thread in every project. Leave empty to use the built-in rules.",
        )}
      >
        <div className="mt-3 max-w-2xl pb-3.5">
          <Textarea
            key={settings.forkStandingRules}
            aria-label={gt("Standing rules")}
            rows={6}
            defaultValue={settings.forkStandingRules}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value !== settings.forkStandingRules)
                updateSettings({ forkStandingRules: value });
            }}
          />
        </div>
      </SettingsRow>
      <SettingsRow
        serverScoped
        settingKeys={["forkMasterChatInstructions"]}
        title={gt("Master chat instructions")}
        description={gt(
          "How the Master chat coordinates. Added after the standing rules. Leave empty to use the built-in text.",
        )}
      >
        <div className="mt-3 max-w-2xl pb-3.5">
          <Textarea
            key={settings.forkMasterChatInstructions}
            aria-label={gt("Master chat instructions")}
            rows={6}
            defaultValue={settings.forkMasterChatInstructions}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value !== settings.forkMasterChatInstructions) {
                updateSettings({ forkMasterChatInstructions: value });
              }
            }}
          />
        </div>
      </SettingsRow>
      <SettingsRow
        serverScoped
        settingKeys={["forkMasterChatAutonomy"]}
        title={gt("Master chat autonomy")}
        description={gt(
          "What the Master chat may do without asking. The next message in the Master chat uses the new setting.",
        )}
        control={
          <Select
            value={settings.forkMasterChatAutonomy}
            onValueChange={(value) => {
              if (value !== null) updateSettings({ forkMasterChatAutonomy: value });
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-full sm:w-64"
              aria-label={gt("Master chat autonomy")}
            >
              <SelectValue>
                {(value: Autonomy | null) => (value === null ? "" : m(AUTONOMY_LABELS[value]))}
              </SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              {AUTONOMY.map((value) => (
                <SelectItem key={value} hideIndicator value={value}>
                  {m(AUTONOMY_LABELS[value])}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
    </SettingsSection>
  );
}
