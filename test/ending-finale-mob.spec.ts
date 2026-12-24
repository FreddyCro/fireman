import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// 設計師回饋（12/24）「最後圖集的手機版定位不要留下方黑色塊」（中英文）：
// 原本最後一張照片停在畫面正中央，直長的手機畫面下方會露出一塊黑。
// mob 改成照片（含圖說）貼齊畫面底部才定住；pad、pc 維持照片中心對畫面中線。
describe('結尾拼貼定住的位置', () => {
  const scss = readFileSync(resolve(__dirname, '../app/components/05.ending/Ending.scss'), 'utf8');
  const vue = readFileSync(resolve(__dirname, '../app/components/05.ending/Ending.vue'), 'utf8');
  const block = (sel: string) => {
    const start = scss.search(new RegExp(`^  &__${sel} \\{`, 'm'));
    expect(start).toBeGreaterThan(-1);
    return scss.slice(start, start + scss.slice(start).search(/^ {2}\}/m)).replace(/\r/g, '');
  };

  it('mob：拼貼底（含圖說）貼齊畫面底；pad 以上：照片中心對中線', () => {
    const [mob, tablet] = block('collage').split("@include rwd-min('tablet')");
    expect(mob).toMatch(/top:\s*calc\(100vh - var\(--stick-h\)\);/);
    expect(mob).not.toMatch(/--gear-c/);
    expect(tablet).toMatch(/top:\s*calc\(50svh - var\(--gear-c\)\);/);
  });

  it('mob：導購仍在畫面中央（不跟著照片往下）', () => {
    const [mob, tablet] = block('support').split("@include rwd-min('tablet')");
    expect(mob).toMatch(/top:\s*calc\(var\(--stick-h\) - 100vh \+ 50svh\);/);
    expect(tablet).toMatch(/top:\s*var\(--support-top-pad\);/);
  });

  // 設計師回饋（12/24）：最後一張的圖說下方留 8px，照片之間的間距不變；英文沒有圖說就沒有留白
  it('定住的高度含最後一張的圖說和它下方的留白', () => {
    expect(vue).toContain('caption ? caption.offsetHeight + CAPTION.mobBelow : 0');
  });

  it('捲動區間照 CSS 實際定住的位置算，不寫死畫面中線', () => {
    expect(vue).toMatch(/--stick-h/);
    expect(vue).toMatch(/start: \(\) => `top \$\{stickTop\}px`/);
    expect(vue).toMatch(/end: \(\) => `bottom \$\{stickTop \+ collageH\}px`/);
  });
});
