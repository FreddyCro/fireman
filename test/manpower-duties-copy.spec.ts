// 設計師回饋（12/24）：04「勤務繁雜 導入智慧系統有解？」內文刪掉「夜間競總巡邏」，中英文都刪
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const raw = (lang: string) => readFileSync(resolve(__dirname, `../app/locales/${lang}/section-manpower.json`), 'utf8');
const body = (lang: string): string[] => JSON.parse(raw(lang)).duties.body;

describe('04 勤務內文刪掉競總巡邏', () => {
  it('中文：防溺車巡直接接在冒號後面', () => {
    expect(body('zh').join('\n')).toContain('消防員若干日常勤務顯得更不合理，例如：防溺車巡、挨家挨戶宣導火災警報器等。');
    expect(raw('zh')).not.toContain('競總');
  });

  it('英文：vehicle patrols 直接接在 include 後面', () => {
    expect(body('en').join('\n')).toContain(
      'These include vehicle patrols to prevent drowning, and door-to-door visits to promote smoke alarms.',
    );
    expect(raw('en')).not.toMatch(/campaign headquarters|nighttime patrol/i);
  });
});
