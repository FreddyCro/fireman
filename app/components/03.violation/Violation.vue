<!--
  03 工安違法事實。順序照設計稿 section3：
  blur 大標 → 開頭段落（pin，設計稿 1121 新增）→ 屏東明揚案例 → 桃園敬鵬案例 → 消防年報段落
  → 工廠、倉庫圖表（捲動動畫 ViolationFireChart，pc／pad／mob 共用）→ 訪談段落
-->
<script setup lang="ts">
import { CASES } from '~/utils/03.violation/cases';
import './Violation.scss';

const str = useCopy().violation;

// 版面（CASES）與文案以 id 對應
const caseCopy = (id: string) => str.cases[id as keyof typeof str.cases];
</script>

<template>
  <section id="violation" class="sec-violation">
    <BlurTitle
      id="violation-title"
      v-ga-view="'violation'"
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
    <CaseStory v-for="c in CASES" :key="c.id" v-ga-view="`violation_${c.id}`" :layout="c" :copy="caseCopy(c.id)" />

    <div class="sec-violation__text sec-violation__text--lead">
      <p>{{ str.lead }}</p>
    </div>

    <!-- 工廠／倉庫火災件數：點陣 → 長條圖的捲動動畫（pc、pad、mob 共用）。跑道走完才接訪談段落 -->
    <ViolationFireChart :copy="str.chart" />
    <div class="sec-violation__text sec-violation__text--after">
      <p v-for="q in str.quotes" :key="q">{{ q }}</p>
    </div>
  </section>
</template>
