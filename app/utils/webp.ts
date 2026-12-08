// webp 與 fallback（設計見 architecture/2026-12-08-image-optimization-design.md）。
//
// scripts/assets/optimize.mjs 為 public/img 底下每張點陣圖都輸出兩份：<name>.webp 與 fallback（.jpg / .png）。
// 程式裡的路徑一律寫 fallback 的檔名，webp 路徑用 webpOf() 推：
//   ・<img>：用 ui/UImg.vue（<picture> + webp <source>），瀏覽器自己挑，不需要偵測。
//   ・canvas（hero、超哥的 paper-scroll 場景）：<picture> 用不上，載圖前 await supportsWebp() 再決定。

const RASTER = /\.(jpe?g|png)$/i;

/** /img/ 底下的 jpg / png → 同名 .webp；其他路徑（svg、mp4、外部網址）原樣回傳 */
export function webpOf(path: string): string {
  return path.startsWith('/img/') && RASTER.test(path) ? path.replace(RASTER, '.webp') : path;
}

// 1×1、有損＋透明的 webp（hero、超哥都有透明圖，只支援無損的舊瀏覽器要當成不支援）
const PROBE =
  'data:image/webp;base64,UklGRkoAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAwAAAARBxAR/Q9ERP8DAABWUDggGAAAABQBAJ0BKgEAAQAAAP4AAA3AAP7mtQAAAA==';

let probe: Promise<boolean> | null = null;

/**
 * 瀏覽器能不能解 webp（含透明）。只測一次。
 * 用解碼測，不用 canvas.toDataURL('image/webp')：Safari 能解但不能編 webp，會誤判成不支援。
 */
export function supportsWebp(): Promise<boolean> {
  if (import.meta.server) return Promise.resolve(true);
  probe ??= new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.width === 1 && img.height === 1);
    img.onerror = () => resolve(false);
    img.src = PROBE;
  });
  return probe;
}
