// 影片元素：scroll 模式依進度 scrub（素材要逐格 keyframe，否則每次 seek 都要從前一個 keyframe 解碼），
// loop 模式照時鐘循環播放、看不到時暫停。canvas 直接 drawImage(video)。
import { clamp01 } from './keyframes';
import type { PlaybackConfig } from './types';

/** 進度在區間內的比例（0～1，區間外夾住）；區間長度 0 時當作已過 */
export function scrubFraction(range: [number, number], p: number): number {
  const [from, to] = range;
  return to > from ? clamp01((p - from) / (to - from)) : 1;
}

/** 區間比例 → 影片秒數。停在最後一格之前，避免 seek 到 duration 時部分瀏覽器畫出黑格 */
export function fractionTime(f: number, duration: number, fps = 30): number {
  return f * Math.max(0, duration - 1 / fps);
}

/** scroll 模式：進度 → 影片秒數（見 fractionTime） */
export function scrubTime(range: [number, number], p: number, duration: number, fps = 30): number {
  return fractionTime(scrubFraction(range, p), duration, fps);
}

/**
 * 限速 scrub（PlaybackConfig scroll 的 minDurationS）：cur、target 都是區間比例。
 * 往前每秒最多前進 1/minDurationS（捲得再快也要 minDurationS 秒才播完整段，影片以這個速度追趕捲動位置）；
 * 捲得比這慢時完全跟著捲動（1:1）；往回直接跟上。沒設 minDurationS 就是原本的綁捲動
 */
export function chaseScrub(cur: number, target: number, dtMs: number, minDurationS?: number): number {
  if (!minDurationS || target <= cur) return target;
  return Math.min(target, cur + dtMs / 1000 / minDurationS);
}

/**
 * 加速播的倍率（PlaybackConfig trigger 的 pushRate）：影片落後捲動位置 gapS 秒時用 1 + gapS / catchUpS
 * （大約 catchUpS 秒追上），夾在 1～max；以 0.25 為一階，免得每幀都改 playbackRate。沒落後就是原速 1×
 */
export function chaseRate(gapS: number, max: number, catchUpS = 0.5): number {
  if (!(gapS > 0)) return 1;
  return Math.max(1, Math.round(Math.min(max, 1 + gapS / catchUpS) * 4) / 4);
}

function setRate(video: HTMLVideoElement, rate: number) {
  if (video.playbackRate !== rate) video.playbackRate = rate;
}

/** trigger + push 捲過終點時 seek 到的秒數（最後一格前，同 scrubTime 的終點） */
export function pushEndTime(push: [number, number], duration: number): number {
  return scrubTime(push, push[1], duration);
}

/**
 * scrub：scroll 模式的區間比例（0～1），由場景算好（限速 scrub、等完整顯示時間，見 scene.ts）；
 * 沒給就直接用 p 在 range 裡的位置
 */
