// Fortal Game SDK · client/qr.js
// Read QR codes with the device's camera (a Quest 3 / 3S passthrough camera through getUserMedia, a phone's back
// camera, a webcam). Light by default: small frames (width px), a few reads a second (every ms), and it stops on the
// first code unless keepGoing. Works before and during MR (setInterval, not requestAnimationFrame).
//   const qr = new QrReader();
//   await qr.start({ onCode: (text) => ..., onStatus: (text) => ... });   // qr.video: the live picture, if you show it
//   qr.stop();
// Needs the npm package jsqr (a peer dependency of the SDK).
import jsQR from 'jsqr';

export class QrReader {
  constructor({ width = 480, every = 250, keepGoing = false } = {}) {
    Object.assign(this, { width, every, keepGoing });
    this.stream = null;
    this.video = null;
    this.timer = null;
    this.deviceIndex = 0;
  }

  get on() { return !!this.stream; }

  /** The cameras the browser lists (their names only once the camera is allowed). */
  async cameras() {
    const all = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) ?? [];
    return all.filter((d) => d.kind === 'videoinput');
  }

  /**
   * Open the back / environment camera (next: the next listed one) and read. onCode(text) once per code (again only
   * after 2 s); onStatus(text) says what's happening. Resolves true once the camera is on.
   */
  async start({ onCode = () => {}, onStatus = () => {}, next = false } = {}) {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) { onStatus('No camera here (it needs https and a browser with camera access)'); return false; }
    const cams = await this.cameras();
    if (next && cams.length) this.deviceIndex = (this.deviceIndex + 1) % cams.length;
    const id = next && cams[this.deviceIndex]?.deviceId;
    onStatus('Asking for the camera…');
    try {
      const size = { width: { ideal: 1280 }, height: { ideal: 960 } };
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: id ? { deviceId: { exact: id }, ...size } : { facingMode: { ideal: 'environment' }, ...size } });
    } catch (e) {
      const why = { NotAllowedError: 'Camera permission was denied', NotFoundError: 'No camera found', NotReadableError: 'The camera is busy' }[e.name];
      onStatus(why ?? `Camera not available: ${e.name}`);
      return false;
    }
    const track = this.stream.getVideoTracks()[0];
    this.video ??= Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
    this.video.srcObject = this.stream;
    await this.video.play().catch(() => {});
    onStatus(`Camera on: ${track?.label || 'camera'}`);
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    let last = '', lastAt = 0;
    this.timer = setInterval(() => {
      const v = this.video;
      if (!v || v.readyState < 2 || !v.videoWidth) return;
      const k = Math.min(1, this.width / v.videoWidth);
      canvas.width = Math.round(v.videoWidth * k);
      canvas.height = Math.round(v.videoHeight * k);
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' }); // (light on dark too: a Fortal ID pass)
      if (!code?.data) return;
      const now = performance.now();
      if (code.data === last && now - lastAt < 2000) return;
      last = code.data; lastAt = now;
      if (!this.keepGoing) this.stop();
      onCode(code.data);
    }, this.every);
    return true;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }
}
