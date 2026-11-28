import { CountUpText } from "./CountUpText";
import { IconButton } from "./IconButton";
import type { MeshStats } from "../lib/api";

export type CameraView = "perspective" | "front" | "side" | "top";
export type MaterialMode = "textured" | "clay" | "wireframe" | "normals" | "print";

function SvgIcon({ d }: { d: string }) {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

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
  const materials: { id: MaterialMode; label: string; title: string; iconPath: string }[] = [
    { id: "textured", label: "Textured", title: "Color texture / vertex color view", iconPath: "M3 4.5 8 2l5 2.5v7L8 14l-5-2.5v-7ZM8 8v6M3 4.5 8 7l5-2.5" },
    { id: "clay", label: "Clay", title: "Matte clay shading without color", iconPath: "M8 2a6 6 0 1 0 6 6A6 6 0 0 0 8 2Zm-2 3.5a3 3 0 0 1 4.5 0" },
    { id: "wireframe", label: "Wire", title: "Triangle wireframe overlay", iconPath: "M3 12 8 3l5 9H3Zm2.5-4.5h5M8 3v9" },
    { id: "normals", label: "Normals", title: "Surface normal orientation map", iconPath: "M8 13V3m0 0-3 3m3-3 3 3M3 13h10" },
  ];
  if (canPrintAnalysis) {
    materials.push({
      id: "print",
      label: "Overhangs",
      title: "Highlight overhangs greater than 45 degrees",
      iconPath: "M8 2 2.5 13h11L8 2Zm0 4.5v3.2m0 1.8h.01",
    });
  }

  return (
    <div className="viewer-toolbar">
      <div className="viewer-actions">
        <div className="viewer-group" role="group" aria-label="View camera">
          <span className="viewer-group-label">View</span>
          {(
            [
              { id: "perspective", label: "3D", title: "3D perspective camera", iconPath: "M3 4.5 8 2l5 2.5v7L8 14l-5-2.5v-7Z" },
              { id: "front", label: "Front", title: "Front orthographic angle", iconPath: "M3 3h10v10H3z" },
              { id: "side", label: "Side", title: "Side orthographic angle", iconPath: "M5 3h6v10H5z" },
              { id: "top", label: "Top", title: "Top-down angle", iconPath: "M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3Zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z" },
            ] as const
          ).map((v) => (
            <IconButton
              key={v.id}
              label={v.label}
              title={v.title}
              active={cameraView === v.id}
              disabled={disabled}
              onClick={() => onSelectView(v.id)}
              icon={<SvgIcon d={v.iconPath} />}
            />
          ))}
          <IconButton
            label="Reset"
            title="Reset camera framing"
            disabled={disabled}
            onClick={onResetView}
            icon={<SvgIcon d="M3 7a5 5 0 1 1 1.5 3.6M3 3.5V7h3.5" />}
          />
        </div>

        <span className="viewer-divider" aria-hidden="true" />

        <div className="viewer-group" role="group" aria-label="Material shading">
          <span className="viewer-group-label">Material</span>
          {materials.map((m) => (
            <IconButton
              key={m.id}
              label={m.label}
              title={m.title}
              active={materialMode === m.id}
              disabled={disabled}
              onClick={() => onSelectMaterial(m.id)}
              icon={<SvgIcon d={m.iconPath} />}
            />
          ))}
        </div>

        <span className="viewer-divider" aria-hidden="true" />

        <div className="viewer-group" role="group" aria-label="Scene helpers">
          <span className="viewer-group-label">Scene</span>
          <IconButton
            label="Grid"
            title="Toggle stage floor grid"
            active={showGrid}
            disabled={disabled}
            onClick={onToggleGrid}
            icon={<SvgIcon d="M2 5.5h12M2 10.5h12M5.5 2v12M10.5 2v12" />}
          />
          <IconButton
            label="Spin"
            title="Toggle turntable auto-rotation"
            active={autoRotate}
            disabled={disabled}
            onClick={onToggleAutoRotate}
            icon={<SvgIcon d="M13 8a5 5 0 0 1-8.5 3.5M3 8a5 5 0 0 1 8.5-3.5M11.5 2v2.8H8.7M4.5 14v-2.8h2.8" />}
          />
        </div>

        <span className="viewer-divider" aria-hidden="true" />

        <div className="viewer-group" role="group" aria-label="Viewer tools">
          <span className="viewer-group-label">Tools</span>
          {canCompare && (
            <IconButton
              label="Compare"
              title="Toggle photo vs 3D split comparison"
              active={compareOpen}
              disabled={disabled}
              onClick={onToggleCompare}
              icon={<SvgIcon d="M8 2v12M3 4h10v8H3z" />}
            />
          )}
          <IconButton
            label="Screenshot"
            title="Save PNG screenshot of viewer"
            disabled={disabled}
            onClick={onScreenshot}
            icon={<SvgIcon d="M2.5 5h2l1.2-1.8h4.6L11.5 5h2v8h-11V5Zm5.5 6a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z" />}
          />
          {canRecordVideo && (
            <IconButton
              label={isRecording ? "Rec..." : "Video"}
              title="Record 4-second turntable WebM video"
              active={isRecording}
              disabled={disabled || isRecording}
              onClick={onRecordVideo}
              icon={<SvgIcon d="M2.5 4.5h7.5v7H2.5zM10 6.8l3.5-2v6.4l-3.5-2" />}
            />
          )}
        </div>
      </div>

      <div className="viewer-stats">
        {stats ? (
          <>
            <CountUpText value={stats.vertices} /> verts / <CountUpText value={stats.faces} /> faces
          </>
        ) : isSample ? (
          "Sample: a chair, made from one photo"
        ) : (
          "Turntable ready"
        )}
      </div>
    </div>
  );
}
