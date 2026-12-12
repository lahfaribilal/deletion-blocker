import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { FoundryWidget, useFoundryWidgetContext } from "@osdk/widget.client-react";
import config from "./deletion-blockers.config.js";
import { client } from "./services/client.js";
import { configurationToOpen, deleteConfiguration, loadDeletionBlockers } from "./services/deletion-blockers.js";
import type { ConfigurationSummary, DeletionBlockers } from "./services/deletion-blockers.js";
import "./deletion-blockers.css";

const useWidgetContext = useFoundryWidgetContext.withTypes<typeof config>();

type DeleteState = { phase: "idle" } | {
  phase: "deleting" | "deleted" | "error";
  target: ConfigurationSummary;
  message?: string;
};

function Icon({ kind }: { kind: "branch" | "search" | "refresh" | "warning" | "check" }) {
  const paths = {
    branch: <><rect x="8" y="3" width="8" height="6" rx="1.5" /><path d="M12 9v4M5 16v-3h14v3" /><rect x="2" y="16" width="6" height="5" rx="1" /><rect x="16" y="16" width="6" height="5" rx="1" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1" /></>,
    warning: <><path d="m10.3 4.1-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-2.9l-8-14a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 4h.01" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  };
  return <svg className="db-icon" width="20" height="20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true">{paths[kind]}</svg>;
}

