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
    expect(fmt(33381)).toBe('33,381');
    expect(fmt(14234)).toBe('14,234');
    expect(fmt(1280)).toBe('1,280');
    expect(fmt(724)).toBe('724');
    expect(fmt(17)).toBe('17');
  });

  it('增減：正數用 up、負數用 down，數字取絕對值並千分位', () => {
    const fmt = createCountFormat('zh');
    const tpl = { up: '（增加{d}）', down: '（減少{d}）' };
    expect(formatDiff(-19147, tpl, fmt)).toBe('（減少19,147）');
    expect(formatDiff(10, tpl, fmt)).toBe('（增加10）');
  });

  it('02 圖表的增減文案照設計稿：中文（增加10）（減少19,147）、英文 (Up 10) (Down 19,147)', () => {
    const zh = load('zh', 'section-no-trapped.json').fireChart.diff;
    const en = load('en', 'section-no-trapped.json').fireChart.diff;
    expect(formatDiff(10, zh, createCountFormat('zh'))).toBe('（增加10）');
    expect(formatDiff(-19147, zh, createCountFormat('zh'))).toBe('（減少19,147）');
    expect(formatDiff(10, en, createCountFormat('en'))).toBe('(Up 10)');
    expect(formatDiff(-19147, en, createCountFormat('en'))).toBe('(Down 19,147)');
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

  // 1223 設計回饋（表 152、153 列）：英文去掉複數。長條圖圖例設計稿仍是 Factories／Warehouses Fires，
  // 使用者決定圖例跟點陣下方類別一致，也改單數
  it('03 英文：點陣下方的類別與長條圖圖例都是單數 Factory Fires／Warehouse Fires', () => {
    const en = load('en', 'section-violation.json').chart;
    expect(en.factory.label).toBe('Factory Fires');
    expect(en.warehouse.label).toBe('Warehouse Fires');
    expect(en.factory.legend).toBe('Factory Fires');
    expect(en.warehouse.legend).toBe('Warehouse Fires');
  });

  // 1223 設計回饋（表 152、153 列）：中文類別拿掉冒號、數字換行，「工廠」／「2,947件」兩行（12/22 改成同一行「工廠：4,293件」）
  it('03 中文：點陣下方的類別沒有冒號，數字另起一行（類別、數字都是 block）', () => {
    const zh = load('zh', 'section-violation.json').chart;
    expect(zh.factory.label).toBe('工廠');
    expect(zh.warehouse.label).toBe('倉庫');
    expect(zh.factory.count).toBe('{n}件');
    const scss = readFileSync(resolve(__dirname, '../app/components/03.violation/ViolationFireChart.scss'), 'utf8');
    const name = scss.slice(scss.indexOf('&__name {'), scss.indexOf('}', scss.indexOf('&__name {')));
    const value = scss.slice(scss.indexOf('&__value {'), scss.indexOf('}', scss.indexOf('&__value {')));
    expect(name).toMatch(/display: block/);
    expect(value).toMatch(/display: block/);
  });
});
