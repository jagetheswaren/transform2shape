import { useEffect, useState } from "react";
import {
  ApiClientError,
  BackendOfflineError,
  getJobStatus,
  type JobStatusResponse,
  watchJobEvents,
} from "../lib/api";

interface PollingState {
  job: JobStatusResponse | null;
  error: string | null;
  isOffline: boolean;
  isExpired: boolean;
  isColdStartSlow: boolean;
}

export function useJobPolling(jobId: string | null): PollingState {
  const [state, setState] = useState<PollingState>({
    job: null,
    error: null,
    isOffline: false,
    isExpired: false,
    isColdStartSlow: false,
  });

  useEffect(() => {
    if (!jobId) {
      setState({
        job: null,
        error: null,
        isOffline: false,
        isExpired: false,
        isColdStartSlow: false,
      });
      return;
    }

    let cancelled = false;
    let timer: number | undefined;
    let slowTimer: number | undefined;
    let closeSse: (() => void) | null = null;
    const controller = new AbortController();

    async function poll() {
      if (cancelled || !jobId) return;

      slowTimer = window.setTimeout(() => {
        if (!cancelled) {
          setState((prev) => ({ ...prev, isColdStartSlow: true }));
        }
      }, 6000);

      try {
        const data = await getJobStatus(jobId, controller.signal);
        window.clearTimeout(slowTimer);
        if (cancelled) return;

        setState({
          job: data,
          error: data.status === "failed" ? data.error || "Processing failed." : null,
          isOffline: false,
          isExpired: false,
          isColdStartSlow: false,
        });

        if (data.status === "queued" || data.status === "processing") {
          timer = window.setTimeout(poll, 1000);
        }
      } catch (err) {
        window.clearTimeout(slowTimer);
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;

        if (err instanceof BackendOfflineError) {
          setState((prev) => ({
            ...prev,
            isOffline: true,
            isColdStartSlow: false,
            error: err.message,
          }));
          return;
        }

        if (err instanceof ApiClientError && err.status === 404) {
          setState({
            job: null,
            error: "This result has expired or is no longer on the server.",
            isOffline: false,
            isExpired: true,
            isColdStartSlow: false,
          });
          return;
        }

        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Failed to check job status.",
          isColdStartSlow: false,
        }));
      }
    }

    // Prefer live SSE updates and fall back automatically to 1s polling if unavailable or buffered.
    closeSse = watchJobEvents(
      jobId,
      (data) => {
        if (cancelled) return;
        setState({
          job: data,
          error: data.status === "failed" ? data.error || "Processing failed." : null,
          isOffline: false,
          isExpired: false,
          isColdStartSlow: false,
        });
      },
      () => {
        if (cancelled) return;
        setState({
          job: null,
          error: "This result has expired or is no longer on the server.",
          isOffline: false,
          isExpired: true,
          isColdStartSlow: false,
        });
      },
      () => {
        if (!cancelled) poll();
      }
    );

    return () => {
      cancelled = true;
      closeSse?.();
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
      if (slowTimer !== undefined) window.clearTimeout(slowTimer);
    };
  }, [jobId]);

  return state;
}
