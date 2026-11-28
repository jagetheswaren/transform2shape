import { useId, useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { formatBytes } from "../lib/history";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  const name = file.name.toLowerCase();
  const extOk = name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png") || name.endsWith(".webp");
  if (!ALLOWED_MIME.has(file.type) && !extOk) {
    return "Unsupported file type. Choose a JPG, PNG, or WEBP image.";
  }
  if (file.size === 0) {
    return "Selected file is empty.";
  }
  if (file.size > MAX_BYTES) {
    return `File is too large (${formatBytes(file.size)}). Maximum size is 10 MB.`;
  }
  return null;
}

interface FileDropZoneProps {
  selectedFile: File | null;
  previewSrc: string | null;
  disabled?: boolean;
  validationError: string | null;
  onFileSelect: (file: File | null, error: string | null) => void;
}

export function FileDropZone({
  selectedFile,
  previewSrc,
  disabled = false,
  validationError,
  onFileSelect,
}: FileDropZoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  function handleIncoming(file: File | undefined) {
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      onFileSelect(null, err);
    } else {
      onFileSelect(file, null);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragOver(false);
    if (disabled) return;
    handleIncoming(event.dataTransfer.files?.[0]);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    handleIncoming(event.target.files?.[0]);
    event.target.value = "";
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Upload an object photo by clicking or dropping a file"
        className={`dropzone ${isDragOver ? "is-dragover" : ""}`}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          aria-label="Choose photo file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="dropzone-input"
          disabled={disabled}
          onChange={handleChange}
        />

        {previewSrc && selectedFile ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
            <img
              src={previewSrc}
              alt={`Selected preview of ${selectedFile.name}`}
              style={{
                maxHeight: "180px",
                borderRadius: "4px",
                border: "1px solid var(--border-subtle)",
                objectFit: "contain",
              }}
            />
            <div className="mono" style={{ fontSize: "12px", color: "var(--text-primary)" }}>
              {selectedFile.name} ({formatBytes(selectedFile.size)})
            </div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              Click or drop another image to replace
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M12 16V4m0 0-4 4m4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
            </svg>
            <div style={{ fontWeight: 500 }}>Drop an object photo here or click to browse</div>
            <div className="mono" style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              JPG, PNG, or WEBP up to 10 MB
            </div>
          </div>
        )}
      </div>

      {validationError && (
        <div role="alert" style={{ color: "var(--danger)", fontSize: "13px", marginTop: "8px" }}>
          {validationError}
        </div>
      )}
    </div>
  );
}
