import { useEffect, useRef } from "react";
import type { IdentityForm } from "../hooks/useIdentityForm";
import { useT } from "../i18n";

/** The Name and Email inputs of an identity form (see `useIdentityForm`). */
export function IdentityFields({ form, autoFocus }: { form: IdentityForm; autoFocus?: boolean }) {
  const nameInput = useRef<HTMLInputElement>(null);
  const { t } = useT();
  // `autoFocus` would hit the input while it's still disabled for the prefill.
  useEffect(() => {
    if (autoFocus && form.loaded) nameInput.current?.focus();
  }, [autoFocus, form.loaded]);

  return (
    <>
      <label>
        {t("identityFields.name")}
        <input
          value={form.name}
          disabled={!form.loaded}
          onChange={(e) => form.setName(e.target.value)}
          ref={nameInput}
        />
      </label>
      <label>
        {t("identityFields.email")}
        <input
          type="email"
          value={form.email}
          disabled={!form.loaded}
          onChange={(e) => form.setEmail(e.target.value)}
        />
      </label>
    </>
  );
}
