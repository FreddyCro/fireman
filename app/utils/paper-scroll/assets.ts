import type { LoadedStrip } from './scene';
import type { SpriteConfig } from './types';
import { primeVideo, trackPresentedFrames, videoDrawable, wantsPlay } from './video';

/**
 * 開場 Loading 要等哪些素材（src）：priority 或 gate 的圖；場景都沒標時等不延後載入（loadFrom）的圖。
 * 影片一律不等：背景載，沒有第一格時場景畫 poster（見 SpriteConfig.poster）
 */
export function loadingGate(sprites: SpriteConfig[]): Set<string> {
  const marked = sprites.filter((s) => s.kind !== 'video' && (s.priority || s.gate));
  const list = marked.length ? marked : sprites.filter((s) => s.kind !== 'video' && s.loadFrom === undefined);
  return new Set(list.map((s) => s.src));
}

/**
 * 載入 sprite strip 並一次點陣化成 ImageBitmap（SVG 每幀 drawImage 會重新點陣化，Safari 特別慢）。
 * 不支援 createImageBitmap 時退回複製到 canvas。
 * high：首屏（priority）素材，請瀏覽器優先抓。
 */
export async function loadStrip(url: string, cellW: number, frames: number, high = false): Promise<LoadedStrip> {
  const img = new Image();
  img.decoding = 'async';
  if (high) img.fetchPriority = 'high';
  img.src = url;
  await img.decode();
  let source: CanvasImageSource = img;
  try {
    source = await createImageBitmap(img);
  } catch {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d')?.drawImage(img, 0, 0);
    source = c;
  }
  return { source, pixelRatio: img.naturalWidth / (cellW * frames) };
}

/**
 * 一格一個檔（SpriteConfig.srcs）：逐張 decode，保留 HTMLImageElement 不轉 ImageBitmap。
 * 這類多半是大張點陣插畫、張數多，全部常駐成 bitmap 很吃記憶體；交給瀏覽器管理解碼快取。
 */
export async function loadFrames(urls: string[], cellW: number, high = false): Promise<LoadedStrip> {
  const frames = await Promise.all(
    urls.map(async (url) => {
      const img = new Image();
      img.decoding = 'async';
      if (high) img.fetchPriority = 'high';
      img.src = url;
      await img.decode().catch(() => {
        throw new Error(`無法載入 ${url}`);
      });
      return { source: img as CanvasImageSource, pixelRatio: img.naturalWidth / cellW };
    }),
  );
  return { source: frames[0]!.source, pixelRatio: frames[0]!.pixelRatio, frames };
}

/**
 * 影片等第一格的時間上限（ms）。iOS 低耗電模式、Safari「永不自動播放」會擋掉 play()（muted 也擋），
 * 不播放 iOS 就不抓資料、loadeddata 永遠不來；以前沒有上限，名單段、標題段整段黑、Loading 卡到 20 秒保險絲。
 * 逾時後影片照樣交給場景（還沒資料時場景畫 poster），之後資料到了（例：第一次手勢解鎖後）自動接手
 */
export const VIDEO_READY_TIMEOUT_MS = 3500;

export type VideoWait = 'ready' | 'timeout' | 'error';

/** waitVideoReady 只用到的欄位（測試用假物件） */
type Waitable = Pick<HTMLVideoElement, 'readyState' | 'addEventListener' | 'removeEventListener'>;

/**
 * 等影片可以畫出第一格（readyState ≥ HAVE_CURRENT_DATA）。loadeddata、canplay 都算（部分 iOS 版本只發 canplay）；
 * loadedmetadata 不算：只有尺寸、第一格還沒解碼，iOS 上 drawImage 是黑的。逾時或錯誤都 resolve（不 reject），場景不會卡住
 */
