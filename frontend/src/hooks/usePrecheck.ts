import { useEffect, useState } from "react";
import { precheckPhoto, type PrecheckResponse } from "../lib/api";

interface PrecheckState {
  loading: boolean;
  result: PrecheckResponse | null;
  error: string | null;
}

export function usePrecheck(file: File | null): PrecheckState {
  const [state, setState] = useState<PrecheckState>({
    loading: false,
    result: null,
    error: null,
  });

  useEffect(() => {
    if (!file) {
      setState({ loading: false, result: null, error: null });
      return;
    }

    const controller = new AbortController();
    setState({ loading: true, result: null, error: null });

    precheckPhoto(file, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setState({ loading: false, result: res, error: null });
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({
          loading: false,
          result: null,
          error: err instanceof Error ? err.message : "Could not run Photo Coach check.",
        });
      });

    return () => controller.abort();
  }, [file]);

  return state;
}
