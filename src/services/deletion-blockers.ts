import { NewConfigurationManagement, deleteConfigurationSandbox } from "@custom-widget/sdk";
import type { ObjectSet } from "@osdk/client";
import { client } from "./client.js";

export interface ConfigurationSummary {
  id: string;
  name: string;
  project: string;
  parents: readonly string[];
}

export interface DeletionBlockers {
  target: ConfigurationSummary;
  children: ConfigurationSummary[];
}

// Exact relationship API: singular = children; plural = parents.
// Follow links, not stored ancestor rows or parent-name text filters.
export async function loadDeletionBlockers(
  selection: ObjectSet<NewConfigurationManagement>,
  signal?: AbortSignal,
): Promise<DeletionBlockers | null> {
  signal?.throwIfAborted();
  const page = await selection.fetchPage({ $pageSize: 2 });
  signal?.throwIfAborted();
  if (page.data.length === 0) return null;
  if (page.data.length !== 1 || page.nextPageToken != null) {
    throw new Error("Select exactly one configuration to review its children.");
  }

  const configuration = page.data[0];
  const summarize = (item: typeof configuration): ConfigurationSummary => ({
    id: item.$primaryKey,
    name: item.configurationName || item.$primaryKey,
    project: item.projectName ?? "",
    parents: [...new Set(item.parentConfigurationName ?? [])],
  });
  const childrenById = new Map<string, ConfigurationSummary>();
  for await (const child of configuration.$link.newConfigurationManagement.asyncIter()) {
    signal?.throwIfAborted();
    childrenById.set(child.$primaryKey, summarize(child));
  }
  signal?.throwIfAborted();

  return {
    target: summarize(configuration),
    children: [...childrenById.values()].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) ||
      a.id.localeCompare(b.id),
    ),
  };
}

export function configurationToOpen(id: string) {
  return client(NewConfigurationManagement).where({ primaryKey_: id });
}

// The action checks children and atomically removes the configuration and its
// project-scoped Configuration Schema records. Deploy the updated DeleteConf
// backing function; no separate widget-side cleanup action is performed.
// The other action parameters are optional and deliberately omitted.
export async function deleteConfiguration(id: string): Promise<void> {
  await client(deleteConfigurationSandbox).applyAction({ conf1: id }, { $returnEdits: true });
}
