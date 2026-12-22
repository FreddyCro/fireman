// #131、#132 動態圖表的數字寫法：中英文都加千分位逗號；增減寫成「增加／減少」「Up／Down」，數字取絕對值
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCountFormat, formatDiff } from '../app/utils/chart-format';

const load = (lang: string, file: string) =>
  JSON.parse(readFileSync(resolve(__dirname, '../app/locales', lang, file), 'utf8'));

describe('chart-format', () => {
  it.each(['zh', 'en'])('%s：數字一律千分位', (lang) => {
    const fmt = createCountFormat(lang);
    expect(fmt(35085)).toBe('35,085');
    expect(fmt(14234)).toBe('14,234');
    expect(fmt(1280)).toBe('1,280');
    expect(fmt(724)).toBe('724');
    expect(fmt(17)).toBe('17');
  });

  it('增減：正數用 up、負數用 down，數字取絕對值並千分位', () => {
    const fmt = createCountFormat('zh');
    const tpl = { up: '（增加{d}）', down: '（減少{d}）' };
    expect(formatDiff(-20851, tpl, fmt)).toBe('（減少20,851）');
    expect(formatDiff(10, tpl, fmt)).toBe('（增加10）');
  });

  it('02 圖表的增減文案照設計稿：中文（增加10）（減少20,851）、英文 (Up 10) (Down 20,851)', () => {
    const zh = load('zh', 'section-no-trapped.json').fireChart.diff;
    const en = load('en', 'section-no-trapped.json').fireChart.diff;
    expect(formatDiff(10, zh, createCountFormat('zh'))).toBe('（增加10）');
    expect(formatDiff(-20851, zh, createCountFormat('zh'))).toBe('（減少20,851）');
    expect(formatDiff(10, en, createCountFormat('en'))).toBe('(Up 10)');
    expect(formatDiff(-20851, en, createCountFormat('en'))).toBe('(Down 20,851)');
  });

  it('04 圖表日本 vs 台灣的 +77% 改成「增加77%」「Up 77%」', () => {
    const zh = load('zh', 'section-manpower.json').staffing.chart.diff;
    const en = load('en', 'section-manpower.json').staffing.chart.diff;
    expect(formatDiff(77, zh, createCountFormat('zh'))).toBe('增加77%');
    expect(formatDiff(77, en, createCountFormat('en'))).toBe('Up 77%');
  });

  it('03 圖表的增減文案同 02：英文稿 (Up 1,390)', () => {
    const zh = load('zh', 'section-violation.json').chart.diff;
    const en = load('en', 'section-violation.json').chart.diff;
    expect(formatDiff(1390, en, createCountFormat('en'))).toBe('(Up 1,390)');
    expect(formatDiff(1863, zh, createCountFormat('zh'))).toBe('（增加1,863）');
  });

  it('03 英文圖例與點陣下方的類別同字（設計稿 Factories Fires／Warehouses Fires）', () => {
    const en = load('en', 'section-violation.json').chart;
    expect(en.factory.legend).toBe('Factories Fires');
    expect(en.warehouse.legend).toBe('Warehouses Fires');
    expect(en.factory.label).toBe(en.factory.legend);
    expect(en.warehouse.label).toBe(en.warehouse.legend);
  });
});
