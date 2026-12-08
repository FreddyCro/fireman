// 會影響頁面總高的 vh 一律用 stable-vh()：App 內建瀏覽器（LINE 等 WebView）收合工具列時 vh 會變，
// 寫成原生 vh 的跑道、間距會讓整頁變長、閱讀位置跳動。
// 允許原生 vh 的只有 sticky 舞台的 height: 100vh／100svh／100lvh 與 sticky 的 top。
// 見 architecture/2026-12-09-inapp-webview-vh-design.md
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAW_VH = /\d(?:s|l|d)?vh\b/;
const ALLOWED = [/^\s*height:\s*100[sl]?vh\s*;/, /^\s*top:/];

/** .vue 只留 <style> 區塊（其餘換成空行，行號不變） */
const styleOnly = (text: string) =>
  text.replace(/([\s\S]*?)(<style[^>]*>[\s\S]*?<\/style>|$)/g, (_, outside: string, style: string) =>
    outside.replace(/[^\n]/g, '') + style,
  );

/** 原生 vh 用在不允許的地方：回傳 file:line */
function findRawVh(file: string, text: string): string[] {
  const src = file.endsWith('.vue') ? styleOnly(text) : text;
  // 區塊註解換成等量換行，行號不變
  const lines = src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, '')).split(/\r?\n/);
  return lines.flatMap((raw, i) => {
    const line = raw.replace(/(^|\s)\/\/.*$/, '');
    if (!RAW_VH.test(line) || ALLOWED.some((re) => re.test(line))) return [];
    return [`${file}:${i + 1}`];
  });
}

describe('findRawVh', () => {
  it.each([
    ['  height: 100svh;', []],
    ['  top: calc(50vh - 1px);', []],
    ['  height: calc(var(--track) * 1vh);', ['a.scss:1']],
    ['  margin-top: -100svh;', ['a.scss:1']],
    ['  // 舞台 100svh', []],
    ['  height: stable-vh(80); // 原本 80vh', []],
  ])('%s', (text, expected) => {
    expect(findRawVh('a.scss', text)).toEqual(expected);
  });

  it('.vue 只看 <style>，HTML 註解不算', () => {
    const vue = '<!-- 舞台 100lvh -->\n<style>\n.x {\n  height: calc(var(--t) * 1vh);\n}\n</style>';
    expect(findRawVh('a.vue', vue)).toEqual(['a.vue:4']);
  });
});

describe('app/ 的樣式', () => {
  const root = resolve(__dirname, '..');
  const skip = resolve(root, 'app/assets/styles/mixins.scss');
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = join(dir, e.name);
      return e.isDirectory() ? walk(p) : /\.(scss|vue)$/.test(e.name) && p !== skip ? [p] : [];
    });

  it('會影響頁面總高的 vh 都用 stable-vh()', () => {
    const hits = walk(resolve(root, 'app')).flatMap((p) =>
      findRawVh(relative(root, p).replaceAll('\\', '/'), readFileSync(p, 'utf8')),
    );
    expect(hits).toEqual([]);
  });
});
