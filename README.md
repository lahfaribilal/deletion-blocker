# Configuration deletion

One widget handles both cases: configurations with children show the existing blocker list and child-edit navigation; configurations without children show confirmation and invoke the existing guarded Delete action. Only **Delete configuration** persists changes. Opening, refreshing, searching, and cancelling do not.

## Update the deployed widget

Include `deleteConfigurationSandbox` in the Foundry project's Ontology SDK resources and regenerate the SDK. Keep `NewConfigurationManagement` and its relationships. The [action contract](../docs/new-configuration-management/osdk/delete-configuration-osdk.md) establishes `conf1`; the user confirmed the other two parameters are optional. The service omits them.

Copy all four replacements together before building, with local paths relative to this directory:

1. `src/services/deletion-blockers.ts` → `src/block-conf-deletion/services/deletion-blockers.ts`.
2. `src/deletion-blockers.config.ts` → `src/block-conf-deletion/deletion-blockers.config.ts`.
3. `src/deletion-blockers.css` → `src/block-conf-deletion/deletion-blockers.css`.
4. `src/deletion-blockers.tsx` → `src/block-conf-deletion/deletion-blockers.tsx`.

Keep the existing singleton `services/client.ts`, working HTML, Vite configuration, package files, and generated dependency versions. In Foundry the HTML is beside the TSX: retain `src="./deletion-blockers.tsx"`. Local standalone HTML uses `./src/deletion-blockers.tsx`. Keep the config import in TSX for manifest discovery and `ObjectSet` import from `@osdk/client` to avoid the previously observed duplicate API type mismatch.

## Workshop bindings

Use one Workshop Delete button to open the existing overlay for both leaves and configurations with children. Keep it visible and set its no-selection condition to **Disabled**, rather than Hidden. Preserve other permission/eligibility conditions. The widget does not replace the toolbar button.

| Parameter/event | Binding |
|---|---|
| `deletionTarget` | Main configuration table Active object, exactly one configuration. |
| `childToOpen` | Existing separate writable Child to inspect object-set variable. |
| `openChild` | Existing dedicated child-edit overlay and Inline Action Form for Edit Configuration, using Child to inspect. Preserve its successful-submit close event. |
| `close` | Close the deletion overlay. |
| `deletionSucceeded` (Configuration deleted) | Clear/update the host selection and refresh surrounding data as required, then close the deletion overlay. |

The new success event fires only after the action resolves. Bind its host actions in Workshop; emitting it alone cannot refresh or close the host. If unbound, the widget stays on its success screen with Close. Exact host variable/refresh event names depend on the application. Keep the target stable during processing; the UI retains the submitted identity even if the host changes selection.

Keep the established Child to inspect initialization: primary key equals a nonexistent constant such as `__no_child_selected__`, producing zero matches instead of the uninitialized all-objects set. Widget navigation replaces it with the clicked child's primary-key-filtered set.

## Behavior

- Follows direct children via `$link.newConfigurationManagement`; parents are `newConfigurationManagements`. No project filter or stored ancestry query. Loads all pages, deduplicates primary keys, and sorts naturally.
- Search appears for more than five children and filters display only. After child edits, return and Refresh. Zero children exposes confirmation in the same widget.
- Empty, multiple, loading, and failed selections cannot submit. Confirmation identifies the target by name/project; the action receives its primary key.
- An immediate lock prevents duplicate clicks. Controls cannot close/retry during submission. Success and the host event follow the awaited action.
- The backing action remains authoritative if a child appears after the UI read or the viewer cannot see every child. Rejection, permission errors, and network failures show an error, without success or automatic retry. Refresh and inspect state before resubmitting after uncertain outcomes.
- Deploy the self-contained `DeleteConf` from `src/delete-configuration.ts` into the delete function's Foundry branch to clean up Configuration Schema in the same action. It does not depend on the edit branch's `configuration-lineage.ts`. The action removes project-scoped child/ancestor name matches before deleting the leaf. Include the supplied imports and schema type in its `@Edits`, permitting those edits. This adds no widget call, input, or event; see [function wiring](../src/README.md#deletion-protection). Already orphaned records and other projects' legacy references are outside this cleanup.
- A host-event failure after persistence stays a success with a refresh instruction. Host unmounting does not cancel an already submitted action.

## Verification

Run `node --test tests/deletion-blockers.test.cjs tests/configuration-lineage.test.cjs` from the root (Node 24+). Mocks check queries, exact action inputs, awaited persistence, and failure propagation. No local generated SDK/dependencies exist; Foundry compilation, authentication, and action permission checks remain live.

[Compact preview](compact-preview.html) shows the blocker, long list, and confirmation layouts using production CSS and sample data. It simulates user actions without connecting to Foundry.

Focused Foundry checks:

1. No selection: toolbar Delete visible and disabled. A parent or leaf opens the same widget.
2. Parent: children, search, Open, child edit, and Refresh still work. Delete disabled while children remain.
3. Leaf: Cancel changes nothing. Confirm deletes the exact target once, shows pending then success; verify the object is gone and host selection/overlay updates.
4. Add a child after opening leaf confirmation: the backing guard rejects deletion; Refresh shows the blocker.
5. Permission/network failure: no success event or automatic retry; inspect state before retrying.
6. Check narrow width, switching targets, and reopening after success.

Official mechanics: [OSDK actions](https://palantir.github.io/osdk-ts/sdk/actions), [widget parameters/events](https://www.palantir.com/docs/foundry/custom-widgets/parameters-and-events).