export function syncVideo(
  video: HTMLVideoElement,
  playback: PlaybackConfig,
  p: number,
  visible: boolean,
  reduceMotion: boolean,
  scrub?: number,
) {
  if (playback.mode === 'trigger') {
    // 播放與重置由場景的 sequence 控制（見 sequence.ts）；這裡只處理 push：播放中才快轉，已播完停住或被 reset 的不碰
    const push = playback.push;
    if (!push || video.paused || !Number.isFinite(video.duration)) return;
    if (playback.pushRate) {
      // 加速播：不逐格 seek（關鍵幀間隔大的影片每次 seek 都要從關鍵幀解碼，會卡在舊的一格再跳），改調 playbackRate 追趕
      const { max, finishS = 0, tail } = playback.pushRate;
      const inTail = !!tail && video.currentTime >= tail.fromS - 1e-3;
      if (p >= push[1]) {
        // 捲過終點：剩下的以最快倍率 finishS 秒內播得完就照最快倍率播完（中途的畫面照樣播出來）；
        // 來不及就原速、直接 seek 到結尾一次。場景等結尾那一格真的畫出來才把它當播完（見 scene.ts endPresented）
        // 有 tail（結尾段一定要播出來）時，目的地改成結尾段起點，從那裡起以 tail.rate 播到結尾
        const end = pushEndTime(push, video.duration);
        if (end - video.currentTime <= 1e-3) return setRate(video, 1);
        if (inTail) return setRate(video, tail!.rate);
        const to = tail ? tail.fromS : end;
        if (to - video.currentTime <= max * finishS) return setRate(video, max);
        setRate(video, tail ? tail.rate : 1);
        if (!video.seeking) video.currentTime = to;
        return;
      }
      const gap = scrubTime(push, p, video.duration) - video.currentTime;
      const rate = chaseRate(gap, max, playback.pushRate.catchUpS);
      setRate(video, inTail ? Math.min(rate, tail!.rate) : rate);
      return;
    }
    if (video.seeking) return;
    const t = scrubTime(push, p, video.duration);
    if (t > video.currentTime + 1 / 60) video.currentTime = t;
    return;
  }
  if (playback.mode === 'loop') {
    const on = visible && !reduceMotion;
    setPlayIntent(video, on);
    if (on) {
      if (video.paused) tryPlay(video);
    } else if (!video.paused) video.pause();
    return;
  }
  setPlayIntent(video, false);
  if (!video.paused) video.pause();
  // 看不到時也先 seek，淡入時才會是正確的那一格；超出區間後目標不變，不會一直 seek
  if (video.seeking || !Number.isFinite(video.duration)) return;
  const t = fractionTime(scrub ?? scrubFraction(playback.range, p), video.duration);
  if (Math.abs(video.currentTime - t) > 1 / 120) video.currentTime = t;
}

/**
 * 卸載時釋放影片：只 pause 的話 preload=auto 的影片還會在背景繼續緩衝。
 * 拿掉 src 再 load() 會中止下載、丟掉已解碼的畫面。
 */
export function releaseVideo(video: HTMLVideoElement) {
  suspendVideo(video);
  video.remove?.(); // loadVideo 掛在 DOM 裡的影片一起拿掉
}

/**
 * 暫時釋放（離開場景很遠時，見 usePaperScene）：同 releaseVideo，但留在 DOM、之後用 resumeVideo 載回。
 * 拿掉 src 後 readyState 歸 0，場景改畫 poster（或墊在下面的靜態圖），載回來自動接手
 */
export function suspendVideo(video: HTMLVideoElement) {
  hadFrame.delete(video);
  setPlayIntent(video, false);
  video.pause();
  video.removeAttribute('src');
  video.load();
}

/** 載回 suspendVideo 釋放的影片（設 src 就會開始載），並 primeVideo 讓 iOS 解碼第一格 */
export function resumeVideo(video: HTMLVideoElement, url: string) {
  video.src = url;
  primeVideo(video);
}

// ───────────── 播放意圖、play() 被拒、第一格 ─────────────

/**
 * 場景目前要不要這支影片在播（序列 play、loop 看得到時）。給「先 play 再停」的地方判斷該不該停：
 * 手勢解鎖（assets.ts）、primeVideo 晚到的 play 成功——場景要它播的就不能被這些停掉
 */
const playIntent = new WeakMap<HTMLVideoElement, boolean>();
export const wantsPlay = (video: HTMLVideoElement) => playIntent.get(video) === true;
export function setPlayIntent(video: HTMLVideoElement, on: boolean) {
  playIntent.set(video, on);
}

/** play() 被拒（iOS 低耗電模式、Safari「永不自動播放」）後隔多久才再試；loop 影片每幀都會想 play */
export const PLAY_RETRY_MS = 1000;
const rejectedAt = new WeakMap<HTMLVideoElement, number>();

/** play()，被拒後 PLAY_RETRY_MS 內不再試（每幀叫 play 每次都被拒，白白產生一堆 rejected promise） */
export function tryPlay(video: HTMLVideoElement, now = performance.now()) {
  const last = rejectedAt.get(video);
  if (last !== undefined && now - last < PLAY_RETRY_MS) return;
  video.play()?.catch?.(() => rejectedAt.set(video, performance.now()));
}

/**
 * 先 play 讓瀏覽器解碼第一格（iOS Safari 不播放就不解碼、loadeddata 不來），播起來後場景不要它播就停。
 * play() 被拒時什麼都不做：等第一次手勢（assets.ts unlockOnGesture）再試
 */
export function primeVideo(video: HTMLVideoElement) {
  video
    .play()
    ?.then?.(() => {
      if (!wantsPlay(video)) video.pause();
    })
    .catch?.(() => {});
}

