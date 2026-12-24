import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHOTOS } from '../app/utils/05.ending/collage';

// 設計師回饋（12/24）「圖集中英文版全載具：除了第一張大火照片，其他照片的滾動縮放全部刪除」
describe('結尾圖集的滾動縮放', () => {
  const vue = readFileSync(resolve(__dirname, '../app/components/05.ending/Ending.vue'), 'utf8');

  it('其他照片沒有縮放', () => {
    for (const p of PHOTOS) expect(p).not.toHaveProperty('zoom');
    expect(vue).not.toMatch(/data-zoom/);
  });

  it('第一張大火照片保留縮放', () => {
    expect(vue).toMatch(/heroImg\.value,\s*\{ scale: 1\.25 \},\s*\{ scale: 1, ease: 'none'/);
  });
});
