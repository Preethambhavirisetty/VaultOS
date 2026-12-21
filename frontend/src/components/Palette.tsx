import { Command } from "cmdk";
import { create } from "zustand";
import { useEffect } from "react";
const usePalette = create<{ open: boolean; set: (value: boolean) => void }>(
  (set) => ({ open: false, set: (open) => set({ open }) }),
);
export function Palette() {
  const { open, set } = usePalette();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        set(!open);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, set]);
  return (
    <>
      <button onClick={() => set(true)} aria-label="Open command palette">
        ⌘ K
      </button>
      <Command.Dialog open={open} onOpenChange={set} label="Go to section">
        <Command.Input placeholder="Find a section" />
        <Command.List>
          <Command.Empty>No matching section.</Command.Empty>
          {Object.entries({
            overview: "Overview",
            banks: "Bank connections",
            cashflow: "Cash flow",
            activity: "Recent activity",
          }).map(([id, label]) => (
            <Command.Item
              key={id}
              onSelect={() => {
                set(false);
                document.getElementById(id)?.scrollIntoView();
              }}
            >
              {label}
            </Command.Item>
          ))}
        </Command.List>
      </Command.Dialog>
    </>
  );
}
