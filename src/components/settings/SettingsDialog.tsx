import { useUiStore, type SettingsTab } from "../../stores/uiStore";
import { AccountsPanel } from "../accounts/AccountsPanel";
import { Modal } from "../Modal";
import { AboutPanel } from "./AboutPanel";
import { GitPanel } from "./GitPanel";
import { SshKeysPanel } from "./SshKeysPanel";
import { PasswordsPanel } from "./PasswordsPanel";
import { AppearancePanel, RepositoriesPanel } from "./PreferencePanels";
import { useDialog } from "../../hooks/useDialog";
import { useT, type MessageKey } from "../../i18n";

const TABS: { id: SettingsTab; label: MessageKey }[] = [
  { id: "accounts", label: "settings.tab.accounts" },
  { id: "ssh", label: "settings.tab.ssh" },
  { id: "passwords", label: "settings.tab.passwords" },
  { id: "git", label: "settings.tab.git" },
  { id: "repositories", label: "settings.tab.repositories" },
  { id: "appearance", label: "settings.tab.appearance" },
  { id: "about", label: "settings.tab.about" },
];

/** Settings (spec §8.1). Every control saves as soon as it changes. */
export function SettingsDialog() {
  const { open, close } = useDialog("settings");
  const tab = useUiStore((s) => s.settingsTab);
  const setTab = useUiStore((s) => s.setSettingsTab);
  const { t } = useT();
  return (
    <Modal open={open} title={t("settings.title")} onClose={close} className="settings-dialog">
      <div className="settings">
        {/* A list down the side: room for every section at any window width. */}
        <div role="tablist" aria-orientation="vertical" className="settings-nav">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className="settings-nav-item"
              onClick={() => setTab(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
        <div className="settings-panel" role="tabpanel">
          {tab === "accounts" && <AccountsPanel onClose={close} />}
          {tab === "ssh" && <SshKeysPanel />}
          {tab === "passwords" && <PasswordsPanel />}
          {tab === "git" && <GitPanel />}
          {tab === "repositories" && <RepositoriesPanel />}
          {tab === "appearance" && <AppearancePanel />}
          {tab === "about" && <AboutPanel />}
        </div>
      </div>
      <div className="dialog-actions settings-actions">
        <button type="button" onClick={close}>
          {t("common.done")}
        </button>
      </div>
    </Modal>
  );
}
