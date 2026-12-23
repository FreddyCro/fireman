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
    if (visible && !reduceMotion) {
      if (video.paused) void video.play().catch(() => {});
    } else if (!video.paused) video.pause();
    return;
  }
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
  video.pause();
  video.removeAttribute('src');
  video.load();
}

/**
 * sequence 的指令：play 從頭播放；reset 暫停並回到第一格。兩者都把加速播（pushRate）的倍率還原成 1×。
 * loadVideo 預設 loop = true（給 loop 模式用），有 loop 的影片 ended 永遠是 false、播到底會跳回 0，
 * 所以 trigger 影片一拿到序列指令就把 loop 關掉，播完才會停在最後一格。
 */
export function applySequenceEvent(video: HTMLVideoElement, type: 'play' | 'reset') {
  video.loop = false;
  video.playbackRate = 1;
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
