// 把專案既有的 ScrollTrigger（唯一 scroll listener）與 gsap.ticker（唯一 rAF）接到 PaperScene。
// 進度用 lerp 平滑（紐時做法），舞台不在畫面上就不繪製。
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Ref } from 'vue';
import { loadFrames, loadingGate, loadStrip, loadVideo } from '~/utils/paper-scroll/assets';
import { PaperScene, type LoadedStrip, type ModeOverride } from '~/utils/paper-scroll/scene';
import type { SequenceState } from '~/utils/paper-scroll/sequence';
import type { SceneConfig, SpriteConfig } from '~/utils/paper-scroll/types';
import { supportsWebp, webpOf } from '~/utils/webp';
import { releaseVideo } from '~/utils/paper-scroll/video';
import { canvasDpr, fitCanvas, visibleDesignRect, watchViewport, type ViewportInfo } from '~/utils/paper-scroll/viewport';
import { whenNear } from '~/utils/whenNear';

export interface UsePaperSceneOptions {
  track: Ref<HTMLElement | null>;
  stage: Ref<HTMLElement | null>;
  canvas: Ref<HTMLCanvasElement | null>;
  scene: SceneConfig;
  assetUrl: (path: string) => string;
  /** 跑道接近畫面（前 LAZY_MARGIN）才開始載素材；給頁面中段、素材很大的場景用 */
  lazy?: boolean;
  /**
   * 開場 Loading 要等的素材（priority、gate 的圖；都沒有時是不延後載入的圖，見 loadingGate）每載完一個（成功或失敗）
   * 回報一次 done／total，一開始先回報 0／total。影片不算：背景載，沒到時畫 poster。給開場 Loading 用（見 composables/useLoading.ts）
   */
  onLoadProgress?: (done: number, total: number) => void;
}


/** priority 以外的素材同時最多載幾個 */
const MAX_PARALLEL = 4;

/**
 * 離開跑道幾個畫面以外就暫時釋放影片（PaperScene.suspendVideos），回到這個距離內再載回。
 * hero 的影片 5 支、preload=auto，讀者讀到後面的段落時還常駐在記憶體、繼續緩衝
 */
export const VIDEO_SUSPEND_SCREENS = 2;

/**
 * 依序處理 items，最多 limit 個同時進行；回傳所有工作的結果（任一失敗就 reject，同 Promise.all）。
 * stop() 為真時不再開始新的工作（元件卸載）。
 */
