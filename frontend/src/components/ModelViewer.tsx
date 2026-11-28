import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Center, ContactShadows, Grid, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { MeshStats } from "../lib/api";
import { recordTurntableVideo, supportsTurntableRecording } from "../lib/recordTurntable";
import { type CameraView, type MaterialMode, ViewerToolbar } from "./ViewerToolbar";

type RevealPhase = "points" | "wireframe" | "solid";

function checkWebGLAvailable(): boolean {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function cameraCoords(view: CameraView, dist: number): [number, number, number] {
  switch (view) {
    case "front":
      return [0, 0, dist * 1.25];
    case "side":
      return [dist * 1.25, 0, 0];
    case "top":
      return [0, dist * 1.25, 0.001];
    case "perspective":
    default:
      return [dist * 0.75, dist * 0.45, dist];
  }
}

interface TurntableModelProps {
  url: string;
  materialMode: MaterialMode;
  revealPhase: RevealPhase;
  cameraView: CameraView;
  resetCount: number;
  turntableAngle: number;
  controlsRef: React.RefObject<ComponentRef<typeof OrbitControls> | null>;
  onLoaded: () => void;
  onLoadError: (msg: string) => void;
}

function TurntableModel({
  url,
  materialMode,
  revealPhase,
  cameraView,
  resetCount,
  turntableAngle,
  controlsRef,
  onLoaded,
  onLoadError,
}: TurntableModelProps) {
  const [sceneObj, setSceneObj] = useState<THREE.Group | null>(null);
  const [fitDist, setFitDist] = useState(1.8);
  const originalMatsRef = useRef<WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>>(
    new WeakMap()
  );
  const { camera, invalidate } = useThree();

  const clayMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#cfc9bc", roughness: 0.75, metalness: 0.05 }),
    []
  );
  const normalsMat = useMemo(() => new THREE.MeshNormalMaterial(), []);

  useEffect(() => {
    let active = true;
    const loader = new GLTFLoader();

    loader.load(
      url,
      (gltf) => {
        if (!active) return;
        const map = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
        gltf.scene.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            map.set(child, child.material);
          }
        });
        originalMatsRef.current = map;
        setSceneObj(gltf.scene);

        const box = new THREE.Box3().setFromObject(gltf.scene);
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        const dist = Math.max(1.4, sphere.radius * 2.45);
        setFitDist(dist);
        const [x, y, z] = cameraCoords("perspective", dist);
        camera.position.set(x, y, z);
        camera.lookAt(0, 0, 0);
        controlsRef.current?.target.set(0, 0, 0);
        controlsRef.current?.update();
        invalidate();
        onLoaded();
      },
      undefined,
      () => {
        if (active) onLoadError("Could not load the 3D model into the viewer.");
      }
    );

    return () => {
      active = false;
    };
  }, [url, camera, controlsRef, invalidate, onLoaded, onLoadError]);

  useEffect(() => {
    if (!sceneObj) return;
    const effectiveMode: MaterialMode =
      revealPhase === "wireframe" ? "wireframe" : materialMode;

    sceneObj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const orig = originalMatsRef.current.get(child);
      if (effectiveMode === "clay") {
        child.material = clayMat;
      } else if (effectiveMode === "normals") {
        child.material = normalsMat;
      } else if (orig) {
        child.material = orig;
        const mats = Array.isArray(orig) ? orig : [orig];
        for (const mat of mats) {
          if (mat && "wireframe" in mat) {
            mat.wireframe = effectiveMode === "wireframe";
            mat.needsUpdate = true;
          }
        }
      }
    });
    invalidate();
  }, [sceneObj, materialMode, revealPhase, clayMat, normalsMat, invalidate]);

  useEffect(() => {
    if (!sceneObj) return;
    const [x, y, z] = cameraCoords(cameraView, fitDist);
    camera.position.set(x, y, z);
    camera.lookAt(0, 0, 0);
    controlsRef.current?.target.set(0, 0, 0);
    controlsRef.current?.update();
    invalidate();
  }, [cameraView, resetCount, fitDist, sceneObj, camera, controlsRef, invalidate]);

  const pointsGroup = useMemo(() => {
    if (!sceneObj || revealPhase !== "points") return null;
    const group = new THREE.Group();
    sceneObj.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        const hasColor = Boolean(child.geometry.attributes.color);
        const mat = new THREE.PointsMaterial({
          size: 0.018,
          vertexColors: hasColor,
          color: hasColor ? "#ffffff" : "#e4572e",
        });
        const pts = new THREE.Points(child.geometry, mat);
        pts.matrixAutoUpdate = false;
        child.updateWorldMatrix(true, false);
        pts.matrix.copy(child.matrixWorld);
        group.add(pts);
      }
    });
    return group;
  }, [sceneObj, revealPhase]);

  if (!sceneObj) return null;

  return (
    <group rotation={[0, turntableAngle, 0]}>
      <Center position={[0, 0, 0]}>
        {revealPhase === "points" && pointsGroup ? (
          <primitive object={pointsGroup} />
        ) : (
          <primitive object={sceneObj} />
        )}
      </Center>
    </group>
  );
}