/** 有過畫面（readyState ≥ 2）的影片；suspendVideo 丟掉緩衝時移除 */
const hadFrame = new WeakSet<HTMLVideoElement>();

/**
 * 能畫出畫面了：HAVE_CURRENT_DATA。只有 metadata（readyState 1）時 iOS 還沒解碼第一格，drawImage 是黑的或什麼都不畫。
 * 例外：已經有過畫面的影片 seek 中 readyState 會暫時掉到 1，但元素留著上一格、drawImage 照樣畫得出來，仍算能畫。
 * 不然 scrub 中的影片（標題粉末化、3-6v、4-x 推進）每次 seek 都被當成「沒畫面」：改畫 poster／墊底的靜態圖，
 * 標題還會跳出文字替代（1223 Pad 實測）
 */
export const videoDrawable = (video: HTMLVideoElement) => {
  if (video.readyState >= 2) {
    hadFrame.add(video);
    return true;
  }
  return video.seeking === true && hadFrame.has(video);
};

/**
 * 已呈現的影格數（requestVideoFrameCallback 的 presentedFrames）：needsDraw 用它判斷播放中的影片是不是真的換了一格
 * （24fps 影片在 60Hz 螢幕上，currentTime 每幀都變、畫面約 2.5 幀才換一次）。
 * 不支援 rVFC、或播放中超過 RVFC_STALE_MS 沒有回呼（瀏覽器沒在呈現這支影片）時回 undefined，呼叫端改用 currentTime
 */
const frames = new WeakMap<HTMLVideoElement, { n: number; at: number }>();
export const RVFC_STALE_MS = 250;
type Rvfc = (cb: (now: number, meta: { presentedFrames: number }) => void) => number;

export function trackPresentedFrames(video: HTMLVideoElement) {
  const rvfc = (video as unknown as { requestVideoFrameCallback?: Rvfc }).requestVideoFrameCallback;
  if (typeof rvfc !== 'function') return;
  const cb = (_now: number, meta: { presentedFrames: number }) => {
    frames.set(video, { n: meta.presentedFrames, at: performance.now() });
    rvfc.call(video, cb);
  };
  rvfc.call(video, cb);
}

export function presentedFrames(video: HTMLVideoElement, now = performance.now()): number | undefined {
  const f = frames.get(video);
  if (!f) return undefined;
  if (!video.paused && now - f.at > RVFC_STALE_MS) return undefined;
  return f.n;
}

/**
 * sequence 的指令：play 從頭播放；reset 暫停並回到第一格。兩者都把加速播（pushRate）的倍率還原成 1×。
 * loadVideo 預設 loop = true（給 loop 模式用），有 loop 的影片 ended 永遠是 false、播到底會跳回 0，
 * 所以 trigger 影片一拿到序列指令就把 loop 關掉，播完才會停在最後一格。
 */
export function applySequenceEvent(video: HTMLVideoElement, type: 'play' | 'reset') {
  video.loop = false;
  video.playbackRate = 1;
  setPlayIntent(video, type === 'play');
  if (!video.paused) video.pause();
  video.currentTime = 0;
  if (type === 'play') void video.play().catch(() => {});
}

/** duration 還不知道時（metadata 未到）時間保險用的片長 */
const FALLBACK_DURATION_S = 5;

/**
 * 原速播到底了。elapsedMs 是進區後經過的時間：play() 被瀏覽器拒絕或解碼卡住時影片會停在第 0 格，
 * 超過「片長 + 1 秒」就當播完，序列才不會永遠卡在 playing。
 * endAt（秒，見 PlaybackConfig trigger）：播到這裡就算播完，時間保險的片長也改用它（比片長短才算數）
 */
export function videoEnded(video: HTMLVideoElement, elapsedMs: number, endAt?: number): boolean {
  const duration = Number.isFinite(video.duration) ? video.duration : FALLBACK_DURATION_S;
  if (video.ended || (Number.isFinite(video.duration) && video.currentTime >= duration - 0.05)) return true;
  if (endAt !== undefined && video.currentTime >= endAt) return true;
  return elapsedMs > Math.min(duration, endAt ?? Infinity) * 1000 + 1000;
}
