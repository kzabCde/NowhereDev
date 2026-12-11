export const MAX_RECORDING_MS = 15_000;
export const MAX_RECORDING_BYTES = 40 * 1024 * 1024;
// Prefer H.264 in MP4, then allow the browser's native MP4 codec choice.
// Never negotiate WebM or relabel a non-MP4 recording.
export const MP4_FORMATS = ["video/mp4;codecs=avc1", "video/mp4;codecs=avc1.420034", "video/mp4"] as const;
export function videoFormat(supported: (mime: string) => boolean) {
  return MP4_FORMATS.find(supported);
}
export function extension(mime: string) {
  if (!/^video\/mp4(?:\s*;|$)/i.test(mime)) throw new Error("not-mp4");
  return "mp4";
}
// Inspect top-level ISO BMFF boxes, not just a MIME label or filename.
// Accept ordinary and fragmented MP4; require file type, movie metadata and media payload.
export async function isMp4(blob: Blob): Promise<boolean> {
  if (blob.size < 24 || blob.size > MAX_RECORDING_BYTES) return false;
  const view = new DataView(await blob.arrayBuffer());
  let offset = 0, ftyp = false, moov = false, mdat = false;
  while (offset < view.byteLength) {
    if (view.byteLength - offset < 8) return false;
    let size = view.getUint32(offset), header = 8;
    const type = String.fromCharCode(...Array.from({length:4}, (_,i)=>view.getUint8(offset+4+i)));
    if (size === 1) {
      if (view.byteLength - offset < 16) return false;
      // A high 32-bit length cannot fit within our 40 MiB cap.
      if (view.getUint32(offset+8) !== 0) return false;
      size = view.getUint32(offset+12); header = 16;
    } else if (size === 0) size = view.byteLength - offset;
    if (size < header || size > view.byteLength-offset) return false;
    if (type === "ftyp" && size >= header+8) ftyp = true;
    if (type === "moov" && size > header) moov = true;
    if (type === "mdat" && size > header) mdat = true;
    offset += size;
  }
  return ftyp && moov && mdat;
}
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
  return !!canvas && typeof canvas.captureStream === "function" && typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function" && !!videoFormat(mime => MediaRecorder.isTypeSupported(mime));
}
export function recordCanvas(canvas: HTMLCanvasElement, onDone: (blob: Blob) => void, onError: () => void): Recording {
  if (!canRecord(canvas)) throw new Error("unsupported-mp4");
  const stream = canvas.captureStream(30);
  // Canvas capture has video only. Never attach microphone or file audio.
  let recorder: MediaRecorder | undefined;
  for (const mimeType of MP4_FORMATS) {
    if (!MediaRecorder.isTypeSupported(mimeType)) continue;
    try { recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 }); break; }
    catch { /* Try another supported MP4 option, never WebM. */ }
  }
  if (!recorder) { stream.getTracks().forEach(track => track.stop()); throw new Error("unsupported-mp4-encoder"); }
  const active = recorder;
  let chunks: Blob[] = [], bytes = 0, closed = false, cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (closed) return;
    closed = true;
    if (timer !== undefined) clearTimeout(timer);
    active.ondataavailable = null; active.onstop = null; active.onerror = null;
    stream.getTracks().forEach(track => track.stop());
  };
  const cancel = () => {
    cancelled = true;
    if (closed) return;
    finish(); chunks = [];
    if (active.state !== "inactive") { try { active.stop(); } catch {} }
  };
  const fail = () => { if (cancelled) return; cancel(); onError(); };
  const stop = () => {
    if (closed || active.state === "inactive") return;
    try { active.stop(); } catch { fail(); }
  };
  active.ondataavailable = event => {
    if (closed || !event.data.size) return;
    bytes += event.data.size;
    if (bytes > MAX_RECORDING_BYTES) { fail(); return; }
    chunks.push(event.data);
  };
  active.onstop = () => {
    if (closed) return;
    const blob = new Blob(chunks, { type: "video/mp4" });
    finish(); chunks = [];
    void isMp4(blob).then(valid => {
      if (cancelled) return;
      if (valid) onDone(blob); else onError();
    }, () => { if (!cancelled) onError(); });
  };
  active.onerror = fail;
  try { active.start(250); timer = setTimeout(stop, MAX_RECORDING_MS); }
  catch (error) { cancel(); throw error; }
  return { stop, cancel };
}
