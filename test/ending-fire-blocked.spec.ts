import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIRE_LOOP } from '../app/utils/05.ending/collage';

// 設計師回饋（12/24）：iPhone 13 mini 導購沒有火焰。低耗電模式擋自動播放，影片停在全黑的第 0 格；改放靜態火球
describe('導購火球：播放被擋時的靜態圖', () => {
  const vue = readFileSync(resolve(__dirname, '../app/components/05.ending/Ending.vue'), 'utf8').replaceAll('\r\n', '\n');
  const playFire = vue.match(/function playFire\([\s\S]*?\n\}/)![0];

  it('play() 被拒才換靜態圖；被 pause() 中斷（AbortError）或已離開導購不換', () => {
    expect(playFire).toMatch(/if \(!finaleSupport\.value \|\| [^\n]*'AbortError'\) return;\n\s*fireBlocked\.value = true;/);
  });

  it('每次進出導購先收掉靜態圖，重新試播', () => {
    expect(playFire.indexOf('fireBlocked.value = false')).toBeGreaterThan(-1);
    expect(playFire.indexOf('fireBlocked.value = false')).toBeLessThan(playFire.indexOf('.play()'));
  });

  it('靜態圖和影片同一組 class、尺寸，檔案存在', () => {
    expect(vue).toMatch(/<img\s+v-if="fireBlocked"\s+class="sec-ending__fire sec-ending__fire--still"/);
    expect(vue).toMatch(/<video\s+v-show="!fireBlocked"/);
    expect(existsSync(resolve(__dirname, `../public${FIRE_LOOP.src}.jpg`))).toBe(true);
  });
});
