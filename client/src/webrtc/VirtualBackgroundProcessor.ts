import { VirtualBackgroundConfig } from '../types/nexora';

export interface CoverRect {
  dx: number;
  dy: number;
  dWidth: number;
  dHeight: number;
}

export interface VirtualBackgroundProcessorOptions {
  videoEnabled?: boolean;
  paused?: boolean;
  onImageError?: (url: string) => void;
}

/**
 * Computes destination rectangle that preserves source aspect ratio while
 * completely covering the destination frame (CSS `object-fit: cover`).
 */
export function computeCoverRect(
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number
): CoverRect {
  if (srcWidth <= 0 || srcHeight <= 0 || dstWidth <= 0 || dstHeight <= 0) {
    return { dx: 0, dy: 0, dWidth: Math.max(0, dstWidth), dHeight: Math.max(0, dstHeight) };
  }

  const srcRatio = srcWidth / srcHeight;
  const dstRatio = dstWidth / dstHeight;

  if (srcRatio > dstRatio) {
    const dHeight = dstHeight;
    const dWidth = dstHeight * srcRatio;
    return {
      dx: (dstWidth - dWidth) / 2,
      dy: 0,
      dWidth,
      dHeight,
    };
  }

  const dWidth = dstWidth;
  const dHeight = dstWidth / srcRatio;
  return {
    dx: 0,
    dy: (dstHeight - dHeight) / 2,
    dWidth,
    dHeight,
  };
}

const DEFAULT_WIDTH = 960;
const DEFAULT_HEIGHT = 540;
const MAX_WIDTH = 1280;
const TARGET_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;

/**
 * Pure client-side HTML5 Canvas 2D processor for virtual background blur and
 * custom image replacement. Runs locally without external CDNs or network requests.
 *
 * Outputs a MediaStream combining the processed canvas video track with the
 * untouched audio tracks from the source stream.
 */
export class VirtualBackgroundProcessor {
  private videoEl: HTMLVideoElement;
  private outputCanvas: HTMLCanvasElement;
  private outputCtx: CanvasRenderingContext2D | null;
  private fgCanvas: HTMLCanvasElement;
  private fgCtx: CanvasRenderingContext2D | null;
  private maskCanvas: HTMLCanvasElement;
  private maskCtx: CanvasRenderingContext2D | null;
  private blurScratchCanvas: HTMLCanvasElement;
  private blurScratchCtx: CanvasRenderingContext2D | null;

  private outputStream: MediaStream | null = null;
  private canvasVideoTrack: MediaStreamTrack | null = null;
  private bgImage: HTMLImageElement | null = null;
  private bgImageUrl: string | null = null;
  private bgImageLoaded = false;

  private config: VirtualBackgroundConfig;
  private videoEnabled: boolean;
  private paused: boolean;
  private onImageError?: (url: string) => void;
  private rafId: number | null = null;
  private lastRenderTs = 0;
  private maskWidth = 0;
  private maskHeight = 0;
  private supportsCtxFilter = false;
  private destroyed = false;

  private handleVideoReady = () => {
    if (!this.destroyed && this.videoEnabled && !this.paused) {
      this.renderFrame();
    }
  };

