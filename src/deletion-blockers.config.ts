import { NewConfigurationManagement } from "@custom-widget/sdk";
import { defineConfig } from "@osdk/widget.client";

export default defineConfig({
  id: "configurationDeletionBlockers",
  name: "Configuration deletion blockers",
  description: "Resolve blocking children or confirm deletion of a configuration with no children.",
  type: "workshop",
  parameters: {
    deletionTarget: {
      displayName: "Configuration to delete",
      type: "objectSet",
      allowedType: NewConfigurationManagement,
    },
    childToOpen: {
      displayName: "Child to open",
      type: "objectSet",
      allowedType: NewConfigurationManagement,
    },
  },
  events: {
    deletionSucceeded: {
      displayName: "Configuration deleted",
      parameterUpdateIds: [],
    },
    openChild: {
      displayName: "Open child configuration",
      parameterUpdateIds: ["childToOpen"],
    },
    close: {
      displayName: "Close blocker overlay",
      parameterUpdateIds: [],
    },
  },
});
