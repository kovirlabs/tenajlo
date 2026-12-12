import { useState } from "react";
import type { LocalChanges } from "../../bindings";
import { Modal } from "../Modal";
import { useT } from "../../i18n";

type Props = {
  target: string | null;
  current: string;
  onCancel: () => void;
  onSwitch: (choice: LocalChanges) => void;
};

/** Asked when switching with uncommitted changes (GitHub Desktop's two options). */
export function SwitchDialog({ target, current, onCancel, onSwitch }: Props) {
  const [choice, setChoice] = useState<LocalChanges>("Leave");
  const { t, tx } = useT();
  return (
    <Modal open={target !== null} title={t("switchDialog.title")} onClose={onCancel}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          onSwitch(choice);
        }}
      >
        <label className="choice">
          <input
            type="radio"
            name="local-changes"
            checked={choice === "Leave"}
            onChange={() => setChoice("Leave")}
          />
          <span>
            {tx("switchDialog.leave", { branch: <strong>{current}</strong> })}
            <small className="muted">{t("switchDialog.leaveHelp")}</small>
          </span>
        </label>
        <label className="choice">
          <input
            type="radio"
            name="local-changes"
            checked={choice === "Bring"}
            onChange={() => setChoice("Bring")}
          />
          <span>
            {tx("switchDialog.bring", { branch: <strong>{target}</strong> })}
            <small className="muted">{t("switchDialog.bringHelp")}</small>
          </span>
        </label>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button type="submit">{t("switchDialog.switch")}</button>
        </div>
      </form>
    </Modal>
  );
}
