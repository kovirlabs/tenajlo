import { useState } from "react";
import type { Repository } from "../bindings";
import { useT } from "../i18n";
import { useRepoStore, useSelectedRepository } from "../stores/repoStore";
import { useUiStore } from "../stores/uiStore";
import { ConfirmDialog } from "./ConfirmDialog";
import { ContextMenu } from "./ContextMenu";
import { Popover } from "./Popover";

type Menu = { repo: Repository; x: number; y: number } | null;

/** Toolbar "Current repository" dropdown with filter, "Add local…", and a right-click
 *  "Remove from list…" per repository. */
export function RepoDropdown() {
  const { t, tx } = useT();
  const selected = useSelectedRepository();
  const repositories = useRepoStore((s) => s.repositories);
  const select = useRepoStore((s) => s.select);
  const addLocal = useRepoStore((s) => s.addLocal);
  const remove = useRepoStore((s) => s.remove);
  const [filter, setFilter] = useState("");
  const open = useUiStore((s) => s.repoPickerOpen);
  const setRepoPickerOpen = useUiStore((s) => s.setRepoPickerOpen);
  const [menu, setMenu] = useState<Menu>(null);
  const [confirmRemove, setConfirmRemove] = useState<Repository | null>(null);

  // Each opening starts with an empty filter.
  const setOpen = (next: boolean) => {
    if (!next) setFilter("");
    setRepoPickerOpen(next);
  };

  const needle = filter.trim().toLowerCase();
  const shown = repositories.filter((r) => r.name.toLowerCase().includes(needle));

  const openMenu = (repo: Repository, x: number, y: number) => {
    setOpen(false);
    setMenu({ repo, x, y });
  };

  return (
    <>
      <Popover
        open={open}
        onOpenChange={setOpen}
        ariaLabel={t("repoDropdown.currentRepository")}
        label={
          <span className="toolbar-label">
            <small>{t("repoDropdown.currentRepository")}</small>
            <span className="toolbar-value" title={selected?.name}>
              {selected?.name ?? t("repoDropdown.none")}
            </span>
          </span>
        }
      >
        {(close) => (
          <div className="picker">
            <input
              className="picker-filter"
              placeholder={t("repoDropdown.filter")}
              aria-label={t("repoDropdown.filterRepositories")}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                const first = shown[0];
                if (e.key === "Enter" && first) {
                  e.preventDefault();
                  close();
                  void select(first.id);
                }
              }}
              autoFocus
            />
            <ul className="picker-list">
              {shown.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={r.id === selected?.id ? "picker-item current" : "picker-item"}
                    title={r.path}
                    onClick={() => {
                      close();
                      void select(r.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openMenu(r, e.clientX, e.clientY);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        openMenu(r, rect.left + 24, rect.bottom);
                      }
                    }}
                  >
                    {r.name}
                    {r.missing && <span className="muted"> {t("repoDropdown.missing")}</span>}
                  </button>
                </li>
              ))}
              {shown.length === 0 && (
                <li className="muted picker-empty">{t("repoDropdown.noRepositories")}</li>
              )}
            </ul>
            <div className="picker-footer">
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  close();
                  useUiStore.getState().openDialog("clone");
                }}
              >
                {t("repoDropdown.clone")}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  close();
                  useUiStore.getState().openDialog("newRepository");
                }}
              >
                {t("repoDropdown.new")}
              </button>
              <button
                type="button"
                onClick={() => {
                  close();
                  void addLocal();
                }}
              >
                {t("repoDropdown.addLocal")}
              </button>
            </div>
          </div>
        )}
      </Popover>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={[
            {
              label: t("repoDropdown.removeFromList"),
              onSelect: () => setConfirmRemove(menu.repo),
            },
          ]}
          onClose={() => setMenu(null)}
        />
      )}
      <ConfirmDialog
        open={confirmRemove !== null}
        title={t("repoDropdown.removeTitle")}
        confirmLabel={t("repoDropdown.remove")}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          const repo = confirmRemove;
          setConfirmRemove(null);
          if (repo) void remove(repo.id);
        }}
      >
        <p>{tx("repoDropdown.removeBody", { name: <strong>{confirmRemove?.name}</strong> })}</p>
      </ConfirmDialog>
    </>
  );
}
