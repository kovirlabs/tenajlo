import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Settings } from "../../bindings";
import { useAppStore } from "../../stores/appStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";
import { useLanguageStore } from "../../i18n";
import { SettingsDialog } from "./SettingsDialog";

const defaults: Settings = {
  theme: "System",
  defaultCloneFolder: null,
  pullStrategy: "FastForwardOnly",
  backgroundFetchMinutes: 5,
  notifyNewCommits: true,
  gitPath: null,
  editor: { kind: "SystemDefault" },
  welcomeCompleted: true,
  checkForUpdates: false,
  language: null,
};

const api = vi.hoisted(() => ({
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
  chooseFolder: vi.fn(),
  chooseFile: vi.fn(),
  getGlobalIdentity: vi.fn(),
  listEditors: vi.fn(async () => [
    { editor: { kind: "SystemDefault" }, label: "The file's default app", available: true },
    { editor: { kind: "VsCode" }, label: "Visual Studio Code", available: false },
  ]),
}));
vi.mock("../../api/settings", () => api);
const getLanguageInfo = vi.hoisted(() => vi.fn());
vi.mock("../../api/language", () => ({ getLanguageInfo }));
vi.mock("../../api/changes", () => ({ setGlobalIdentity: vi.fn() }));
vi.mock("../../api/accounts", () => ({ listAccounts: vi.fn(async () => []) }));
vi.mock("../../api/repos", () => ({
  defaultRepositoryFolder: vi.fn(async () => ({
    status: "ok",
    data: String.raw`C:\Users\evan\OneDrive\Documents\Tenajlo`,
  })),
}));

function open(tab: "git" | "repositories" | "appearance") {
  useSettingsStore.setState({ settings: defaults });
  useUiStore.setState({ dialog: "settings", settingsTab: tab });
  render(<SettingsDialog />);
}

describe("SettingsDialog", () => {
  beforeEach(() => {
    api.saveSettings.mockImplementation(async (s: Settings) => ({ status: "ok", data: s }));
    api.getGlobalIdentity.mockResolvedValue({
      status: "ok",
      data: { name: "Evan", email: "e@x" },
    });
    delete document.documentElement.dataset.theme;
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("applies the theme as soon as it's picked", async () => {
    open("appearance");
    fireEvent.click(screen.getByLabelText("Dark"));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    fireEvent.click(screen.getByLabelText("Same as this computer"));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBeUndefined());
  });

  it("switches the language and back to the computer's", async () => {
    const available = [
      { code: "en", name: "English" },
      { code: "de", name: "Deutsch" },
    ];
    useLanguageStore.getState().setInfo({ current: "en", system: "en", available });
    getLanguageInfo.mockResolvedValue({ current: "de", system: "en", available });
    open("appearance");
    const picker = screen.getByLabelText("Language") as HTMLSelectElement;
    expect(picker.value).toBe("");
    expect(screen.getByRole("option", { name: "Same as this computer (English)" })).toBeTruthy();

    fireEvent.change(picker, { target: { value: "de" } });
    await waitFor(() => expect(useLanguageStore.getState().lang).toBe("de"));
    expect(api.saveSettings).toHaveBeenCalledWith({ ...defaults, language: "de" });
    expect(document.documentElement.lang).toBe("de");

    getLanguageInfo.mockResolvedValue({ current: "en", system: "en", available });
    fireEvent.change(picker, { target: { value: "" } });
    await waitFor(() => expect(useLanguageStore.getState().lang).toBe("en"));
    expect(api.saveSettings).toHaveBeenLastCalledWith({ ...defaults, language: null });
  });

  it("saves pull strategy and shows rejected values inline", async () => {
    open("repositories");
    await waitFor(() =>
      expect((screen.getByLabelText("Default clone folder") as HTMLInputElement).value).toBe(
        String.raw`C:\Users\evan\OneDrive\Documents\Tenajlo`,
      ),
    );
    fireEvent.click(screen.getByLabelText(/Always merge/));
    await waitFor(() =>
      expect(api.saveSettings).toHaveBeenCalledWith({ ...defaults, pullStrategy: "Merge" }),
    );
    api.saveSettings.mockResolvedValueOnce({
      status: "error",
      error: {
        kind: "InvalidInput",
        gitKind: null,
        message: "Choose a full folder path for new clones.",
        details: null,
        accountId: null,
      },
    });
    api.chooseFolder.mockResolvedValue("relative");
    fireEvent.click(screen.getByRole("button", { name: "Choose…" }));
    expect((await screen.findByRole("alert")).textContent).toContain("full folder path");
  });

  it("switches git program and re-checks it", async () => {
    const recheckGit = vi.fn(async () => {});
    useAppStore.setState({ recheckGit });
    open("git");
    expect(await screen.findByDisplayValue("Evan")).toBeTruthy();
    api.chooseFile.mockResolvedValue("/opt/git/bin/git");
    fireEvent.click(screen.getByRole("button", { name: "Choose another Git…" }));
    await waitFor(() => expect(recheckGit).toHaveBeenCalled());
    expect(api.saveSettings).toHaveBeenCalledWith({ ...defaults, gitPath: "/opt/git/bin/git" });
  });

  it("offers installed editors and a custom program", async () => {
    open("repositories");
    const select = (await screen.findByLabelText("Open files in")) as HTMLSelectElement;
    await screen.findByText("Visual Studio Code (not installed)");
    expect(
      (screen.getByText("Visual Studio Code (not installed)") as HTMLOptionElement).disabled,
    ).toBe(true);
    api.chooseFile.mockResolvedValue("/usr/local/bin/subl");
    fireEvent.change(select, { target: { value: "Custom" } });
    await waitFor(() =>
      expect(api.saveSettings).toHaveBeenCalledWith({
        ...defaults,
        editor: { kind: "Custom", path: "/usr/local/bin/subl" },
      }),
    );
  });
});
