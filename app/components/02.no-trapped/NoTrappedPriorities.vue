<!--
  美國 3 項災害應變順序：引言＋三行外框化 SVG（數字＋標題），捲到時一項一項淡入。
  同一語系的三張共用同一座標框（中文 370 寬、英文 491 寬），文字欄起點相同，所以同寬排就對齊。
  pc 改用 1210 交件的 2 倍 PNG（同檔名主幹加 _pc.png），pad／mob 仍用 SVG。
-->
<script setup lang="ts">
import { PC_BREAKPOINTS } from '~/utils/constants';
import { SCROLL_TIMING } from '~/utils/scroll-timing';

defineProps<{ data: { lead: string; items: { svg: string; title: string; sub: string }[] } }>();

const assetUrl = useAssetUrl();
const MQ_PC = `(min-width: ${PC_BREAKPOINTS}px)`;
const pcPng = (svg: string) => assetUrl(svg.replace(/\.svg$/, '_pc.png'));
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
          <source :media="MQ_PC" :srcset="`${pcPng(it.svg)} 2x`" />
          <img class="sec-no-trapped__priorities-img" :src="assetUrl(it.svg)" :alt="altOf(it, i)" />
        </picture>
      </li>
    </ol>
  </div>
</template>
