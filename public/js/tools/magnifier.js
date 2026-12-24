import { h, fill, field, button, choices, say } from '../lib/dom.js';

export default function (body) {
  let stream, zoom = 2, look = '', frozen = false, alive = true;
  const video = h('video', { muted: true, playsinline: true, autoplay: true, 'aria-label': 'Magnified camera picture' }), still = h('canvas', { hidden: true, 'aria-label': 'Held picture', role: 'img' });
  const lens = h('div', { class: 'lens', hidden: true }, video, still);
  const apply = () => { for (const el of [video, still]) { el.className = look; el.style.transform = `scale(${zoom})`; } };
  const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const hold = button('Hold still', () => {
    frozen = !frozen;
    if (frozen) { still.width = video.videoWidth; still.height = video.videoHeight; still.getContext('2d').drawImage(video, 0, 0); }
    still.hidden = !frozen; video.hidden = frozen; hold.setAttribute('aria-pressed', String(frozen)); say(frozen ? 'Picture held.' : 'Moving picture.');
  }, { ic: 'pause', 'aria-pressed': 'false' });
  const controls = h('div', { class: 'stack', hidden: true }, field('Zoom', h('input', { type: 'range', min: 1, max: 8, step: 0.5, value: zoom, oninput: (e) => { zoom = +e.target.value; apply(); } })),
    choices('Colors', [['', 'Normal'], ['f-high', 'Black on white'], ['f-invert', 'White on black'], ['f-yellow', 'Yellow']], look, (v) => { look = v; apply(); }), h('div', { class: 'row' }, hold));
  const start = button('Open the camera', async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } } });
      if (!alive) return s.getTracks().forEach((t) => t.stop());
      stream = s; video.srcObject = s; start.hidden = true; lens.hidden = controls.hidden = false; apply();
      s.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      controls.querySelector('input').focus();
    } catch (e) { say(e.name === 'NotAllowedError' ? 'Allow the camera in your browser settings, then try again.' : 'No camera could be opened on this device.', { bad: true }); }
  }, { ic: 'camera', kind: 'primary big' });
  fill(body, start, h('p', { class: 'hint' }, 'The picture stays on your phone. Nothing is saved or sent.'), lens, controls);
  return { leave: () => { alive = false; stop(); } };
}
