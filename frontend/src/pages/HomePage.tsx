import { lazy, Suspense, useEffect, useState } from "react";

import { AdSlot } from "../components/AdSlot";
import { Button } from "../components/Button";
import { ExportBar } from "../components/ExportBar";
import { FileDropZone } from "../components/FileDropZone";
import { HistoryStrip } from "../components/HistoryStrip";
import { PhotoCoachCard } from "../components/PhotoCoachCard";
import { PresetPicker } from "../components/PresetPicker";
import { ProgressBar } from "../components/ProgressBar";
import { QualityReport } from "../components/QualityReport";
import { SizeInput } from "../components/SizeInput";
import { StageList } from "../components/StageList";
import { StatusMessage } from "../components/StatusMessage";
import { useJobPolling } from "../hooks/useJobPolling";
import { usePrecheck } from "../hooks/usePrecheck";
import {
  ApiClientError,
  BackendOfflineError,
  cancelJob,
  checkHealth,
  createJob,
  getModelUrl,
  getPreviewUrl,
  type PresetOption,
} from "../lib/api";
import {
  createThumbnailDataUrl,
  type HistoryItem,
  saveHistoryItem,
} from "../lib/history";

const ModelViewer = lazy(() => import("../components/ModelViewer"));

interface HomePageProps {
  history: HistoryItem[];
  consented?: boolean;
  onHistoryChange: (next: HistoryItem[]) => void;
  selectedJobId: string | null;
  onSelectJobId: (jobId: string | null) => void;
}

