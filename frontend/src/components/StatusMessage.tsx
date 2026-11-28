import { Button } from "./Button";

interface StatusMessageProps {
  tone: "error" | "warning" | "info";
  message: string;
  hint?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function StatusMessage({
  tone,
  message,
  hint,
  onRetry,
  retryLabel = "Try again",
}: StatusMessageProps) {
  return (
    <div
      className={`status-banner ${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <div>{message}</div>
      {hint && <div style={{ opacity: 0.85 }}>{hint}</div>}
      {onRetry && (
        <div>
          <Button onClick={onRetry}>{retryLabel}</Button>
        </div>
      )}
    </div>
  );
}