  constructor(
    initialConfig: VirtualBackgroundConfig,
    options: VirtualBackgroundProcessorOptions = {}
  ) {
    this.config = { ...initialConfig };
    this.videoEnabled = options.videoEnabled ?? true;
    this.paused = options.paused ?? false;
    this.onImageError = options.onImageError;

    this.videoEl = document.createElement('video');
    this.videoEl.muted = true;
    this.videoEl.playsInline = true;
    this.videoEl.autoplay = true;
    this.videoEl.addEventListener?.('loadeddata', this.handleVideoReady);

    this.outputCanvas = document.createElement('canvas');
    this.outputCanvas.width = DEFAULT_WIDTH;
    this.outputCanvas.height = DEFAULT_HEIGHT;
    this.outputCtx = this.outputCanvas.getContext('2d', { alpha: false });

    this.fgCanvas = document.createElement('canvas');
    this.fgCanvas.width = DEFAULT_WIDTH;
    this.fgCanvas.height = DEFAULT_HEIGHT;
    this.fgCtx = this.fgCanvas.getContext('2d');

    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = DEFAULT_WIDTH;
    this.maskCanvas.height = DEFAULT_HEIGHT;
    this.maskCtx = this.maskCanvas.getContext('2d');

    this.blurScratchCanvas = document.createElement('canvas');
    this.blurScratchCanvas.width = Math.round(DEFAULT_WIDTH / 8);
    this.blurScratchCanvas.height = Math.round(DEFAULT_HEIGHT / 8);
    this.blurScratchCtx = this.blurScratchCanvas.getContext('2d');

    this.supportsCtxFilter = Boolean(this.outputCtx && 'filter' in this.outputCtx);

    this.rebuildMask(DEFAULT_WIDTH, DEFAULT_HEIGHT);
    this.syncBackgroundImage(initialConfig.imageUrl);
  }

  start(sourceStream: MediaStream, config?: VirtualBackgroundConfig): MediaStream | null {
    if (this.destroyed) return null;
    if (config) {
      this.config = { ...config };
      this.syncBackgroundImage(config.imageUrl);
    }

    if (typeof this.outputCanvas.captureStream !== 'function') {
      return null;
    }

    this.setSourceStream(sourceStream);

    if (!this.outputStream) {
      const captured = this.outputCanvas.captureStream(TARGET_FPS);
      const videoTrack = captured.getVideoTracks()[0] || null;
      if (videoTrack) {
        videoTrack.enabled = this.videoEnabled;
      }
      this.canvasVideoTrack = videoTrack;
      this.outputStream = new MediaStream();
      if (videoTrack) {
        this.outputStream.addTrack(videoTrack);
      }
      this.syncAudioTracks(sourceStream);
    }

    if (this.videoEnabled && !this.paused) {
      this.renderFrame();
      this.scheduleLoop();
    }

    return this.outputStream;
  }

  setSourceStream(sourceStream: MediaStream): void {
    if (this.destroyed) return;

    if (this.videoEl.srcObject !== sourceStream) {
      this.videoEl.srcObject = sourceStream;
      void this.videoEl.play().catch(() => {
        // Autoplay promise may reject briefly before user gesture or track ready
      });
    }

    if (this.outputStream) {
      this.syncAudioTracks(sourceStream);
    }
  }

  updateConfig(config: VirtualBackgroundConfig): void {
    if (this.destroyed) return;
    this.config = { ...config };
    this.syncBackgroundImage(config.imageUrl);
    if (this.videoEnabled && !this.paused) {
      this.renderFrame();
    }
  }

  setVideoEnabled(enabled: boolean): void {
    if (this.destroyed || this.videoEnabled === enabled) return;
    this.videoEnabled = enabled;
    if (this.canvasVideoTrack) {
      this.canvasVideoTrack.enabled = enabled;
    }
    this.syncLoopState();
  }

  setPaused(paused: boolean): void {
    if (this.destroyed || this.paused === paused) return;
    this.paused = paused;
    this.syncLoopState();
  }

  getOutputStream(): MediaStream | null {
    return this.outputStream;
  }

  getProcessedVideoTrack(): MediaStreamTrack | null {
    return this.canvasVideoTrack;
  }

