export const MAX_RECORDING_MS = 15_000;
export const MAX_RECORDING_BYTES = 40 * 1024 * 1024;
const formats = ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm", "video/mp4"];
export function videoFormat(supported: (mime: string) => boolean) {
  return formats.find(supported);
}
export function extension(mime: string) { return mime.startsWith("video/mp4") ? "mp4" : "webm"; }
export function exportName(slug: string, ext: string) {
  return "nowheredev-" + slug.replace(/[^a-z0-9-]/gi, "-") + "-" + new Date().toISOString().replace(/[:.]/g, "-") + "." + ext;
}
export function pngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try { canvas.toBlob(blob => blob && blob.size ? resolve(blob) : reject(new Error("png-empty")), "image/png"); }
    catch (error) { reject(error); }
  });
}
export type Recording = { stop: () => void; cancel: () => void };
export function canRecord(canvas: HTMLCanvasElement | null) {
  return !!canvas && typeof canvas.captureStream === "function" && typeof MediaRecorder !== "undefined" && !!videoFormat(mime => MediaRecorder.isTypeSupported(mime));
}
export function recordCanvas(canvas: HTMLCanvasElement, onDone: (blob: Blob) => void, onError: () => void): Recording {
  const mime = videoFormat(type => MediaRecorder.isTypeSupported(type));
  if (!mime || !canRecord(canvas)) throw new Error("unsupported-video");
  const stream = canvas.captureStream(30);
  // Canvas capture has video only. Never attach microphone or file audio.
  let recorder: MediaRecorder;
  try { recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 }); }
  catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
  let chunks: Blob[] = [], bytes = 0, closed = false, timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (closed) return;
    closed = true;
    if (timer !== undefined) clearTimeout(timer);
    recorder.ondataavailable = null; recorder.onstop = null; recorder.onerror = null;
    stream.getTracks().forEach(track => track.stop());
  };
  const cancel = () => {
    if (closed) return;
    finish(); chunks = [];
    if (recorder.state !== "inactive") { try { recorder.stop(); } catch {} }
  };
  const fail = () => { cancel(); onError(); };
  const stop = () => {
    if (closed || recorder.state === "inactive") return;
    try { recorder.stop(); } catch { fail(); }
  };
  recorder.ondataavailable = event => {
    if (closed || !event.data.size) return;
    bytes += event.data.size;
    if (bytes > MAX_RECORDING_BYTES) { fail(); return; }
    chunks.push(event.data);
  };
  recorder.onstop = () => {
    if (closed) return;
    const blob = new Blob(chunks, { type: recorder.mimeType || mime });
    finish(); chunks = [];
    if (blob.size) onDone(blob); else onError();
  };
  recorder.onerror = fail;
  try { recorder.start(250); timer = setTimeout(stop, MAX_RECORDING_MS); }
  catch (error) { cancel(); throw error; }
  return { stop, cancel };
}
