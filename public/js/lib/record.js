import { h, button, fill, say } from './dom.js';
import { icon } from './art.js';

// Records small files on purpose: a one-minute sign video is about 2 MB.
const LIMIT = { audio: 600, video: 60 };
const TYPES = { audio: ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'], video: ['video/mp4;codecs=avc1', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'] };
export const canRecord = !!(window.MediaRecorder && navigator.mediaDevices?.getUserMedia);

export function recorder(kind, onDone) {
  const box = h('div', { class: 'recorder' });
  let stream, rec, timer;
  const cleanup = () => { clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const idle = () => fill(box, button(kind === 'audio' ? 'Record your voice' : 'Record a video', start, { ic: kind === 'audio' ? 'mic' : 'camera' }));
  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia(kind === 'audio' ? { audio: true }
        : { audio: true, video: { width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 }, facingMode: 'user' } });
    } catch { return say(`Allow the ${kind === 'audio' ? 'microphone' : 'camera'} in your browser settings, then try again.`, { bad: true }); }
    if (!box.isConnected) return cleanup();
    const mimeType = TYPES[kind].find((t) => MediaRecorder.isTypeSupported(t));
    rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000, videoBitsPerSecond: 250000 });
    const parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => { cleanup(); if (box.isConnected && parts.length) { idle(); onDone(new Blob(parts, { type: rec.mimeType })); } };
    const clock = h('span', { class: 'clock' }, '0:00');
    const view = kind === 'video' && h('video', { muted: true, playsinline: true, autoplay: true, srcObject: stream, class: 'mirror', 'aria-label': 'What the camera sees' });
    const stop = button('Stop recording', () => rec.state !== 'inactive' && rec.stop(), { ic: 'stop', kind: 'danger' });
    fill(box, view, h('p', { class: 'row' }, h('span', { class: 'rec-dot' }), clock, ` of ${LIMIT[kind] / 60}:00`), stop);
    stop.focus();
    rec.start(1000);
    const t0 = Date.now();
    timer = setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if ((s >= LIMIT[kind] || !box.isConnected) && rec.state !== 'inactive') rec.stop();
    }, 500);
  }
  if (canRecord) idle();
  return box;
}

// Shrinks a phone photo (often 5 MB) to about 100 KB before it is sent.
export async function shrinkImage(file, max = 1000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = h('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.75));
  } finally { URL.revokeObjectURL(url); }
}

export function filePicker(label, accept, onFile) {
  const input = h('input', { type: 'file', accept, class: 'sr', tabindex: -1, 'aria-hidden': 'true', onchange: () => { const f = input.files[0]; input.value = ''; if (f) onFile(f); } });
  return h('span', null, input, button(label, () => input.click(), { ic: 'plus' }));
}
export { icon };
