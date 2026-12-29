import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AuthPromptRequested, RememberFailed } from "../bindings";
import { useSyncStore } from "../stores/syncStore";
import { useUiStore } from "../stores/uiStore";
import { AuthPromptDialog } from "./AuthPromptDialog";

let emit: ((p: AuthPromptRequested) => void) | null = null;
let emitFailed: ((f: RememberFailed) => void) | null = null;
const answerAuthPrompt = vi.fn(async () => {});
vi.mock("../api/sync", () => ({
  onAuthPrompt: vi.fn(async (cb: (p: AuthPromptRequested) => void) => {
    emit = cb;
    return () => {};
  }),
  onRememberFailed: vi.fn(async (cb: (f: RememberFailed) => void) => {
    emitFailed = cb;
    return () => {};
  }),
  answerAuthPrompt: (...a: unknown[]) => (answerAuthPrompt as (...x: unknown[]) => unknown)(...a),
}));

const prompt = (kind: AuthPromptRequested["kind"], opId = "op1"): AuthPromptRequested => ({
  promptId: `p-${opId}`,
  repoId: "r",
  opId,
  kind,
});

describe("AuthPromptDialog", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  async function show(p: AuthPromptRequested) {
    useSyncStore.setState({ running: { opId: "op1", request: "Fetch", progress: null } });
    render(<AuthPromptDialog />);
    await waitFor(() => expect(emit).not.toBeNull());
    act(() => emit?.(p));
  }

  it("asks for username and password in one dialog", async () => {
    await show(prompt({ type: "Credentials", host: "GIT.EXAMPLE.COM" }));
    expect(screen.getByText("Sign in to GIT.EXAMPLE.COM")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "evan" } });
    fireEvent.change(screen.getByLabelText("Password or token"), { target: { value: "pat" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(answerAuthPrompt).toHaveBeenCalledWith("p-op1", {
      username: "evan",
      secret: "pat",
      remember: false,
    });
    expect(screen.queryByText(/Sign in to/)).toBeNull();
  });

  it("says when a password couldn't be remembered", async () => {
    render(<AuthPromptDialog />);
    await waitFor(() => expect(emitFailed).not.toBeNull());
    const error: RememberFailed["error"] = {
      kind: "Storage",
      gitKind: null,
      message: "Tenajlo couldn't remember your password.",
      details: null,
      accountId: null,
    };
    act(() => emitFailed?.({ error }));
    expect(useUiStore.getState().error).toEqual(error);
    useUiStore.getState().dismissError();
  });

  it("cancel sends null", async () => {
    await show(prompt({ type: "Password", host: "h", username: "evan" }));
    expect(screen.getByText("evan")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(answerAuthPrompt).toHaveBeenCalledWith("p-op1", null);
  });

  it("drops prompts for operations that are no longer running", async () => {
    await show(prompt({ type: "Credentials", host: "h" }, "old-op"));
    expect(screen.queryByText(/Sign in to/)).toBeNull();
  });

  it("asks for an SSH key passphrase and says when it was wrong", async () => {
    await show(prompt({ type: "Passphrase", key: "/home/evan/.ssh/id_ed25519", retry: true }));
    expect(screen.getByText("Unlock your SSH key")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("didn't work");
    fireEvent.change(screen.getByLabelText("Passphrase"), { target: { value: "pp" } });
    fireEvent.click(screen.getByLabelText("Remember this passphrase"));
    expect(screen.getByText(/Settings → Passwords/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect(answerAuthPrompt).toHaveBeenCalledWith("p-op1", {
      username: null,
      secret: "pp",
      remember: true,
    });
  });

  it("shows the host key fingerprint and only trusts on request", async () => {
    await show(
      prompt({
        type: "HostKey",
        host: "[git.example.com]:2222",
        key_type: "ED25519",
        fingerprint: "SHA256:abc",
      }),
    );
    expect(screen.getByText("Connect to [git.example.com]:2222?")).toBeTruthy();
    expect(screen.getByText("SHA256:abc")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Trust and connect" }));
    expect(answerAuthPrompt).toHaveBeenCalledWith("p-op1", {
      username: null,
      secret: "",
      remember: false,
    });
  });
});
