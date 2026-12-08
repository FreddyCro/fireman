<!--
  02 無人受困的火場。順序照設計稿 section2：
  導言（pin）→ 圖表（捲動動畫 NoTrappedFireChart，pc／pad／mob 共用）→ 過場（pin）→ blur 大標 → 「做與不做都兩難」（pin）→ 台中案例 → 張賢龢留學故事 → 受訪者卡 → 3 項應變順序 → 段落 → 引言（pin＋blur）→ 超哥故事捲動動畫 → 美福倉儲段落＋照片
-->
<script setup lang="ts">
import { CASES } from "~/utils/02.no-trapped/cases";
import { MEIFU_PHOTOS, PROFILE_SRC } from "~/utils/02.no-trapped/media";
import { gaClickButton } from "~/utils/tracking-event";
import "./NoTrapped.scss";

const str = useCopy().noTrapped;

// 版面（CASES）與文案以 id 對應
const caseCopy = (id: string) => str.cases[id as keyof typeof str.cases];

const meifuPhotos = MEIFU_PHOTOS.map((src, i) => ({
  src,
  alt: str.meifu.alt[i] ?? "",
}));
</script>

<template>
  <section id="no-trapped" class="sec-no-trapped">
    <PinText>
      <header class="sec-no-trapped__intro">
        <h2 class="sec-no-trapped__intro-title">{{ str.intro.title }}</h2>
        <p class="sec-no-trapped__intro-lead">{{ str.intro.lead }}</p>
      </header>
    </PinText>

    <!--
      重大火災 vs 殉職：捲動動畫（pc／pad／mob 共用）。
      以下到 dilemma 都是原地淡入淡出、一段接一段（__chain 疊跑道，見 NoTrapped.scss）
    -->
    <NoTrappedFireChart
      class="sec-no-trapped__chain"
      :copy="str.fireChart"
      :alt="str.chart.alt"
      :note="str.chart.note"
      :source="str.chart.source"
    />

    <PinText class="sec-no-trapped__chain">
      <div class="sec-no-trapped__text sec-no-trapped__text--pin">
        <p>{{ str.transition }}</p>
      </div>
    </PinText>

    <BlurTitle
      id="no-trapped-title"
      v-ga-view="'no_trapped'"
      class="sec-no-trapped__title sec-no-trapped__chain"
      :svg="str.titleSvg"
      :svg-narrow="str.titleSvgNarrow"
      :svg-mob="str.titleSvgMob"
      :alt="str.title"
      natural
      pin
    />
    <PinText class="sec-no-trapped__chain">
      <div
        class="sec-no-trapped__text sec-no-trapped__text--pin sec-no-trapped__text--wide"
      >
        <p>{{ str.dilemma }}</p>
      </div>
    </PinText>
    <CaseStory
      v-for="c in CASES"
      :key="c.id"
      v-ga-view="`no_trapped_${c.id}`"
      :layout="c"
      :copy="caseCopy(c.id)"
    />

    <div class="sec-no-trapped__text">
      <p>
        {{ str.story.first.before
        }}<a
          :href="str.story.first.href"
          target="_blank"
          rel="noopener"
          @click="gaClickButton('inline', 'opinion_chang')"
          >{{
          str.story.first.link
        }}</a
        >{{ str.story.first.after }}
      </p>
      <p v-for="p in str.story.rest" :key="p">{{ p }}</p>
    </div>

    <NoTrappedProfile v-ga-view="'no_trapped_profile'" :data="str.profile" :src="PROFILE_SRC" />
    <NoTrappedPriorities v-ga-view="'no_trapped_priorities'" :data="str.priorities" />

    <div class="sec-no-trapped__text sec-no-trapped__text--wide">
      <p v-for="p in str.afterPriorities" :key="p">{{ p }}</p>
    </div>

    <!-- 引言原地淡入（模糊變清楚）、原地淡出，接著「超哥故事」第一張插畫原地淡入 -->
    <PinText class="sec-no-trapped__quote-pin" blur>
      <blockquote class="sec-no-trapped__quote">
        <span class="sec-no-trapped__quote-mark" aria-hidden="true">“</span>
        <p>{{ str.quote }}</p>
      </blockquote>
    </PinText>
    <NoTrappedEscape class="sec-no-trapped__chain" />

    <div class="sec-no-trapped__text">
      <p v-for="p in str.meifu.paragraphs" :key="p">{{ p }}</p>
    </div>
    <NoTrappedGallery v-ga-view="'no_trapped_gallery'" :photos="meifuPhotos" :caption="str.meifu.caption" />
  </section>
</template>
