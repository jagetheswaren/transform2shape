interface SizeInputProps {
  heightMm: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function SizeInput({ heightMm, disabled = false, onChange }: SizeInputProps) {
  return (
    <div style={{ marginTop: "12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
      <label htmlFor="target-height-mm" style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
        Print height (mm)
      </label>
      <input
        id="target-height-mm"
        type="number"
        min={5}
        max={2000}
        step={5}
        disabled={disabled}
        value={heightMm}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) {
            onChange(Math.max(5, Math.min(2000, parsed)));
          }
        }}
        className="mono"
        style={{
          width: "110px",
          padding: "5px 8px",
          borderRadius: "4px",
          border: "1px solid var(--border-strong)",
          background: "var(--bg-surface)",
          color: "var(--text-primary)",
          fontSize: "13px",
        }}
      />
    </div>
  );
}