  private syncLoopState(): void {
    if (this.destroyed) return;
    if (!this.videoEnabled || this.paused) {
      this.stopLoop();
      return;
    }
    if (this.outputStream) {
      this.renderFrame();
      this.scheduleLoop();
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private syncAudioTracks(sourceStream: MediaStream): void {
    if (!this.outputStream) return;
    for (const existing of this.outputStream.getAudioTracks()) {
      this.outputStream.removeTrack(existing);
    }
    for (const audioTrack of sourceStream.getAudioTracks()) {
      this.outputStream.addTrack(audioTrack);
    }
  }

  private syncBackgroundImage(url: string | null): void {
    if (url === this.bgImageUrl) return;
    this.bgImageUrl = url;
    this.bgImageLoaded = false;

    if (!url) {
      this.bgImage = null;
      return;
    }

    const img = new Image();
    if (url.startsWith('http://') || url.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (this.destroyed || this.bgImageUrl !== url) return;
      this.bgImageLoaded = true;
      if (this.videoEnabled && !this.paused) {
        this.renderFrame();
      }
    };
    img.onerror = () => {
      if (this.destroyed || this.bgImageUrl !== url) return;
      this.bgImageLoaded = false;
      this.onImageError?.(url);
    };
    img.src = url;
    this.bgImage = img;
  }

  private ensureDimensions(width: number, height: number): void {
    const scale = width > MAX_WIDTH ? MAX_WIDTH / width : 1;
    const targetW = Math.max(320, Math.round(width * scale));
    const targetH = Math.max(180, Math.round(height * scale));

    if (this.outputCanvas.width !== targetW || this.outputCanvas.height !== targetH) {
      this.outputCanvas.width = targetW;
      this.outputCanvas.height = targetH;
      this.fgCanvas.width = targetW;
      this.fgCanvas.height = targetH;
      this.maskCanvas.width = targetW;
      this.maskCanvas.height = targetH;
      this.rebuildMask(targetW, targetH);
    }
  }

  /**
   * Builds a soft, feathered portrait silhouette mask (head, neck, and shoulders
   * union) used to composite the sharp foreground speaker cleanly over blurred
   * or replaced backgrounds without harsh cutout edges.
   */
  private rebuildMask(width: number, height: number): void {
    if (!this.maskCtx || (this.maskWidth === width && this.maskHeight === height)) return;
    this.maskWidth = width;
    this.maskHeight = height;

    const ctx = this.maskCtx;
    ctx.clearRect(0, 0, width, height);

    const cx = width * 0.5;

    // Head & upper-neck oval with soft feathered transition
    ctx.save();
    ctx.translate(cx, height * 0.35);
    ctx.scale(width * 0.22, height * 0.31);
    const headGrad = ctx.createRadialGradient(0, 0, 0.55, 0, 0, 1);
    headGrad.addColorStop(0, 'rgba(255,255,255,1)');
    headGrad.addColorStop(0.76, 'rgba(255,255,255,0.96)');
    headGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Neck bridge oval so collar/chin never dips between head and torso
    ctx.save();
    ctx.translate(cx, height * 0.58);
    ctx.scale(width * 0.17, height * 0.16);
    const neckGrad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 1);
    neckGrad.addColorStop(0, 'rgba(255,255,255,1)');
    neckGrad.addColorStop(0.8, 'rgba(255,255,255,0.94)');
    neckGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = neckGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Shoulders & torso curve anchored across lower edge
    ctx.save();
    ctx.translate(cx, height * 0.96);
    ctx.scale(width * 0.45, height * 0.46);
    const torsoGrad = ctx.createRadialGradient(0, 0, 0.56, 0, 0, 1);
    torsoGrad.addColorStop(0, 'rgba(255,255,255,1)');
    torsoGrad.addColorStop(0.79, 'rgba(255,255,255,0.96)');
    torsoGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBlurredBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const intensity = Math.max(4, Math.min(36, this.config.blurIntensity));

    if (this.supportsCtxFilter) {
      ctx.save();
      ctx.filter = `blur(${intensity}px)`;
      // Slight overscan avoids dark/transparent blurred border fringes
      const pad = Math.ceil(intensity * 1.4);
      ctx.drawImage(this.videoEl, -pad, -pad, width + pad * 2, height + pad * 2);
      ctx.restore();
      return;
    }

    // Fallback blur for browsers without CanvasRenderingContext2D.filter
    const factor = Math.max(4, Math.round(intensity * 0.7));
    const sw = Math.max(24, Math.round(width / factor));
    const sh = Math.max(16, Math.round(height / factor));
    if (this.blurScratchCanvas.width !== sw || this.blurScratchCanvas.height !== sh) {
      this.blurScratchCanvas.width = sw;
      this.blurScratchCanvas.height = sh;
    }
    if (this.blurScratchCtx) {
      this.blurScratchCtx.drawImage(this.videoEl, 0, 0, sw, sh);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.blurScratchCanvas, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(this.videoEl, 0, 0, width, height);
    }
  }

  private drawImageBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.bgImage && this.bgImageLoaded && this.bgImage.naturalWidth > 0) {
      const rect = computeCoverRect(
        this.bgImage.naturalWidth,
        this.bgImage.naturalHeight,
        width,
        height
      );
      ctx.drawImage(this.bgImage, rect.dx, rect.dy, rect.dWidth, rect.dHeight);
      return;
    }

