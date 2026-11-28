import { CountUpText } from "./CountUpText";
import { IconButton } from "./IconButton";
import type { MeshStats } from "../lib/api";

export type CameraView = "perspective" | "front" | "side" | "top";
export type MaterialMode = "textured" | "clay" | "wireframe" | "normals" | "print";

interface ViewerToolbarProps {
  cameraView: CameraView;
  materialMode: MaterialMode;
  showGrid: boolean;
  autoRotate: boolean;
  compareOpen: boolean;
  canCompare: boolean;
  canPrintAnalysis: boolean;
  canRecordVideo: boolean;
  isRecording: boolean;
  stats: MeshStats | null;
  isSample: boolean;
  disabled: boolean;
  onSelectView: (view: CameraView) => void;
  onSelectMaterial: (mode: MaterialMode) => void;
  onToggleGrid: () => void;
  onToggleAutoRotate: () => void;
  onToggleCompare: () => void;
  onResetView: () => void;
  onScreenshot: () => void;
  onRecordVideo: () => void;
}

export function ViewerToolbar({
  cameraView,
  materialMode,
  showGrid,
  autoRotate,
  compareOpen,
  canCompare,
  canPrintAnalysis,
  canRecordVideo,
  isRecording,
  stats,
  isSample,
  disabled,
  onSelectView,
  onSelectMaterial,
  onToggleGrid,
  onToggleAutoRotate,
  onToggleCompare,
  onResetView,
  onScreenshot,
  onRecordVideo,
}: ViewerToolbarProps) {
  const materials: { id: MaterialMode; label: string }[] = [
    { id: "textured", label: "Textured" },
    { id: "clay", label: "Clay" },
    { id: "wireframe", label: "Wire" },
    { id: "normals", label: "Normals" },
  ];
  if (canPrintAnalysis) {
    materials.push({ id: "print", label: "Overhangs" });
  }

  return (
    <div className="viewer-toolbar">
      <div className="viewer-actions">
        {(
          [
            { id: "perspective", label: "3D" },
            { id: "front", label: "Front" },
            { id: "side", label: "Side" },
            { id: "top", label: "Top" },
          ] as const
        ).map((v) => (
          <IconButton
            key={v.id}
            label={v.label}
            active={cameraView === v.id}
            disabled={disabled}
            onClick={() => onSelectView(v.id)}
            icon={null}
          />
        ))}

        <IconButton label="Reset" disabled={disabled} onClick={onResetView} icon={null} />

        <span className="viewer-divider" aria-hidden="true" />

        {materials.map((m) => (
          <IconButton
            key={m.id}
            label={m.label}
            active={materialMode === m.id}
            disabled={disabled}
            onClick={() => onSelectMaterial(m.id)}
            icon={null}
          />
        ))}

        <span className="viewer-divider" aria-hidden="true" />

        <IconButton
          label="Grid"
          active={showGrid}
          disabled={disabled}
          onClick={onToggleGrid}
          icon={null}
        />
        <IconButton
          label="Spin"
          active={autoRotate}
          disabled={disabled}
          onClick={onToggleAutoRotate}
          icon={null}
        />
        {canCompare && (
          <IconButton
            label="Compare"
            active={compareOpen}
            disabled={disabled}
            onClick={onToggleCompare}
            icon={null}
          />
        )}
        <IconButton label="Shot" disabled={disabled} onClick={onScreenshot} icon={null} />
        {canRecordVideo && (
          <IconButton
            label={isRecording ? "Rec..." : "Video"}
            active={isRecording}
            disabled={disabled || isRecording}
            onClick={onRecordVideo}
            icon={null}
          />
        )}
      </div>

      <div className="viewer-stats">
        {stats ? (
          <>
            <CountUpText value={stats.vertices} /> verts / <CountUpText value={stats.faces} /> faces
          </>
        ) : isSample ? (
          "Sample: chair.glb"
        ) : (
          "Turntable ready"
        )}
      </div>
    </div>
  );
}
