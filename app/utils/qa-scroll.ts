// 中英文切換（整頁換頁）後回到同一個位置，不跳回頁首。所有讀者預設啟用（原本只在 ?qa 設計師檢查模式，1222 改成預設）；
// 檔名與 Qa 前綴是當時留下的名字。
//
// 中英文頁面總高度不同（英文字比較長），不能記像素。改記「捲動位置落在哪個版面區塊」：
// 從 <body> 往下，每層找包住參考線（視窗頂端）的子元素，記下它在父層的第幾個與標籤＋第一個 class，
// 一路往下到最深一層，再記參考線在最深那層的百分比。中英文是同一套元件，DOM 結構相同，換頁後照路徑逐層對回去。
// - 捲動動畫的跑道（hero、超哥故事、圖表）高度用 vh 寫死、中英文一樣，百分比還原幾乎是同一格畫面；
//   一般文字段落會落在同一段，誤差是英文較長造成的段內位移。
// - sticky／fixed 元素（跑道裡的舞台、header）跟著視窗走，位置不代表捲動進度：不往裡面鑽，停在外層跑道算百分比。
// - 只比標籤＋第一個 class：捲動中會動態加上狀態 class（--active 之類），整串比會對不上。
//
// - 一律用視窗座標（getBoundingClientRect 的 top）、參考線是視窗頂端 0：漢堡選單打開時會鎖住頁面捲動，
//   scrollY 變成 0、文件座標整個跑掉，但各區塊相對視窗的位置不變。
//
// 演算法只吃 QaBox（座標系由呼叫端決定），測試不需要 DOM；DOM 版（domBox）只沿著路徑往下量，不量整棵樹。

export const QA_STORAGE_KEY = 'fireman:qa-scroll';

/** 版面區塊：top 與參考線同一個座標系（DOM 版是視窗座標）；skip＝sticky／fixed，不當作包住參考線 */
export interface QaBox {
  top: number;
  height: number;
  key: string;
  skip?: boolean;
  children: () => QaBox[];
}

export interface QaStep {
  index: number;
  key: string;
}

export interface QaAnchor {
  path: QaStep[];
  /** 參考線在最深那層的位置（0～1） */
  ratio: number;
}

/** 最多往下幾層：夠分到段落、跑道，又不會一路鑽到行內元素 */
export const QA_MAX_DEPTH = 10;

const contains = (b: QaBox, y: number) => !b.skip && b.height > 0 && y >= b.top && y < b.top + b.height;

/** index 只數非 skip 的子區塊：fixed／sticky 本來就不會進路徑，
 *  也不能讓它們影響兄弟的 index（開場 Loading 遮罩換頁後還在、點切換時已移除，數進去整條路徑就錯位） */
const flowChildren = (b: QaBox) => b.children().filter((c) => !c.skip);

/** 參考線 y → 錨點 */
export function captureAnchor(root: QaBox, y: number): QaAnchor {
  const path: QaStep[] = [];
  let box = root;
  for (let depth = 0; depth < QA_MAX_DEPTH; depth++) {
    const children = flowChildren(box);
    const index = children.findIndex((c) => contains(c, y));
    if (index < 0) break;
    box = children[index]!;
    path.push({ index, key: box.key });
  }
  const ratio = box.height > 0 ? Math.min(Math.max((y - box.top) / box.height, 0), 1) : 0;
  return { path, ratio };
}

/** 錨點 → 參考線應該在的位置（與 root 同座標系；DOM 版要再加上 scrollY 才是捲動位置）。
 *  路徑對不上（結構不同）就停在最後一層對得上的區塊，取該區塊的頂端 */
export function resolveAnchor(root: QaBox, anchor: QaAnchor): number {
  let box = root;
  for (const step of anchor.path) {
    const next = flowChildren(box)[step.index];
    if (!next || next.key !== step.key) return box.top;
    box = next;
  }
  return box.top + anchor.ratio * box.height;
}

/** 標籤＋第一個 class */
export function keyOf(tag: string, className: string): string {
  const first = className.trim().split(/\s+/)[0];
  return first ? `${tag.toLowerCase()}.${first}` : tag.toLowerCase();
}

const isAnchor = (a: unknown): a is QaAnchor =>
  !!a && Array.isArray((a as QaAnchor).path) && typeof (a as QaAnchor).ratio === 'number';

/** sessionStorage 讀出的錨點；格式不對就當作沒有 */
export function parseAnchor(raw: string | null): QaAnchor | null {
  if (!raw) return null;
  try {
    const a: unknown = JSON.parse(raw);
    return isAnchor(a) ? a : null;
  } catch {
    return null;
  }
}

// ── 重新整理還原位置 ──
// 瀏覽器只還原像素位置，但重新整理後的版面和離開時不同：上方延後 hydrate 的段落還沒套用 mounted 的調整（Safari 沒有
// 捲動錨定，hydrate 時整頁被推）、案例區 active 放大長高的素材重新整理後又收回去。實測落點偏 58～550 px。
// 改成離開時（pagehide）記下錨點，重新整理、上一頁／下一頁回到同一頁時照錨點對回去（plugins/qa-scroll.client.ts）。
export const RELOAD_STORAGE_KEY = 'fireman:reload-scroll';

/** pagehide 存的內容：錨點＋當時的 pathname（只還原到同一頁） */
export interface SavedScroll {
  path: string;
  anchor: QaAnchor;
}

/** 這次載入要不要照存下來的錨點還原：只有 reload、back_forward 且是同一頁 */
export function reloadAnchor(raw: string | null, path: string, navType: string | undefined): QaAnchor | null {
  if (navType !== 'reload' && navType !== 'back_forward') return null;
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<SavedScroll> | null;
    return saved?.path === path && isAnchor(saved.anchor) ? saved.anchor : null;
  } catch {
    return null;
  }
}

/** 錨點落在哪個 section：路徑上的 section.sec-<id>（section 的 class 與 id 同名，見 CLAUDE.md 元件目錄） */
export function sectionOfAnchor(anchor: QaAnchor): string | undefined {
  const prefix = 'section.sec-';
  return anchor.path.find((s) => s.key.startsWith(prefix))?.key.slice(prefix.length);
}

/**
 * 跳到元素時的捲動位置（漢堡選單章節、帶 hash 進站共用）。
 * pin 大標開場是透明的：data-anchor-at（跑道進度）指到大標完整顯示的位置；pin 的捲動距離 = 跑道高 − 視窗高。
 * 沒有 data-anchor-at 的元素（例如 section）就是元素頂端，跟瀏覽器原生的 hash 捲動一樣。
 */
export function anchorScrollTop(el: HTMLElement): number {
  const at = Number(el.dataset.anchorAt ?? 0);
  const offset = at * Math.max(0, el.offsetHeight - window.innerHeight);
  return el.getBoundingClientRect().top + window.scrollY + offset;
}

/** DOM 元素 → QaBox（視窗座標，子節點用到才量） */
export function domBox(el: Element): QaBox {
  const r = el.getBoundingClientRect();
  const pos = getComputedStyle(el).position;
  return {
    top: r.top,
    height: r.height,
    key: keyOf(el.tagName, typeof el.className === 'string' ? el.className : ''),
    skip: pos === 'sticky' || pos === 'fixed',
    children: () => [...el.children].map(domBox),
  };
}