async function runQueue<T>(items: T[], limit: number, run: (item: T) => Promise<void>, stop: () => boolean) {
  const started: Promise<void>[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length && !stop()) {
      const job = run(items[next++]!);
      started.push(job);
      await job.catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  await Promise.all(started);
}

/** 平滑時間常數（ms）：越小追得越快 */
const SMOOTH_TAU = 80;

export function usePaperScene(opts: UsePaperSceneOptions) {
  const target = ref(0);
  const progress = ref(0);
  const fps = ref(0);
  const ready = ref(false);
  const viewport = ref<ViewportInfo | null>(null);
  /** 設計畫布在舞台上看得到的範圍（CSS px） */
  const designRect = ref<{ x: number; y: number; w: number; h: number } | null>(null);
  const elements = ref<{ id: string; mode: string; frame: number }[]>([]);
  const showClips = ref(false);
  /** 影片序列狀態（場景沒有 sequence 時停在初始值）；給頁面決定文字何時出現 */
  const sequence = ref<SequenceState | null>(null);
  /** 看得到、但畫不出來的影片元素 id（逗號串起來，見 PaperScene.missingVideos）；頁面放替代內容用 */
  const missing = ref('');

  let scene: PaperScene | null = null;
  let trigger: ScrollTrigger | null = null;
  let io: IntersectionObserver | null = null;
  let farTrigger: ScrollTrigger | null = null;
  /** 離跑道超過 VIDEO_SUSPEND_SCREENS 個畫面（影片已暫時釋放） */
  let far = false;
  let stopWatch: (() => void) | null = null;
  const stopDeferred: (() => void)[] = [];
  let visible = false;
  let disposed = false;
  let fpsAcc = 0;
  let fpsCount = 0;

  const setOverride = (mode: ModeOverride) => {
    if (scene) scene.override = mode;
  };

  const tick = (_time: number, dtMs: number) => {
    const canvas = opts.canvas.value;
    const stage = opts.stage.value;
    const track = opts.track.value;
    if (!scene || !visible || !canvas || !stage || !track) return;

    const k = 1 - Math.exp(-dtMs / SMOOTH_TAU);
    const diff = target.value - progress.value;
    progress.value = Math.abs(diff) < 1e-4 ? target.value : progress.value + diff * k;

    const distance = Math.max(1, track.offsetHeight - stage.offsetHeight);
    scene.update({ progress: progress.value, scrollPx: progress.value * distance, dtMs, nowMs: performance.now() });
    // 狀態物件只在區或子狀態改變時換新，比對 identity 就不會每幀觸發重繪
    if (scene.sequence !== sequence.value) sequence.value = scene.sequence;
    const m = scene.missingVideos();
    if (m !== missing.value) missing.value = m;
    // 畫面跟上一幀一樣（停著不捲、time 模式還沒換格、影片沒在播）就不重畫
    const size = { w: stage.clientWidth, h: stage.clientHeight };
    const ctx = canvas.getContext('2d');
    if (ctx && scene.needsDraw(size, showClips.value)) scene.draw(ctx, size, { clips: showClips.value });

    fpsAcc += dtMs;
    fpsCount++;
    if (fpsAcc >= 500) {
      fps.value = Math.round((fpsCount * 1000) / fpsAcc);
      fpsAcc = 0;
      fpsCount = 0;
      elements.value = scene.snapshot();
    }
  };

  onMounted(async () => {
    const track = opts.track.value;
    const stage = opts.stage.value;
    const canvas = opts.canvas.value;
    if (!track || !stage || !canvas) return;
    if (opts.lazy) await whenNear(track);
    if (disposed) return;

    // 場景設定寫的是 fallback 檔名（jpg / png）；支援 webp 就換成同名 .webp（見 utils/webp.ts）
    const webp = await supportsWebp();
    if (disposed) return;
    const toUrl = (path: string) => opts.assetUrl(webp ? webpOf(path) : path);

    // 載入順序（設計師回饋：第一次進站要載很久）：
    // 1. 先只載 priority 素材（首屏），讓它獨占頻寬，載完就開始畫；
    // 2. 其餘素材等 priority 載完才開始，依場景設定的順序（≈ 時間軸順序）、最多 MAX_PARALLEL 個同時載，
    //    讀者最先捲到的先到。載到才補進 strips（場景與這裡共用同一個 Map）。
    // 場景沒有 priority 時維持舊行為：全部載完才開始畫（仍照順序、限同時數）。
    const strips = new Map<string, LoadedStrip>();
    const sprites = [...new Map(opts.scene.elements.map((e) => [e.sprite.src, e.sprite])).values()];
    // 排隊中的也算 pending：場景靠它判斷「還在載」，不然影片序列會把還沒輪到的當成載入失敗跳過
    const pending = new Set(sprites.map((s) => s.src));
    // 開場 Loading 的進度：只算首屏的圖（loadingGate），成功、失敗都算載完一個。
    // 影片不等（以前等全部首段素材、含 4 支影片，影片被 iOS 擋住時 Loading 卡到 20 秒保險絲）
    const gate = loadingGate(sprites);
    let gateDone = 0;
    opts.onLoadProgress?.(0, gate.size);
    // 影片的 poster（SpriteConfig.poster）：輪到影片時一起開始載，同一張圖只載一次；載到才放進 posters
    const posters = new Map<string, LoadedStrip>();
    const posterLoads = new Map<string, Promise<LoadedStrip>>();
    const loadPoster = (s: SpriteConfig) => {
      const url = toUrl(s.poster!.src);
      let job = posterLoads.get(url);
      if (!job) posterLoads.set(url, (job = loadStrip(url, 1, 1)));
      job.then((p) => !disposed && posters.set(s.src, p)).catch((e) => console.warn(`[paper-scene] 無法載入 poster ${url}`, e));
    };
    const loadOne = async (s: SpriteConfig) => {
      const url = toUrl(s.src);
      try {
        if (s.kind === 'video' && s.poster) loadPoster(s);
        const strip = s.srcs
          ? await loadFrames(s.srcs.map(toUrl), s.cellW, s.priority)
          : s.kind === 'video'
            ? await loadVideo(url, s.cellW)
            : await loadStrip(url, s.cellW, s.frames, s.priority);
        // 已卸載才載到的影片要釋放，免得在背景播、繼續緩衝
        if (disposed) {
          if (strip.video) releaseVideo(strip.video);
        } else {
          strips.set(s.src, strip);
          // 讀者已經離很遠才載到的影片：一樣先釋放，回來時再載
          if (far && strip.video) scene?.suspendVideos();
        }
      } catch (e) {
        // 背景載入的失敗不會被 await 到：記下來就好（那個元素不畫，序列把它當播完）
        console.warn(`[paper-scene] 無法載入 ${s.src}`, e);
        throw e;
      } finally {
        pending.delete(s.src);
        scene?.pending.delete(s.src);
        if (gate.has(s.src) && !disposed) opts.onLoadProgress?.(++gateDone, gate.size);
      }
    };
    const first = sprites.filter((s) => s.priority).map(loadOne);
    const deferred = sprites.filter((s) => !s.priority && s.loadFrom !== undefined);
    const rest = Promise.allSettled(first).then(() =>
      runQueue(
        sprites.filter((s) => !s.priority && s.loadFrom === undefined),
        MAX_PARALLEL,
        loadOne,
        () => disposed,
      ),
    );
    rest.catch(() => {});
    await (first.length ? Promise.all(first) : rest);
    // 載入期間元件可能已卸載（快速返回）：此時 onBeforeUnmount 已跑過，不能再掛任何東西
    if (disposed) {
      for (const s of strips.values()) if (s.video) releaseVideo(s.video);
      return;
    }

    scene = new PaperScene(opts.scene, strips, posters);
    for (const src of pending) scene.pending.add(src);
    scene.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    stopWatch = watchViewport((vp) => {
      viewport.value = vp;
      const stageSize = { w: vp.width, h: vp.stageHeight };
      if (scene) designRect.value = visibleDesignRect(scene.transform(stageSize), opts.scene.design, stageSize);
      // canvas 在固定 100lvh 的 sticky 舞台裡，尺寸不影響跑道版面，不必 ScrollTrigger.refresh
      // （跑道高度變了由 stable-vh plugin 統一 refresh）；重設尺寸會清空畫布，下一幀要重畫
      // 低階裝置 canvas dpr 上限 1.5（見 canvasDpr）；只影響 canvas，viewport 的 dpr 照實際
      const nav = navigator as Navigator & { deviceMemory?: number };
      if (fitCanvas(canvas, { ...vp, dpr: canvasDpr(vp.dpr, nav) })) scene?.invalidate();
    });

    trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top top',
      // 與 sticky 實際可黏住的距離一致（舞台高度是 lvh，不用 ScrollTrigger 自己量的 innerHeight）
      end: () => `+=${Math.max(1, track.offsetHeight - stage.offsetHeight)}`,
      onUpdate: (self) => {
        target.value = self.progress;
      },
    });
    target.value = trigger.progress;
    progress.value = target.value;

    // 延後載入（SpriteConfig.loadFrom）：捲到該進度才開始；重新整理時已經捲過頭就直接載
    for (const s of deferred) {
      const from = s.loadFrom!;
      const start = () => void loadOne(s).catch(() => {});
      if (target.value >= from) start();
      else {
        const stop = watch(target, (p) => {
          if (p < from) return;
          stop();
          start();
        });
        stopDeferred.push(stop);
      }
    }

    io = new IntersectionObserver(
      ([entry]) => {
        visible = !!entry?.isIntersecting;
        // 看不到之後 tick 不再跑，loop 影片要在這裡停（回到畫面由 syncVideo 照常 play）
        if (!visible) scene?.pauseLoops();
      },
      { rootMargin: '100px 0px' },
    );
    io.observe(stage);

    // 離跑道超過 VIDEO_SUSPEND_SCREENS 個畫面就釋放影片（停播、丟掉緩衝），回到這個距離內再載回；
    // 回來時影片要重新載入（正式站影片 no-store，不會從快取拿），所以提前 2 個畫面載，沒到之前畫 poster／墊底的靜態圖。
    // 插畫的 ImageBitmap 不釋放：重新 decode 一張 2000px 圖要幾十 ms，從選單跳回 hero 時會黑一下（見 architecture/2026-12-23-hero-video-loading-design.md）
    // 用 ScrollTrigger 而不是 IntersectionObserver：IO 的 rootMargin 在 iframe 裡（內嵌、同源 iframe 測試）會被 iframe 邊界裁掉、等於沒有
    const setFar = (next: boolean) => {
      if (next === far) return;
      far = next;
      if (far) scene?.suspendVideos();
      else scene?.resumeVideos();
    };
    const margin = () => window.innerHeight * VIDEO_SUSPEND_SCREENS;
    farTrigger = ScrollTrigger.create({
      trigger: track,
      start: () => `top bottom+=${margin()}`,
      end: () => `bottom top-=${margin()}`,
      onToggle: (self) => setFar(!self.isActive),
    });
    setFar(!farTrigger.isActive);

    gsap.ticker.add(tick);
    ready.value = true;
  });

  onBeforeUnmount(() => {
    disposed = true;
    gsap.ticker.remove(tick);
    trigger?.kill();
    io?.disconnect();
    farTrigger?.kill();
    stopWatch?.();
    for (const stop of stopDeferred) stop();
    scene?.dispose();
  });

  return { target, progress, fps, ready, viewport, designRect, elements, showClips, sequence, missing, setOverride };
}
