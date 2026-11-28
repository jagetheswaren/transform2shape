export function supportsTurntableRecording(): boolean {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return false;
  return (
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype &&
    MediaRecorder.isTypeSupported("video/webm")
  );
}

export function recordTurntableVideo(
  canvas: HTMLCanvasElement,
  onAngleChange: (radians: number) => void,
  seconds = 4
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => reject(new Error("Video recording failed."));
      recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));

      const start = performance.now();
      recorder.start();

      function tick(now: number) {
        const progress = Math.min((now - start) / (seconds * 1000), 1);
        onAngleChange(progress * Math.PI * 2);
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          recorder.stop();
        }
      }
      requestAnimationFrame(tick);
    } catch (err) {
      reject(err);
    }
  });
}
