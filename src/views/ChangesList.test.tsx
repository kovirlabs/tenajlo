import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { FileChange } from "../bindings";
import { useChangesStore } from "../stores/changesStore";
import { useLockStore } from "../stores/lockStore";
import { ChangesList } from "./ChangesList";

const file = (path: string, over: Partial<FileChange> = {}): FileChange => ({
  path,
  oldPath: null,
  kind: "Modified",
  staged: "None",
  submodule: false,
  ...over,
});

const setStatus = (files: FileChange[]) =>
  useChangesStore.setState({
    repoId: "r",
    error: null,
    selectedPath: files[0]?.path ?? null,
    status: {
      branch: {
        name: "main",
        tip: "abc",
        upstream: null,
        ahead: 0,
        behind: 0,
        upstreamGone: false,
      },
      files,
      hasConflicts: false,
    },
  });

describe("ChangesList", () => {
  it("lists files with status labels and selects on click", () => {
    setStatus([
      file("a.txt"),
      file("new.txt", { kind: "Untracked" }),
      file("b.txt", { staged: "Partial" }),
    ]);
    render(<ChangesList />);
    expect(screen.getByText("3 changed files")).toBeTruthy();
    expect(screen.getByLabelText("New file")).toBeTruthy();
    const partial = screen.getByLabelText("Include b.txt") as HTMLInputElement;
    expect(partial.indeterminate).toBe(true);

    fireEvent.click(screen.getByText("new.txt"));
    expect(useChangesStore.getState().selectedPath).toBe("new.txt");
  });

  it("stages a file and toggles all files", () => {
    setStatus([
      file("a.txt"),
      file("b.txt", { staged: "Full" }),
      file("c.txt", { kind: "Conflicted" }),
    ]);
    const setStaged = vi.fn(async () => {});
    useChangesStore.setState({ setStaged, busy: false });
    render(<ChangesList />);

    fireEvent.click(screen.getByLabelText("Include a.txt"));
    expect(setStaged).toHaveBeenLastCalledWith(["a.txt"], true);
    fireEvent.click(screen.getByLabelText("Include b.txt"));
    expect(setStaged).toHaveBeenLastCalledWith(["b.txt"], false);
    expect((screen.getByLabelText("Include c.txt") as HTMLInputElement).disabled).toBe(true);

    // Partially staged overall → clicking stages everything except the conflict.
    fireEvent.click(screen.getByLabelText("Include all files"));
    expect(setStaged).toHaveBeenLastCalledWith(["a.txt", "b.txt"], true);
    // Clicking a checkbox doesn't change which file is selected.
    expect(useChangesStore.getState().selectedPath).toBe("a.txt");
  });

  it("shows an empty state", () => {
    setStatus([]);
    render(<ChangesList />);
    expect(screen.getByText("No changes")).toBeTruthy();
  });

  it("renders only the rows in view for large change sets", () => {
    setStatus(Array.from({ length: 5000 }, (_, i) => file(`assets/image-${i}.png`)));
    render(<ChangesList />);
    expect(screen.getByText("5000 changed files")).toBeTruthy();
    const rows = screen.getAllByRole("option");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(100);
  });

  it("moves with the arrow keys and stages with Space", () => {
    setStatus([file("a.txt"), file("b.txt", { staged: "Full" })]);
    const setStaged = vi.fn(async () => {});
    useChangesStore.setState({ setStaged, busy: false });
    render(<ChangesList />);
    const list = screen.getByRole("listbox", { name: "Changed files" });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(useChangesStore.getState().selectedPath).toBe("b.txt");
    fireEvent.keyDown(list, { key: " " });
    expect(setStaged).toHaveBeenCalledWith(["b.txt"], false);
  });

  it("offers to try again after an error", () => {
    const refresh = vi.fn(async () => {});
    useChangesStore.setState({
      repoId: "r",
      refresh,
      status: null,
      error: { kind: "Internal", message: "Couldn't read the repository.", details: null } as never,
    });
    render(<ChangesList />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledWith("r");
  });

  it("marks locked files and offers Lock / Unlock in the menu", async () => {
    setStatus([file("mine.bin"), file("theirs.bin"), file("free.bin")]);
    useLockStore.setState({
      repoId: "r",
      available: true,
      busy: false,
      locks: [
        { id: "1", path: "mine.bin", owner: "me", lockedAt: "", ours: true },
        { id: "2", path: "theirs.bin", owner: "alice", lockedAt: "", ours: false },
      ],
    });
    render(<ChangesList />);
    expect(screen.getByLabelText("Locked by you")).toBeTruthy();
    expect(screen.getByLabelText("Locked by alice")).toBeTruthy();

    fireEvent.contextMenu(screen.getByText("free.bin"));
    expect(await screen.findByRole("menuitem", { name: "Lock file" })).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.contextMenu(screen.getByText("mine.bin"));
    expect(await screen.findByRole("menuitem", { name: "Unlock file" })).toBeTruthy();
    useLockStore.setState({ available: false, locks: [] });
  });
});
