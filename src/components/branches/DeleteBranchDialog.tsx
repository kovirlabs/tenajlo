import { useState } from "react";
import type { AppError } from "../../bindings";
import { deleteBranch } from "../../api/branches";
import { useChangesStore } from "../../stores/changesStore";
import { ConfirmDialog } from "../ConfirmDialog";
import { useT } from "../../i18n";

type Props = { name: string | null; onClose: () => void };

/** Confirms deleting a local branch; asks again before force-deleting unmerged work. */
export function DeleteBranchDialog({ name, onClose }: Props) {
  const mutate = useChangesStore((s) => s.mutate);
  const [unmerged, setUnmerged] = useState(false);
  const { t, tx } = useT();

  const close = () => {
    setUnmerged(false);
    onClose();
  };

  const confirm = async () => {
    if (!name) return;
    const force = unmerged;
    // An unmerged branch isn't an error to report: ask again, offering "Delete anyway".
    const needsForce = (e: AppError) => e.gitKind === "BranchNotMerged" && !force;
    const res = await mutate((id) => deleteBranch(id, name, force), { quietError: needsForce });
    if (res?.status === "error" && needsForce(res.error)) setUnmerged(true);
    else close();
  };

  return (
    <ConfirmDialog
      open={name !== null}
      title={unmerged ? t("deleteBranchDialog.titleUnmerged") : t("deleteBranchDialog.title")}
      confirmLabel={
        unmerged ? t("deleteBranchDialog.deleteAnyway") : t("deleteBranchDialog.delete")
      }
      onCancel={close}
      onConfirm={() => void confirm()}
    >
      {unmerged ? (
        <p>{tx("deleteBranchDialog.unmergedBody", { branch: <strong>{name}</strong> })}</p>
      ) : (
        <p>{tx("deleteBranchDialog.body", { branch: <strong>{name}</strong> })}</p>
      )}
    </ConfirmDialog>
  );
}
