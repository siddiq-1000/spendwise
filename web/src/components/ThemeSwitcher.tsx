import { Layers, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeMode } from "@/lib/theme-context";

const ORDER: ThemeMode[] = ["default", "light", "dark"];

const META: Record<ThemeMode, { label: string; icon: typeof Sun }> = {
  default: { label: "Default", icon: Layers },
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
};

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const current = META[theme];
  const Icon = current.icon;
  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];

  return (
    <button
      type="button"
      className="theme-cycle-btn"
      onClick={() => setTheme(next)}
      title={`Theme: ${current.label} (click for ${META[next].label})`}
      aria-label={`Color theme: ${current.label}. Click to switch to ${META[next].label}.`}
    >
      <Icon size={14} aria-hidden="true" />
      {!compact && <span>{current.label}</span>}
    </button>
  );
}
