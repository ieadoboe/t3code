/**
 * Fork rule: claude.ai connectors (Gmail, Coach and the like) reach only threads without a project,
 * which is where the master chat lives. Coding agents work in project folders and never get them.
 */
export function claudeAiConnectorPolicy(
  environment: NodeJS.ProcessEnv,
  cwd: string | undefined,
  scratchRoot: string | undefined,
  separator = "/",
): NodeJS.ProcessEnv {
  const inScratch =
    scratchRoot !== undefined &&
    cwd !== undefined &&
    (cwd === scratchRoot ||
      cwd.startsWith(scratchRoot.endsWith(separator) ? scratchRoot : scratchRoot + separator));
  return inScratch ? environment : { ...environment, ENABLE_CLAUDEAI_MCP_SERVERS: "false" };
}