export function DeletionBlockersWidget() {
  const { parameters, emitEvent } = useWidgetContext();
  const selection = parameters.values.deletionTarget?.objectSet;
  const [result, setResult] = useState<DeletionBlockers | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0);
  const [loadedSelection, setLoadedSelection] = useState<typeof selection>();
  const [deletion, setDeletion] = useState<DeleteState>({ phase: "idle" });
  const deleteInFlight = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    setSearch("");
  }, [selection]);

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setLoadedSelection(undefined);
    setError("");
    if (!selection) {
      setPhase("ready");
      return () => controller.abort();
    }
    setPhase("loading");
    loadDeletionBlockers(selection, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setResult(data);
      setLoadedSelection(selection);
      setDeletion(current => current.phase !== "idle" && current.phase !== "deleting" && data && current.target.id !== data.target.id
        ? { phase: "idle" } : current);
      setPhase("ready");
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : "Could not load child configurations.");
      setPhase("error");
    });
    return () => controller.abort();
  }, [selection, revision]);

  const close = () => emitEvent("close", { parameterUpdates: {} });
  const hostLoading = parameters.state === "not-started" || parameters.state === "loading" || parameters.state === "reloading";
  const hostFailed = parameters.state === "failed";
  const loading = hostLoading || phase === "loading";
  const failed = hostFailed || phase === "error";
  const usable = !loading && !failed && result !== null && loadedSelection === selection;
  const count = usable ? result.children.length : 0;
  const query = search.trim().toLocaleLowerCase();
  const visibleChildren = usable ? result.children.filter(child =>
    [child.name, child.id, child.project].some(value => value.toLocaleLowerCase().includes(query)),
  ) : [];

  const refresh = () => {
    if (deleteInFlight.current) return;
    setPhase("loading");
    setDeletion({ phase: "idle" });
    setRevision(value => value + 1);
  };

  const confirmDelete = async () => {
    if (!usable || count !== 0 || deletion.phase !== "idle" || deleteInFlight.current) return;
    const target = result.target;
    // Lock immediately, before React rerenders, and retain this exact identity.
    deleteInFlight.current = true;
    setDeletion({ phase: "deleting", target });
    try {
      await deleteConfiguration(target.id);
    } catch (reason: unknown) {
      if (mounted.current) setDeletion({
        phase: "error", target,
        message: reason instanceof Error ? reason.message : "The delete request could not be confirmed.",
      });
      deleteInFlight.current = false;
      return;
    }
    deleteInFlight.current = false;
    if (!mounted.current) return;
    setDeletion({ phase: "deleted", target });
    // A host-event failure must never turn a completed delete into a retry.
    try {
      await emitEvent("deletionSucceeded", { parameterUpdates: {} });
    } catch {
      if (mounted.current) setDeletion({
        phase: "deleted", target,
        message: "Workshop could not update the surrounding view. Close this panel and refresh it.",
      });
    }
  };

  const deleting = deletion.phase === "deleting";
  const headerWarning = deletion.phase !== "deleted" && (usable || deleting || deletion.phase === "error" || failed);
  const displayedTarget = deletion.phase !== "idle" ? deletion.target : usable ? result.target : undefined;
  const canConfirm = usable && count === 0 && deletion.phase === "idle";
  const showSearch = count > 5 || Boolean(search);

  return (
    <main className="db-widget" aria-labelledby="db-title">
      <header className="db-heading">
        <span className={`db-heading-icon ${headerWarning ? "db-heading-icon--warning" : ""}`} aria-hidden="true">
          <Icon kind={deletion.phase === "deleted" ? "check" : headerWarning ? "warning" : "branch"} />
        </span>
        <div className="db-heading-copy">
          <h1 id="db-title">{deletion.phase === "deleted" ? `Deleted ${deletion.target.name}` : displayedTarget ? `Delete ${displayedTarget.name}` : "Delete configuration"}</h1>
          {displayedTarget && <p className="db-project">{displayedTarget.project || "Project not specified"}</p>}
        </div>
        {!canConfirm && !deleting && (
          <button className="db-button db-button--close" type="button" onClick={close}>Close</button>
        )}
      </header>
      <section className="db-body">
        {deletion.phase !== "idle" ? (
            <section className={`db-state ${deletion.phase === "error" ? "db-state--error" : ""}`}
              role={deletion.phase === "error" ? "alert" : "status"} aria-live="polite">
              {deleting && <span className="db-spinner" aria-hidden="true" />}
              <strong>{deleting ? "Deleting configuration…" : deletion.phase === "deleted" ? "Deletion completed" : "Deletion was not confirmed"}</strong>
              {(deletion.message || deleting) && <p>{deleting ? "Please wait for the result before closing this panel." : deletion.message}</p>}
              {deletion.phase === "error" && <>
                <p>Refresh the configuration and check its current state before trying again.</p>
                <button className="db-button" type="button" onClick={refresh}><Icon kind="refresh" />Refresh</button>
              </>}
            </section>
        ) : failed ? (
          <section className="db-state db-state--error" role="alert">
            <strong>We couldn’t load the dependencies</strong>
            <p>{hostFailed ? "Workshop could not supply the widget parameters. Check its variable bindings." : error}</p>
            <button className="db-button" type="button" onClick={refresh}>Try again</button>
          </section>
        ) : loading || (result !== null && loadedSelection !== selection) ? (
          <section className="db-state" role="status" aria-live="polite">
            <span className="db-spinner" aria-hidden="true" />
            <strong>Checking child configurations</strong>
            <p>Loading the selected configuration’s direct relationships…</p>
          </section>
        ) : !result ? (
          <section className="db-state" role="status">
            <strong>Select a configuration</strong>
            <p>Choose one configuration in Workshop to review its direct children.</p>
          </section>
        ) : (
            count > 0 ? (
              <>
                <div className="db-explanation">
                  <h2>{count} {count === 1 ? "configuration uses" : "configurations use"} {result.target.name} as a parent</h2>
                  <p>Open each child and remove <strong>{result.target.name}</strong> from its parents.
                    If it is the only parent, choose a valid replacement.</p>
                </div>
                {showSearch && <div className="db-toolbar">
                  <label className="db-search"><Icon kind="search" />
                    <input type="search" aria-label="Search child configurations" placeholder="Find a child configuration…"
                      value={search} onChange={event => setSearch(event.currentTarget.value)} /></label>
                </div>}
                <div className="db-list" role="region" aria-label="Blocking child configurations">
                  <table className="db-table"><caption className="db-sr-only">Direct children blocking deletion of {result.target.name}</caption>
                    <thead><tr><th scope="col">Configuration</th><th scope="col">Current parents</th><th scope="col"><span className="db-sr-only">Actions</span></th></tr></thead>
                    <tbody>{visibleChildren.map(child => (
                      <tr key={child.id}>
                        <td className="db-child"><strong>{child.name}</strong>{child.project !== result.target.project && <span>{child.project || "Project not specified"}</span>}</td>
                        <td className="db-parents">{child.parents.length ? child.parents.map((parent, index) => (
                          <React.Fragment key={parent}>{index > 0 && ", "}<span className={parent === result.target.name ? "db-parent--target" : undefined}>{parent}</span></React.Fragment>
                        )) : "Not specified"}</td>
                        <td><button className="db-link" type="button" aria-label={`Edit parents for ${child.name}`}
                          onClick={() => emitEvent("openChild", { parameterUpdates: { childToOpen: configurationToOpen(child.id) } })}>
                          Edit parents</button></td>
                      </tr>
                    ))}</tbody>
                  </table>
                  {visibleChildren.length === 0 && <p className="db-no-results" role="status">No children match “{search}”. All {count} dependencies still block deletion.</p>}
                </div>
                <div className="db-list-actions">
                  {query && <p className="db-list-note" role="status">{visibleChildren.length} of {count} shown</p>}
                  <button type="button" className="db-link" onClick={refresh}><Icon kind="refresh" />Refresh</button>
                </div>
              </>
            ) : (
              <p className="db-confirmation">Delete <strong>{result.target.name}</strong> permanently? This also removes its parent links.</p>
            )
        )}
      </section>

      {canConfirm && <footer className="db-footer">
        <button className="db-button" type="button" onClick={close}>Cancel</button>
        <button className="db-button db-button--danger" type="button"
          onClick={() => { void confirmDelete(); }}>Delete configuration</button>
      </footer>}
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Widget mount element is missing.");
createRoot(root).render(
  <FoundryWidget config={config} client={client}>
    <DeletionBlockersWidget />
  </FoundryWidget>,
);
