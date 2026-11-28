interface StageListProps {
  currentStage: string;
  status: string;
  queuePosition: number;
}

const STAGES = [
  { key: "validating", label: "Validating image" },
  { key: "removing_background", label: "Removing background" },
  { key: "reconstructing", label: "Building 3D shape" },
  { key: "cleaning_mesh", label: "Cleaning mesh" },
  { key: "exporting", label: "Exporting GLB / OBJ / STL" },
];

export function StageList({ currentStage, status, queuePosition }: StageListProps) {
  const activeIndex = STAGES.findIndex((item) => item.key === currentStage);

  return (
    <div>
      {status === "queued" && queuePosition > 0 && (
        <p className="mono" style={{ fontSize: "12px", margin: "8px 0 0", color: "var(--text-secondary)" }}>
          Queue position: #{queuePosition}
        </p>
      )}
      <ol className="stage-list">
        {STAGES.map((stage, idx) => {
          const isDone = status === "done" || (activeIndex > idx && activeIndex !== -1);
          const isActive = status !== "done" && activeIndex === idx;
          const className = isDone
            ? "stage-item done"
            : isActive
              ? "stage-item active"
              : "stage-item";

          return (
            <li key={stage.key} className={className}>
              <span>{stage.label}</span>
              <span className="mono" style={{ fontSize: "11px" }}>
                {isDone ? "done" : isActive ? "running" : "wait"}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