export interface ModelViewerProps {
  modelUrl: string | null;
  overhangUrl?: string | null;
  compareImageUrl: string | null;
  stats: MeshStats | null;
  isProcessing: boolean;
  isSample?: boolean;
}

export default function ModelViewer({
  modelUrl,
  overhangUrl = null,
  compareImageUrl,
  stats,
  isProcessing,
  isSample = false,
}: ModelViewerProps) {
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const webglOk = useMemo(() => checkWebGLAvailable(), []);
  const canRecordVideo = useMemo(() => supportsTurntableRecording(), []);

  const [cameraView, setCameraView] = useState<CameraView>("perspective");
  const [materialMode, setMaterialMode] = useState<MaterialMode>("textured");
  const [showGrid, setShowGrid] = useState(true);
  const [autoRotate, setAutoRotate] = useState(!prefersReducedMotion);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareSplit, setCompareSplit] = useState(45);
  const [resetCount, setResetCount] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingMesh, setIsLoadingMesh] = useState(false);
  const [revealPhase, setRevealPhase] = useState<RevealPhase>("solid");
  const [isRecording, setIsRecording] = useState(false);
  const [turntableAngle, setTurntableAngle] = useState(0);

  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setCompareOpen(false);
    setCameraView("perspective");
    setMaterialMode("textured");
    setTurntableAngle(0);

    if (modelUrl) {
      setLoadError(null);
      setIsLoadingMesh(true);
      if (!isSample && !prefersReducedMotion) {
        setRevealPhase("points");
      } else {
        setRevealPhase("solid");
      }
    }
  }, [modelUrl, isSample, prefersReducedMotion]);

  function handleLoaded() {
    setIsLoadingMesh(false);
    if (!isSample && !prefersReducedMotion) {
      timersRef.current.push(
        window.setTimeout(() => setRevealPhase("wireframe"), 500),
        window.setTimeout(() => setRevealPhase("solid"), 1000)
      );
    }
  }

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  function handleScreenshot() {
    const canvas = canvasElRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "transform2shape-render.png";
    link.click();
  }

  async function handleRecordVideo() {
    const canvas = canvasElRef.current;
    if (!canvas || isRecording) return;
    setIsRecording(true);
    try {
      const blob = await recordTurntableVideo(canvas, setTurntableAngle, 4);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "transform2shape-turntable.webm";
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setTurntableAngle(0);
      setIsRecording(false);
    }
  }

  const activeModelUrl =
    materialMode === "print" && overhangUrl ? overhangUrl : modelUrl;

  const boundsLabel = stats?.bounds
    ? `W ${stats.bounds[0].toFixed(2)}  H ${stats.bounds[1].toFixed(2)}  D ${stats.bounds[2].toFixed(2)} units`
    : null;

  const activeLoop =
    isRecording || (autoRotate && !prefersReducedMotion) || revealPhase !== "solid"
      ? "always"
      : "demand";

  return (
    <section className="viewer-frame" aria-label="3D turntable viewer">
      <ViewerToolbar
        cameraView={cameraView}
        materialMode={materialMode}
        showGrid={showGrid}
        autoRotate={autoRotate}
        compareOpen={compareOpen}
        canCompare={Boolean(compareImageUrl)}
        canPrintAnalysis={Boolean(overhangUrl)}
        canRecordVideo={canRecordVideo}
        isRecording={isRecording}
        stats={stats}
        isSample={isSample}
        disabled={!modelUrl || !webglOk}
        onSelectView={setCameraView}
        onSelectMaterial={setMaterialMode}
        onToggleGrid={() => setShowGrid((v) => !v)}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        onToggleCompare={() => setCompareOpen((v) => !v)}
        onResetView={() => {
          setCameraView("perspective");
          setResetCount((c) => c + 1);
        }}
        onScreenshot={handleScreenshot}
        onRecordVideo={handleRecordVideo}
      />

      <div className="viewer-canvas-wrap viewer-ticks">
        {!webglOk ? (
          <div className="viewer-placeholder">
            {compareImageUrl ? (
              <img
                src={compareImageUrl}
                alt="Static object preview"
                style={{ maxHeight: "280px", borderRadius: "4px" }}
              />
            ) : null}
            <div style={{ fontWeight: 500 }}>WebGL is unavailable in this browser.</div>
            <div className="mono" style={{ fontSize: "12px" }}>
              Showing static preview. You can still download GLB, OBJ, and STL files below.
            </div>
          </div>
        ) : !activeModelUrl || isProcessing ? (
          <div className="viewer-placeholder">
            {isProcessing && compareImageUrl ? (
              <img
                src={compareImageUrl}
                alt="Cleaned input photo on processing stage"
                style={{
                  maxHeight: "260px",
                  borderRadius: "4px",
                  border: "1px solid var(--border-viewer)",
                  marginBottom: "8px",
                }}
              />
            ) : null}
            <div style={{ fontSize: "15px", fontWeight: 500, color: "#f3f0e8" }}>
              {isProcessing ? "Reconstructing 3D mesh on turntable..." : "Your 3D model will appear here"}
            </div>
            <div className="mono" style={{ fontSize: "12px" }}>
              {isProcessing
                ? "Point cloud -> wireframe -> solid reveal once export finishes"
                : "Upload a photo on the left to replace the sample"}
            </div>
          </div>
        ) : loadError ? (
          <div className="viewer-placeholder">
            <div style={{ color: "#fca5a5" }}>{loadError}</div>
          </div>
        ) : (
          <>
            {isLoadingMesh && (
              <div className="viewer-hud-pill" style={{ position: "absolute", top: 12, left: 12, zIndex: 4 }}>
                Loading GLB...
              </div>
            )}

            <Canvas
              dpr={[1, 2]}
              frameloop={activeLoop}
              camera={{ position: [1.5, 0.9, 1.8], fov: 42 }}
              gl={{ preserveDrawingBuffer: true, antialias: true }}
              onCreated={({ gl }) => {
                canvasElRef.current = gl.domElement;
              }}
            >
              <color attach="background" args={["#1f2224"]} />
              <ambientLight intensity={0.7} />
              <hemisphereLight args={["#faf8f3", "#2b2f33", 0.65]} />
              <directionalLight position={[4, 6, 4]} intensity={1.15} />
              <directionalLight position={[-4, 2, -3]} intensity={0.45} />

              <TurntableModel
                url={activeModelUrl}
                materialMode={materialMode}
                revealPhase={revealPhase}
                cameraView={cameraView}
                resetCount={resetCount}
                turntableAngle={turntableAngle}
                controlsRef={controlsRef}
                onLoaded={handleLoaded}
                onLoadError={(msg) => {
                  setIsLoadingMesh(false);
                  setLoadError(msg);
                }}
              />

              <mesh position={[0, -0.535, 0]}>
                <cylinderGeometry args={[0.74, 0.78, 0.04, 64]} />
                <meshStandardMaterial color="#2a2e31" roughness={0.65} metalness={0.15} />
              </mesh>
              <mesh position={[0, -0.514, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.715, 0.735, 64]} />
                <meshBasicMaterial color="#4b5158" />
              </mesh>

              <ContactShadows
                position={[0, -0.512, 0]}
                opacity={0.5}
                scale={2.2}
                blur={2.2}
                far={1.4}
                frames={1}
              />

              {showGrid && (
                <Grid
                  position={[0, -0.556, 0]}
                  args={[8, 8]}
                  cellSize={0.25}
                  cellThickness={0.5}
                  cellColor="#2d3236"
                  sectionSize={1}
                  sectionThickness={1}
                  sectionColor="#42484e"
                  fadeDistance={8}
                />
              )}

              <OrbitControls
                ref={controlsRef}
                makeDefault
                enableDamping
                dampingFactor={0.08}
                autoRotate={autoRotate && !prefersReducedMotion && !isRecording}
                autoRotateSpeed={1.2}
              />
            </Canvas>

            {compareOpen && compareImageUrl && (
              <>
                <div
                  className="compare-overlay"
                  style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                >
                  <img src={compareImageUrl} alt="Original photo comparison" />
                </div>
                <div className="compare-line" style={{ left: `${compareSplit}%` }} />
              </>
            )}

            <div className="viewer-badge-row">
              {boundsLabel ? <span className="viewer-hud-pill">{boundsLabel}</span> : <span />}
              {!isSample && (
                <span className="viewer-hud-pill">
                  {materialMode === "print"
                    ? "Orange highlights >45 deg overhang areas"
                    : "Back side is estimated by the AI."}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {compareOpen && compareImageUrl && modelUrl && !isProcessing && (
        <div className="compare-slider-bar">
          <label htmlFor="compare-range">Photo</label>
          <input
            id="compare-range"
            type="range"
            min={0}
            max={100}
            value={compareSplit}
            onChange={(e) => setCompareSplit(Number(e.target.value))}
            aria-label="Photo versus 3D model split comparison"
          />
          <span>3D Model</span>
        </div>
      )}
    </section>
  );
}
