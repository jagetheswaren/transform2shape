import type { PresetOption } from "../lib/api";

interface PresetPickerProps {
  value: PresetOption;
  disabled?: boolean;
  onChange: (value: PresetOption) => void;
}

const PRESETS: { id: PresetOption; label: string; detail: string }[] = [
  { id: "auto", label: "Auto", detail: "Checks free VRAM" },
  { id: "fast", label: "Fast", detail: "128 grid" },
  { id: "balanced", label: "Balanced", detail: "192 grid" },
  { id: "high", label: "High", detail: "256 grid" },
];

export function PresetPicker({ value, disabled = false, onChange }: PresetPickerProps) {
  return (
    <div style={{ marginTop: "12px" }}>
      <div className="mono" style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
        Quality preset
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "6px" }}>
        {PRESETS.map((preset) => {
          const active = value === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(preset.id)}
              style={{
                borderRadius: "4px",
                border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                background: active ? "var(--accent-soft)" : "var(--bg-page)",
                color: "var(--text-primary)",
                padding: "6px 4px",
                cursor: disabled ? "not-allowed" : "pointer",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: "12px", fontWeight: 600 }}>{preset.label}</div>
              <div className="mono" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                {preset.detail}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
