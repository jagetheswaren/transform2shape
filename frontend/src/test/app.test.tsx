import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { validateImageFile } from "../components/FileDropZone";
import { StatusMessage } from "../components/StatusMessage";
import { StageList } from "../components/StageList";
import { ExportBar } from "../components/ExportBar";
import { HistoryStrip } from "../components/HistoryStrip";
import { PhotoCoachCard } from "../components/PhotoCoachCard";
import { QualityReport } from "../components/QualityReport";
import { AdSlot } from "../components/AdSlot";
import { AboutPage } from "../pages/AboutPage";
import { TipsPage } from "../pages/TipsPage";
import { HistoryPage } from "../pages/HistoryPage";
import { FailureMuseumPage } from "../pages/FailureMuseumPage";
import { PrivacyPage } from "../pages/PrivacyPage";
import { ContactPage } from "../pages/ContactPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { useJobPolling } from "../hooks/useJobPolling";

function PollingHarness({ jobId }: { jobId: string | null }) {
  const state = useJobPolling(jobId);
  return (
    <div>
      <span data-testid="status">{state.job?.status ?? "none"}</span>
      <span data-testid="error">{state.error ?? ""}</span>
      <span data-testid="expired">{String(state.isExpired)}</span>
    </div>
  );
}

describe("validateImageFile", () => {
  it("accepts valid JPG, PNG, and WEBP files under 10 MB", () => {
    const file = new File([new Uint8Array(1024)], "chair.jpg", { type: "image/jpeg" });
    expect(validateImageFile(file)).toBeNull();
  });

  it("rejects unsupported file types", () => {
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    expect(validateImageFile(file)).toMatch(/Unsupported file type/i);
  });

  it("rejects files over 10 MB", () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.png", {
      type: "image/png",
    });
    expect(validateImageFile(big)).toMatch(/too large/i);
  });
});

describe("Photo Coach, Quality Report, and Core Components", () => {
  it("renders error alert with retry action", () => {
    const onRetry = vi.fn();
    render(<StatusMessage tone="error" message="No object found." onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No object found.");
    screen.getByRole("button", { name: "Try again" }).click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders PhotoCoachCard score and check items", () => {
    render(
      <PhotoCoachCard
        loading={false}
        error={null}
        result={{
          score: 85,
          verdict: "good",
          duration_ms: 420,
          checks: [
            { name: "blur", status: "ok", message: "Sharpness looks good.", value: 180 },
          ],
        }}
      />
    );
    expect(screen.getByText(/Score 85\/100/)).toBeInTheDocument();
    expect(screen.getByText("Sharpness looks good.")).toBeInTheDocument();
  });

  it("renders QualityReport stats and rough PLA estimate", () => {
    render(
      <QualityReport
        presetUsed="fast"
        report={{
          components_before: 4,
          components_after: 1,
          watertight_before: false,
          watertight_after: true,
          holes_filled: 2,
          faces_before: 20500,
          faces_after: 20136,
          size_mm: [53.4, 100.0, 55.9],
          volume_cm3: 100.0,
          overhang_percent: 14.2,
          print_ready: true,
          notes: ["Back side is estimated by the AI."],
        }}
      />
    );
    expect(screen.getByText(/Looks printable/i)).toBeInTheDocument();
    expect(screen.getByText(/Rough PLA estimate/i)).toBeInTheDocument();
    expect(screen.getByText(/53\.4 x 100 x 55\.9/)).toBeInTheDocument();
  });

  it("shows queue position and highlights active stage", () => {
    render(<StageList currentStage="reconstructing" status="queued" queuePosition={2} />);
    expect(screen.getByText(/Queue position: #2/)).toBeInTheDocument();
    expect(screen.getByText("Building 3D shape").closest("li")).toHaveClass("active");
  });

  it("renders disabled buttons before export is ready and download links when ready", () => {
    const { rerender } = render(<ExportBar jobId={null} files={null} />);
    expect(screen.getByRole("button", { name: "Download GLB" })).toBeDisabled();

    rerender(
      <ExportBar
        jobId="job-abc"
        files={{ glb_bytes: 403676, obj_bytes: 1035054, stl_bytes: 1006884 }}
      />
    );
    const glbLink = screen.getByRole("link", { name: /Download GLB/i });
    expect(glbLink).toHaveAttribute("href", expect.stringContaining("/api/jobs/job-abc/model?format=glb"));
  });

  it("fires onSelect when clicking a history item", () => {
    const onSelect = vi.fn();
    render(
      <HistoryStrip
        activeJobId={null}
        onSelect={onSelect}
        items={[
          {
            jobId: "j1",
            fileName: "chair.png",
            createdAt: "2026-11-28T10:00:00Z",
            thumbnailDataUrl: "",
          },
        ]}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Open chair\.png/i }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("renders About, Tips, Failures, Privacy, History, and 404 pages", () => {
    const { rerender } = render(<AboutPage />);
    expect(screen.getByText("How Transform2Shape Works")).toBeInTheDocument();

    rerender(<TipsPage />);
    expect(screen.getByText("Photo Tips for Better 3D Models")).toBeInTheDocument();

    rerender(<FailureMuseumPage />);
    expect(screen.getByText(/Failure Museum/i)).toBeInTheDocument();

    rerender(<PrivacyPage consented={false} onResetConsent={vi.fn()} />);
    expect(screen.getByText("Privacy Policy")).toBeInTheDocument();

    rerender(<ContactPage consented={false} />);
    expect(screen.getByText(/Contact & Support/i)).toBeInTheDocument();

    const onOpenJob = vi.fn();
    rerender(
      <HistoryPage
        items={[
          {
            jobId: "j1-abcdef",
            fileName: "mug.png",
            createdAt: "2026-11-28T10:00:00Z",
            thumbnailDataUrl: "",
          },
        ]}
        onChange={vi.fn()}
        onOpenJob={onOpenJob}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(onOpenJob).toHaveBeenCalledWith("j1-abcdef");

    const onGoHome = vi.fn();
    rerender(<NotFoundPage onGoHome={onGoHome} />);
    fireEvent.click(screen.getByRole("button", { name: "Back to Workbench" }));
    expect(onGoHome).toHaveBeenCalledTimes(1);
  });
});

describe("useJobPolling", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("marks expired when backend returns 404", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "JOB_NOT_FOUND", message: "Missing" } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<PollingHarness jobId="missing-123" />);
    await waitFor(() => {
      expect(screen.getByTestId("expired").textContent).toBe("true");
    });
  });

  it("polls and receives done status", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          job_id: "job-1",
          status: "done",
          stage: "exporting",
          progress: 100,
          queue_position: 0,
          has_preview: true,
          error: null,
          stats: { vertices: 10, faces: 12, is_watertight: true, bounds: [1, 1, 1] },
          files: { glb_bytes: 100, obj_bytes: 200, stl_bytes: 300 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<PollingHarness jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getByTestId("status").textContent).toBe("done");
    });
  });

  it("gates AdSlot on consent and shows debug preview when ?ad_debug=1 is present", () => {
    window.history.pushState(null, "", "/?ad_debug=1");
    const { rerender } = render(<AdSlot slotId="123456" consented={false} placement="workbench-bottom" />);
    expect(screen.queryByTestId("ad-slot-workbench-bottom")).not.toBeInTheDocument();

    rerender(<AdSlot slotId="123456" consented={true} placement="workbench-bottom" />);
    expect(screen.getByTestId("ad-slot-workbench-bottom")).toHaveTextContent(/Advertisement · Debug Preview/i);
    window.history.pushState(null, "", "/");
  });
});
