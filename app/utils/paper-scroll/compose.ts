// 單一元素的離屏合成：逐格交叉淡化（見 frame.ts scrollBlend）與邊緣遮罩（見 edge-mask.ts）共用一張暫存 canvas。
//
// 交叉淡化用 'lighter'（premultiplied 顏色相加）把兩格依權重 (1 − mix, mix) 疊在透明的暫存 canvas 上，
// 結果正好是兩格的線性內插：不透明 JPG 不會在中段變暗，透明 PNG 也不會殘留前一格的完整身影。
// 再視需要 destination-in 乘上遮罩，最後以元素的 opacity 畫回主畫布。
import { edgeMaskAlpha, type EdgeMaskConfig } from './edge-mask';

export interface ComposeLayer {
  source: CanvasImageSource;
  /** 來源矩形（裝置像素） */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** 權重 0～1，各層加總應為 1 */
  weight: number;
}

const MAX_SIDE = 4096;
const CACHE_LIMIT = 8;

/** 暫存 canvas 與遮罩快取；每個場景一個 */
export class Composer {
  private buffer: HTMLCanvasElement | null = null;
  private masks = new Map<string, HTMLCanvasElement>();

  private mask(w: number, h: number, m: EdgeMaskConfig): HTMLCanvasElement {
    const key = `${w}x${h}|${JSON.stringify(m)}`;
    const hit = this.masks.get(key);
    if (hit) {
      // 移到最後＝最近用過
      this.masks.delete(key);
      this.masks.set(key, hit);
      return hit;
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const alpha = edgeMaskAlpha(w, h, m);
    for (let i = 0; i < alpha.length; i++) img.data[i * 4 + 3] = alpha[i]!;
    ctx.putImageData(img, 0, 0);
    this.masks.set(key, c);
    if (this.masks.size > CACHE_LIMIT) this.masks.delete(this.masks.keys().next().value!);
    return c;
  }

  /** 有 key 的元素各自一張暫存 canvas，連同上次合成的參數；參數沒變就直接沿用（見 draw 的 key） */
  private cached = new Map<string, { buf: HTMLCanvasElement; sig: unknown[] }>();
  private used = new Set<string>();

  /**
   * 把 layers 合成後畫到目前座標系的 (dx, dy, dw, dh)，globalAlpha 沿用呼叫端設定（元素的 opacity）。
   * 暫存解析度依目前的變換換算成裝置像素，縮放後不會糊。
   * key：元素 id。來源都是靜態圖（不是影片）時才給：合成結果依 (來源、權重、尺寸、遮罩) 快取，
   * time 模式一秒只換幾格，其餘幀不必重新合成；每幀結束呼叫 sweep() 釋放這一幀沒畫到的元素。
   */
  draw(
    ctx: CanvasRenderingContext2D,
    layers: ComposeLayer[],
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    mask?: EdgeMaskConfig,
    key?: string,
  ) {
    const t = ctx.getTransform();
    const k = Math.hypot(t.a, t.b);
    const w = Math.max(1, Math.min(MAX_SIDE, Math.round(dw * k)));
    const h = Math.max(1, Math.min(MAX_SIDE, Math.round(dh * k)));
    let buf: HTMLCanvasElement;
    if (key !== undefined) {
      this.used.add(key);
      let entry = this.cached.get(key);
      if (!entry) this.cached.set(key, (entry = { buf: document.createElement('canvas'), sig: [] }));
      buf = entry.buf;
      if (sameSig(entry.sig, w, h, mask, layers)) {
        ctx.drawImage(buf, 0, 0, w, h, dx, dy, dw, dh);
        return;
      }
      writeSig(entry.sig, w, h, mask, layers);
    } else {
      buf = this.buffer ??= document.createElement('canvas');
    }
    if (buf.width !== w || buf.height !== h) {
      buf.width = w;
      buf.height = h;
    } else {
      buf.getContext('2d')!.clearRect(0, 0, w, h);
    }
    const b = buf.getContext('2d')!;
    b.globalCompositeOperation = 'lighter';
    for (const l of layers) {
      if (l.weight <= 0) continue;
      b.globalAlpha = l.weight;
      b.drawImage(l.source, l.sx, l.sy, l.sw, l.sh, 0, 0, w, h);
    }
    b.globalAlpha = 1;
    if (mask) {
      b.globalCompositeOperation = 'destination-in';
      b.drawImage(this.mask(w, h, mask), 0, 0);
    }
    b.globalCompositeOperation = 'source-over';
    ctx.drawImage(buf, 0, 0, w, h, dx, dy, dw, dh);
  }

  /** 每幀畫完呼叫：這一幀沒用到的快取 canvas 釋放掉（寬高設 0 讓瀏覽器回收記憶體） */
  sweep() {
    for (const [key, entry] of this.cached) {
      if (this.used.has(key)) continue;
      entry.buf.width = entry.buf.height = 0;
      this.cached.delete(key);
    }
    this.used.clear();
  }
}

/** 合成參數攤平成一列：[w, h, mask, 每層的 source, sx, sy, sw, sh, weight…]；mask 是設定物件，比 identity 就好 */
const SIG_FIELDS = ['source', 'sx', 'sy', 'sw', 'sh', 'weight'] as const;

function sameSig(sig: unknown[], w: number, h: number, mask: EdgeMaskConfig | undefined, layers: ComposeLayer[]) {
  if (sig.length !== 3 + layers.length * SIG_FIELDS.length) return false;
  if (sig[0] !== w || sig[1] !== h || sig[2] !== mask) return false;
  let i = 3;
  for (const l of layers) for (const f of SIG_FIELDS) if (sig[i++] !== l[f]) return false;
  return true;
}

function writeSig(sig: unknown[], w: number, h: number, mask: EdgeMaskConfig | undefined, layers: ComposeLayer[]) {
  sig.length = 0;
  sig.push(w, h, mask);
  for (const l of layers) for (const f of SIG_FIELDS) sig.push(l[f]);
}