export function waitVideoReady(video: Waitable, timeoutMs = VIDEO_READY_TIMEOUT_MS): Promise<VideoWait> {
  if (video.readyState >= 2) return Promise.resolve('ready');
  return new Promise((resolve) => {
    const events = ['loadeddata', 'canplay', 'error'] as const;
    const done = (r: VideoWait) => {
      clearTimeout(timer);
      for (const e of events) video.removeEventListener(e, onEvent);
      resolve(r);
    };
    const onEvent = (e: Event) => {
      if (e.type === 'error') done('error');
      else if (video.readyState >= 2) done('ready');
    };
    for (const e of events) video.addEventListener(e, onEvent);
    const timer = setTimeout(() => done(video.readyState >= 2 ? 'ready' : 'timeout'), timeoutMs);
  });
}

// ───────────── 影片掛進 DOM、第一次手勢解鎖 ─────────────

let host: HTMLDivElement | undefined;

/**
 * 影片的容器：固定在畫面左上角、1×1px、幾乎透明。WebKit 會暫停（或不載）「看不見」的靜音影片——
 * 不在 DOM、display:none、visibility:hidden 都算看不見，所以不能用那些方式藏；畫面是 canvas drawImage 畫的
 */
function videoHost(): HTMLDivElement {
  if (host?.isConnected) return host;
  host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText =
    'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0.01;pointer-events:none;contain:strict';
  document.body.appendChild(host);
  return host;
}

/** 還沒成功播過的影片：第一次手勢時解鎖（見 unlockOnGesture） */
const locked = new Set<HTMLVideoElement>();
const GESTURES = ['touchend', 'pointerup', 'keydown'] as const;
let listening = false;

/**
 * 手勢裡對還沒播過的影片 play 一次：iOS 低耗電模式、Safari「永不自動播放」只放行使用者手勢裡的 play()，
 * 一支影片在手勢裡 play 過，之後就能自由播放、也會開始抓資料。場景不要它播的立刻停（play 呼叫本身就完成解鎖）
 */
function unlockOnGesture() {
  for (const v of locked) {
    locked.delete(v);
    if (!v.getAttribute('src') || !v.paused) continue;
    const p = v.play();
    if (!wantsPlay(v)) v.pause();
    p?.catch?.(() => {});
  }
  if (!locked.size) stopListening();
}

function stopListening() {
  if (!listening) return;
  listening = false;
  for (const e of GESTURES) window.removeEventListener(e, unlockOnGesture, true);
}

function lockUntilGesture(video: HTMLVideoElement) {
  locked.add(video);
  // 成功播過（自動播放沒被擋，或已經解鎖）就不用等手勢了
  video.addEventListener('playing', () => locked.delete(video), { once: true });
  if (listening) return;
  listening = true;
  for (const e of GESTURES) window.addEventListener(e, unlockOnGesture, { capture: true, passive: true });
}

/**
 * 載入影片（muted + playsinline 才能在 iOS 自動播放），掛進 videoHost、primeVideo（先播一下讓 iOS 解碼第一格）。
 * 最多等 timeoutMs：拿到第一格就停在第 0 格交出去；逾時或錯誤也照樣交出去（readyState < 2，場景改畫 poster），
 * 影片在背景繼續載，資料到了 primeVideo 會停住（場景沒要它播的話），場景下一幀就改畫影片
 */
export async function loadVideo(url: string, cellW: number, timeoutMs = VIDEO_READY_TIMEOUT_MS): Promise<LoadedStrip> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = 'auto';
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.disablePictureInPicture = true;
  video.style.cssText = 'width:1px;height:1px';
  video.src = url;
  videoHost().appendChild(video);
  trackPresentedFrames(video);
  lockUntilGesture(video);
  const strip: LoadedStrip = { source: video, pixelRatio: video.videoWidth / cellW || 1, video, url };
  // 尺寸要等 metadata；逾時交出去的影片晚到時也要更新
  video.addEventListener('loadedmetadata', () => (strip.pixelRatio = video.videoWidth / cellW || 1));
  primeVideo(video);
  const r = await waitVideoReady(video, timeoutMs);
  if (r === 'ready' || videoDrawable(video)) {
    video.pause();
    video.currentTime = 0;
    strip.pixelRatio = video.videoWidth / cellW || 1;
  } else console.warn(`[paper-scene] 影片 ${r === 'error' ? '載入失敗' : `${timeoutMs}ms 內沒有第一格`}，先畫 poster：${url}`);
  return strip;
}