    // Neutral dark architectural fallback gradient while image decodes
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0b1021');
    grad.addColorStop(0.55, '#192242');
    grad.addColorStop(1, '#090d1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  private renderFrame(): void {
    if (this.destroyed || !this.outputCtx) return;

    const ctx = this.outputCtx;
    if (this.supportsCtxFilter) {
      ctx.filter = 'none';
    }

    const hasVideoDimensions =
      this.videoEl.readyState >= 2 && this.videoEl.videoWidth > 0 && this.videoEl.videoHeight > 0;

    if (!hasVideoDimensions) {
      // Keep canvas alive with clean dark frame while camera initializes
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, this.outputCanvas.width, this.outputCanvas.height);
      return;
    }

    this.ensureDimensions(this.videoEl.videoWidth, this.videoEl.videoHeight);
    const width = this.outputCanvas.width;
    const height = this.outputCanvas.height;

    if (this.config.mode === 'none') {
      ctx.drawImage(this.videoEl, 0, 0, width, height);
      return;
    }

    // 1. Paint processed background layer (blur or cover-fitted replacement image)
    if (this.config.mode === 'blur') {
      this.drawBlurredBackground(ctx, width, height);
      // Subtle atmospheric dim on blurred background increases foreground contrast
      ctx.fillStyle = 'rgba(7, 9, 19, 0.14)';
      ctx.fillRect(0, 0, width, height);
    } else {
      this.drawImageBackground(ctx, width, height);
    }

    // 2. Mask sharp foreground speaker into offscreen canvas
    if (this.fgCtx) {
      this.fgCtx.clearRect(0, 0, width, height);
      this.fgCtx.globalCompositeOperation = 'source-over';
      this.fgCtx.drawImage(this.videoEl, 0, 0, width, height);
      this.fgCtx.globalCompositeOperation = 'destination-in';
      this.fgCtx.drawImage(this.maskCanvas, 0, 0, width, height);
      this.fgCtx.globalCompositeOperation = 'source-over';

      // 3. Composite foreground over background
      ctx.drawImage(this.fgCanvas, 0, 0, width, height);
    } else {
      ctx.drawImage(this.videoEl, 0, 0, width, height);
    }
  }

  private scheduleLoop(): void {
    if (this.destroyed || this.rafId !== null || !this.videoEnabled || this.paused) return;
    const tick = (now: number) => {
      if (this.destroyed || !this.videoEnabled || this.paused) {
        this.rafId = null;
        return;
      }
      if (now - this.lastRenderTs >= FRAME_INTERVAL_MS - 1) {
        this.lastRenderTs = now;
        this.renderFrame();
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy(): void {
    this.destroyed = true;
    this.stopLoop();
    this.videoEl.removeEventListener?.('loadeddata', this.handleVideoReady);

    this.videoEl.pause();
    this.videoEl.srcObject = null;

    if (this.canvasVideoTrack) {
      this.canvasVideoTrack.stop();
      this.canvasVideoTrack = null;
    }

    if (this.outputStream) {
      for (const track of this.outputStream.getVideoTracks()) {
        track.stop();
      }
      this.outputStream = null;
    }

    this.bgImage = null;
    this.bgImageUrl = null;
  }
}