export function HomePage({
  history,
  consented = false,
  onHistoryChange,
  selectedJobId,
  onSelectJobId,
}: HomePageProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [preset, setPreset] = useState<PresetOption>("auto");
  const [heightMm, setHeightMm] = useState<number>(100);
  const [isUploading, setIsUploading] = useState(false);
  const [backendOffline, setBackendOffline] = useState(false);
  const [healthSlow, setHealthSlow] = useState(false);

  const precheck = usePrecheck(selectedFile);
  const polling = useJobPolling(selectedJobId);

  useEffect(() => {
    const controller = new AbortController();
    const slowTimer = window.setTimeout(() => setHealthSlow(true), 3000);
    checkHealth(controller.signal)
      .then(() => {
        window.clearTimeout(slowTimer);
        setHealthSlow(false);
        setBackendOffline(false);
      })
      .catch((err) => {
        window.clearTimeout(slowTimer);
        setHealthSlow(false);
        if (err instanceof BackendOfflineError) {
          setBackendOffline(true);
        }
      });
    return () => {
      window.clearTimeout(slowTimer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  function handleFileSelect(file: File | null, err: string | null) {
    setValidationError(err);
    setSubmitError(null);
    if (localPreview) URL.revokeObjectURL(localPreview);
    if (file) {
      setSelectedFile(file);
      setLocalPreview(URL.createObjectURL(file));
    } else {
      setSelectedFile(null);
      setLocalPreview(null);
    }
  }

  async function handleGenerate() {
    if (!selectedFile) return;
    setSubmitError(null);
    setIsUploading(true);

    try {
      const created = await createJob(selectedFile, { preset, heightMm });
      setBackendOffline(false);
      onSelectJobId(created.job_id);
      const thumb = await createThumbnailDataUrl(selectedFile);
      onHistoryChange(
        saveHistoryItem({
          jobId: created.job_id,
          fileName: selectedFile.name,
          createdAt: new Date().toISOString(),
          thumbnailDataUrl: thumb,
        })
      );
    } catch (err) {
      if (err instanceof BackendOfflineError) {
        setBackendOffline(true);
        setSubmitError(err.message);
      } else if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError("Upload failed. Please try again.");
      }
    } finally {
      setIsUploading(false);
    }
  }

  async function handleCancel() {
    if (!selectedJobId) return;
    try {
      await cancelJob(selectedJobId);
      onSelectJobId(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not cancel job.");
    }
  }

  const job = polling.job;
  const isProcessing =
    isUploading || job?.status === "queued" || job?.status === "processing";
  const isDone = job?.status === "done";
  const showSample = !selectedJobId && !isProcessing;

  const modelUrl =
    isDone && selectedJobId
      ? getModelUrl(selectedJobId, "glb")
      : showSample
        ? "/samples/chair.glb"
        : null;

  const overhangUrl =
    isDone && selectedJobId && (job?.files?.overhang_bytes ?? 0) > 0
      ? getModelUrl(selectedJobId, "overhang")
      : null;

  const cleanedPreviewUrl =
    job?.has_preview && selectedJobId ? getPreviewUrl(selectedJobId) : null;

  const compareImageUrl =
    cleanedPreviewUrl || localPreview || (showSample ? "/samples/chair.png" : null);

  const coachBlocked = precheck.result?.verdict === "fail";

  return (
    <main className={`workbench ${isDone ? "has-result" : ""}`}>
      <div className="left-column">
        {(backendOffline || polling.isOffline) && (
          <StatusMessage
            tone="warning"
            message="Backend server is offline or unreachable."
            hint="Start the FastAPI backend or wait a moment if it is waking up."
          />
        )}

        {(healthSlow || polling.isColdStartSlow) && (
          <StatusMessage
            tone="info"
            message="Waking up the server, this can take up to a minute."
            hint="Hosted GPU/CPU containers sleep when idle."
          />
        )}

        <section className="panel">
          <h2 className="panel-title">1. Photo</h2>
          <FileDropZone
            selectedFile={selectedFile}
            previewSrc={localPreview}
            disabled={isProcessing}
            validationError={validationError}
            onFileSelect={handleFileSelect}
          />
        </section>

        <section className="panel">
          <h2 className="panel-title">2. Check</h2>
          {!selectedFile && !precheck.loading && !precheck.result ? (
            <p style={{ fontSize: "12px", color: "var(--text-muted)", margin: 0 }}>
              Photo Coach checks sharpness, lighting, framing, and background after you pick an image.
            </p>
          ) : (
            <PhotoCoachCard
              loading={precheck.loading}
              result={precheck.result}
              error={precheck.error}
            />
          )}
        </section>

        <section className="panel">
          <h2 className="panel-title">3. Settings</h2>
          <PresetPicker value={preset} disabled={isProcessing} onChange={setPreset} />
          <SizeInput heightMm={heightMm} disabled={isProcessing} onChange={setHeightMm} />
        </section>

        <section className="panel">
          <h2 className="panel-title">4. Generate</h2>
          <div style={{ display: "flex", gap: "8px" }}>
            <Button
              variant="primary"
              disabled={!selectedFile || isProcessing}
              loading={isUploading}
              onClick={handleGenerate}
              style={{ flex: 1 }}
            >
              {coachBlocked ? "Process anyway" : "Generate 3D Model"}
            </Button>

            {isProcessing && selectedJobId && (
              <Button variant="danger" onClick={handleCancel}>
                Cancel
              </Button>
            )}
          </div>

          {!selectedFile && (
            <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: "8px 0 0", fontWeight: 500 }}>
              Add a photo to start.
            </p>
          )}

          <p style={{ fontSize: "12px", color: "var(--text-muted)", margin: "8px 0 0" }}>
            Processing takes about 15 to 40 seconds on RTX 3050 (longer on CPU). Cancel stops queued
            jobs immediately or between pipeline stages.
          </p>
        </section>

        {(job || submitError || polling.error) && (
          <section className="panel" aria-live="polite">
            <h2 className="panel-title">5. Pipeline Status</h2>

            {submitError && (
              <StatusMessage
                tone="error"
                message={submitError}
                onRetry={selectedFile ? handleGenerate : undefined}
              />
            )}

            {polling.isExpired && (
              <StatusMessage
                tone="warning"
                message={polling.error || "Result expired."}
                hint="Generated files are deleted after 1 hour. Upload the photo again to regenerate."
              />
            )}

            {!polling.isExpired && polling.error && (
              <StatusMessage
                tone="error"
                message={polling.error}
                hint="Try a well-lit photo with one centered object against a simple background."
                onRetry={selectedFile ? handleGenerate : undefined}
              />
            )}

            {job && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: submitError || polling.error ? "12px" : 0 }}>
                <ProgressBar value={job.progress} label={`Stage: ${job.stage.replace(/_/g, " ")}`} />
                <StageList
                  currentStage={job.stage}
                  status={job.status}
                  queuePosition={job.queue_position}
                />

                {cleanedPreviewUrl && (
                  <div style={{ marginTop: "4px" }}>
                    <div className="mono" style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                      Background removed preview
                    </div>
                    <img
                      src={cleanedPreviewUrl}
                      alt="Object after background removal"
                      style={{
                        width: "100%",
                        maxHeight: "180px",
                        objectFit: "contain",
                        borderRadius: "4px",
                        border: "1px solid var(--border-subtle)",
                        background: "#808080",
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      <div className="right-column">
        <Suspense
          fallback={
            <section className="viewer-frame" aria-label="3D turntable viewer">
              <div className="viewer-canvas-wrap">
                <div className="viewer-placeholder">Loading 3D studio viewer...</div>
              </div>
            </section>
          }
        >
          <ModelViewer
            modelUrl={modelUrl}
            overhangUrl={overhangUrl}
            compareImageUrl={compareImageUrl}
            stats={job?.stats ?? null}
            isProcessing={Boolean(isProcessing)}
            isSample={showSample}
          />
        </Suspense>

        {isDone && job?.report && (
          <QualityReport report={job.report} presetUsed={job.preset_used} />
        )}

        <ExportBar jobId={isDone ? selectedJobId : null} files={job?.files ?? null} />
        <HistoryStrip
          items={history}
          activeJobId={selectedJobId}
          onSelect={(item) => {
            setSubmitError(null);
            onSelectJobId(item.jobId);
          }}
        />
        <AdSlot
          slotId={import.meta.env.VITE_ADSENSE_SLOT || ""}
          consented={consented}
          placement="workbench-bottom"
        />
      </div>
    </main>
  );
}
