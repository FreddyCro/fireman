// 04 小分隊日常插畫分鏡（app/utils/04.manpower/illustration.ts）
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CAMERAS,
  FULL,
  SQUAD_BEATS,
  SQUAD_PICS,
  SQUAD_TRACK_WEIGHT,
  beatAt,
  cameraTransform,
  squadPicSrc,
  squadStageTail,
} from '../app/utils/04.manpower/illustration';

const pub = (p: string) => resolve(__dirname, '../public', `.${p}`);
const lines = (lang: string) =>
  JSON.parse(readFileSync(resolve(__dirname, `../app/locales/${lang}/section-manpower.json`), 'utf8')).illustration
    .lines as string[];

describe('分鏡設定', () => {
  it('每段的說明句都存在（中英文）', () => {
    const max = Math.max(...SQUAD_BEATS.map((b) => b.text));
    expect(lines('zh').length).toBe(max + 1);
    expect(lines('en').length).toBe(max + 1);
  });

  it('說明句依序出現、不跳句', () => {
    SQUAD_BEATS.forEach((b, i) => {
      if (i > 0) expect(b.text - SQUAD_BEATS[i - 1]!.text).toBeLessThanOrEqual(1);
    });
  });

  it('每張圖都有 webp 與 jpg', () => {
    // 分鏡用到的圖（pic、loop、then）都要在 SQUAD_PICS 裡
    const used = SQUAD_BEATS.flatMap((b) => [b.pic, b.loop, b.then].filter(Boolean));
    for (const p of used) expect(SQUAD_PICS).toContain(p);
    for (const p of SQUAD_PICS) {
      expect(existsSync(pub(`${squadPicSrc(p)}.webp`)), p).toBe(true);
      expect(existsSync(pub(`${squadPicSrc(p)}.jpg`)), p).toBe(true);
    }
  });

  it('放大格倍率相同（約 1.733 倍）', () => {
    for (const c of Object.values(CAMERAS)) expect(1 / c.size).toBeCloseTo(1.7334, 3);
  });
});

describe('跑道長度', () => {
  // #140 使用者決定：7-x 閃爍格 1.5 → 1（120vh → 80vh），出現後少捲 40vh 就接到內文；前面各段位置不變
  it('最後一格（7-x 閃爍）權重 1', () => {
    expect(SQUAD_BEATS.at(-1)!.weight).toBe(1);
  });

  it('總長 9.5 格（2-1、4-1、5-2 各 1.5，其餘 1）', () => {
    expect(SQUAD_TRACK_WEIGHT).toBe(9.5);
    expect(SQUAD_BEATS.map((b) => b.weight)).toEqual([1, 1.5, 1, 1.5, 1, 1.5, 1, 1]);
  });
});

describe('beatAt：依 weight 分配跑道', () => {
  it('頭尾', () => {
    expect(beatAt(0)).toBe(0);
    expect(beatAt(1)).toBe(SQUAD_BEATS.length - 1);
  });

  it('段落邊界落在累計 weight', () => {
    let acc = 0;
    SQUAD_BEATS.forEach((b, i) => {
      expect(beatAt((acc + 0.001) / SQUAD_TRACK_WEIGHT)).toBe(i);
      acc += b.weight;
      expect(beatAt((acc - 0.001) / SQUAD_TRACK_WEIGHT)).toBe(i);
    });
  });
});

describe('cameraTransform', () => {
  it('原圖不變形', () => {
    expect(cameraTransform(FULL)).toBe('translate(0%, 0%) scale(1)');
  });

  it('可見範圍左上角移到框的左上', () => {
    const c = { x: 0.25, y: 0.5, size: 0.5 };
    // 放大 2 倍後，原圖 (0.25, 0.5) 位於疊層的 (50%, 100%)，要往回移
    expect(cameraTransform(c)).toBe('translate(-50%, -100%) scale(2)');
  });
});

// #140「示意圖滑完，下方內文要跟上去，距離下方文字 80px」：舞台 100svh、內容垂直置中，插畫框下方留著半個空白，
// 跑道用負的 margin-bottom 吃掉這段空白（與下一個區塊的 margin-top 80 合併），pin 放開時內文剛好在插畫下方 80
describe('squadStageTail：舞台底部、插畫框下方的空白', () => {
  it('置中時＝舞台高 − 框底', () => {
    // pc 1440×900 中文：框頂 148、寬 660 → 框底 808，下方空白 92
    expect(squadStageTail(900, 808)).toBe(92);
  });

  it('保留小數（取整會讓間距差 1px）', () => {
    expect(squadStageTail(812, 605.6)).toBeCloseTo(206.4, 5);
  });

  it('內容超出舞台時不往下推（0）', () => {
    expect(squadStageTail(640, 700)).toBe(0);
  });
});

describe('內文跟上插畫（ManpowerIllustration）', () => {
  const read = (f: string) =>
    readFileSync(resolve(__dirname, `../app/components/04.manpower/ManpowerIllustration.${f}`), 'utf8');
  const scss = read('scss');
  const vue = read('vue');
  const root = scss.slice(scss.indexOf('.mp-illustration {'), scss.indexOf('&__stage'));

  it('跑道 margin-bottom 吃掉插畫框下方的空白', () => {
    expect(root).toMatch(/margin-bottom:\s*calc\(-1 \* var\(--mp-illus-tail, 0px\)\)/);
  });

  it('元件量測後寫入 --mp-illus-tail', () => {
    expect(vue).toMatch(/squadStageTail\(/);
    expect(vue).toMatch(/setProperty\('--mp-illus-tail'/);
  });

  it('量測用的 template ref 不與 props.lines 同名（同名會蓋掉 v-for 的說明文字）', () => {
    expect(vue).not.toMatch(/const lines = ref/);
    expect(vue).not.toMatch(/ref="lines"/);
  });

  it('舞台不擋住疊上來的內文（點擊、選字）', () => {
    const stage = scss.slice(scss.indexOf('&__stage {'), scss.indexOf('&__lines {'));
    expect(stage).toMatch(/pointer-events:\s*none/);
  });
});
