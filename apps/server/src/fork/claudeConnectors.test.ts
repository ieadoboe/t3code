import { describe, expect, it } from "vite-plus/test";

import { claudeAiConnectorPolicy } from "./claudeConnectors.ts";

const scratch = "/home/t3/scratch";

describe("claudeAiConnectorPolicy", () => {
  it("switches claude.ai connectors off for a coding thread in a project folder", () => {
    expect(claudeAiConnectorPolicy({}, "/Users/me/Developer/townsquar", scratch)).toEqual({
      ENABLE_CLAUDEAI_MCP_SERVERS: "false",
    });
  });

  it("leaves them on for the master chat in the no-project folder", () => {
    expect(claudeAiConnectorPolicy({ A: "1" }, `${scratch}/thread-7`, scratch)).toEqual({ A: "1" });
  });

  it("doesn't treat a sibling folder that shares the prefix as scratch", () => {
    expect(
      claudeAiConnectorPolicy({}, `${scratch}-other/x`, scratch).ENABLE_CLAUDEAI_MCP_SERVERS,
    ).toBe("false");
  });

  it("switches them off when the folder or the scratch root is unknown", () => {
    expect(claudeAiConnectorPolicy({}, undefined, scratch).ENABLE_CLAUDEAI_MCP_SERVERS).toBe(
      "false",
    );
    expect(claudeAiConnectorPolicy({}, `${scratch}/x`, undefined).ENABLE_CLAUDEAI_MCP_SERVERS).toBe(
      "false",
    );
  });
});
