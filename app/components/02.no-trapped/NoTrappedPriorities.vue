<!--
  美國 3 項災害應變順序：引言＋三行外框化圖（數字＋標題），捲到時一項一項淡入。
  同一語系的三張共用同一座標框（中文 370 寬、英文 491 寬），文字欄起點相同，所以同寬排就對齊。
  每項依載具給圖（img.pc／pad／mob）：中文 pc 是 1210 交件的 2 倍 PNG、pad／mob 用 SVG；
  英文三載具都是 1217 交件的 2 倍 PNG（n0301～n0303）。PNG 一律用 2x 描述，讓顯示尺寸＝原稿。
-->
<script setup lang="ts">
import { PC_BREAKPOINTS, TABLET_BREAKPOINTS } from '~/utils/constants';
import { SCROLL_TIMING } from '~/utils/scroll-timing';

interface PriorityItem {
  img: { pc: string; pad: string; mob: string };
  title: string;
  sub: string;
}

defineProps<{ data: { lead: string; items: PriorityItem[] } }>();

const assetUrl = useAssetUrl();
const MQ_PC = `(min-width: ${PC_BREAKPOINTS}px)`;
const MQ_PAD = `(min-width: ${TABLET_BREAKPOINTS}px)`;
const srcset = (path: string) => (path.endsWith('.png') ? `${assetUrl(path)} 2x` : assetUrl(path));
// 捲到才一項一項淡入（mob 稿：1 → 2 → 3）
const items = ref<HTMLElement[]>([]);
const shown = useReveal(items, { threshold: SCROLL_TIMING.reveal.priorities });

// 英文的 title 與 sub 相同，alt 不重複唸
const altOf = (it: { title: string; sub: string }, i: number) =>
  [i + 1, it.title, it.sub === it.title ? '' : it.sub].filter(Boolean).join(' ');
</script>

<template>
  <div class="sec-no-trapped__priorities">
    <p class="sec-no-trapped__priorities-lead">{{ data.lead }}</p>
    <ol class="sec-no-trapped__priorities-list">
      <li
        v-for="(it, i) in data.items"
        :key="it.title"
        ref="items"
        class="sec-no-trapped__priorities-item"
        :class="{ 'sec-no-trapped__priorities-item--shown': shown[i] }"
      >
        <picture>
          <source :media="MQ_PC" :srcset="srcset(it.img.pc)" />
          <source :media="MQ_PAD" :srcset="srcset(it.img.pad)" />
          <img
            class="sec-no-trapped__priorities-img"
            :src="assetUrl(it.img.mob)"
            :srcset="srcset(it.img.mob)"
            :alt="altOf(it, i)"
          />
        </picture>
      </li>
    </ol>
  </div>
</template>
