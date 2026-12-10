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
