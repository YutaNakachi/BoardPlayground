import { selectableClass } from "@/lib/chip-styles";

type Props = {
  label: string;
  active: boolean;
  onClick: () => void;
  layout?: "inline" | "stack";
};

export function FilterChip({
  label,
  active,
  onClick,
  layout = "inline",
}: Props) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 text-sm transition ${
        layout === "stack"
          ? "w-full rounded-lg px-3 py-2 text-left"
          : "shrink-0 rounded-full px-4"
      } ${selectableClass(active)}`}
    >
      {label}
    </button>
  );
}
