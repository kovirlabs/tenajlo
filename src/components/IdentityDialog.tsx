import type { Identity } from "../bindings";
import { useIdentityForm } from "../hooks/useIdentityForm";
import { IdentityFields } from "./IdentityFields";
import { InlineError } from "./InlineError";
import { Modal } from "./Modal";
import { useT } from "../i18n";

type Props = {
  open: boolean;
  initial: Identity;
  onClose: () => void;
  onSaved: () => void;
};

/** Asks for name and email and saves them to the global git config after explicit confirmation. */
export function IdentityDialog({ open, initial, onClose, onSaved }: Props) {
  const form = useIdentityForm(() => Promise.resolve(initial));
  const { t } = useT();

  return (
    <Modal open={open} title={t("identityDialog.title")} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (form.valid) void form.save().then((ok) => ok && onSaved());
        }}
      >
        <p>{t("identityDialog.intro")}</p>
        <IdentityFields form={form} autoFocus />
        <p className="muted">{t("identityDialog.globalNote")}</p>
        <InlineError error={form.error} />
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={!form.valid || form.saving}>
            {t("common.save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
