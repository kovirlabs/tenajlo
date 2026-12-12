import type { ReactNode } from "react";
import { Modal } from "./Modal";
import { useT } from "../i18n";

type Props = {
  open: boolean;
  title: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
};

export function ConfirmDialog({ open, title, confirmLabel, onConfirm, onCancel, children }: Props) {
  const { t } = useT();
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      {children}
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onCancel} autoFocus>
          {t("common.cancel")}
        </button>
        <button type="button" className="danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
