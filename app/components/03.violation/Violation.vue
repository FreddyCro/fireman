<!--
  03 工安違法事實。順序照設計稿 section3：
  blur 大標 → 開頭段落（pin，設計稿 1121 新增）→ 屏東明揚案例 → 桃園敬鵬案例 → 消防年報段落
  → 圖表（pc 為捲動動畫 ViolationFireChart，平板、手機為 pin 圖表）→ 訪談段落
-->
<script setup lang="ts">
import { CASES } from '~/utils/03.violation/cases';
import { CHART } from '~/utils/03.violation/chart';
import './Violation.scss';

const str = useCopy().violation;

// 版面（CASES）與文案以 id 對應
const caseCopy = (id: string) => str.cases[id as keyof typeof str.cases];
</script>

<template>
  <section id="violation" class="sec-violation">
    <BlurTitle
      id="violation-title"
      class="sec-violation__title"
      :svg="str.titleSvg"
      :svg-narrow="str.titleSvgNarrow"
      :svg-mob="str.titleSvgMob"
      :alt="str.title"
      natural
      pin
    />
    <PinText class="sec-violation__chain">
      <div class="sec-violation__text sec-violation__text--pin">
        <p>{{ str.opening }}</p>
      </div>
    </PinText>
    <CaseStory v-for="c in CASES" :key="c.id" :layout="c" :copy="caseCopy(c.id)" />

    <div class="sec-violation__text">
      <p>{{ str.lead }}</p>
    </div>

    <!--
      工廠／倉庫火災件數：pc 是捲動動畫（模擬稿，照 02 殉職數圖表的量化排列），平板、手機沿用 pin 圖表
      （pin 住切換兩個十年）。跑道走完才接訪談段落。
    -->
    <div class="sec-violation__chart-pc">
      <ViolationFireChart
        :copy="str.fireChart"
        :titles="[str.chart.slides.before.title, str.chart.slides.after.title]"
        :legend="str.chart.slides.after.legend"
        :alt="str.chart.alt"
        :source="str.chart.source"
      />
    </div>
    <div class="sec-violation__chart-narrow">
      <PinChart :layout="CHART" :copy="str.chart" />
    </div>
    <div class="sec-violation__text sec-violation__text--after">
      <p v-for="q in str.quotes" :key="q">{{ q }}</p>
    </div>
  </section>
</template>
