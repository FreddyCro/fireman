<!--
  漢堡選單的站內章節連結：點了關閉選單、跳到該章大標完整顯示的位置（BlurTitle 的 data-anchor-at）。
  - common-components 的 NmdMenuItem 固定 target="_blank"，站內錨點會另開分頁，所以自己做。
  - name 設成 NmdMenuItem 才會被 NmdMenuList 收進 <ul>（原因同 AppMenuLangs），這裡自己輸出 <li>，沿用 nmd-menu 的 class 拿到同樣樣式。
  - 選單打開時 NmdHamburger 把 body 設成 position: fixed 鎖捲動，關閉時（watch isShown）才解鎖並捲回原位。
    所以要先關選單、等 nextTick 讓它還原，再算目標位置；直接用 href="#id" 會在 body 還鎖著時跳錯位置。
  - 關選單是點 NmdMenu 自己的關閉鈕，不 import useMenu：dev 時 vite 預打包會內聯一份 useMenu，
    跟 NmdMenu／NmdHamburger（.vue 走原始 src）用的不是同一個 singleton，hide() 關不掉。
  - 不用 smooth：中間隔著好幾段 canvas 序列與 pin 動畫，平滑捲過去會一路觸發，直接跳。
  - 紅箭頭（isCurrent）標目前所在章節：選單是 v-if，每次打開都重新 mount，mount 時看視窗中線
    是否已過該章大標、還沒離開該 section。body 鎖住時畫面位置不變，getBoundingClientRect 照樣準。
  - 目前章節也要能點（#122：讀到一半點它回到該章開頭）：common-components 的 --isCurrent 寫死
    pointer-events: none，這裡打開；箭頭、灰字照舊。跳的位置跟點其他章節一樣（大標完整顯示處）。
-->
<script setup lang="ts">
import { lazySectionsBefore, whenSectionsHydrated } from '~/utils/lazy-sections';
import { gaClickMenu, menuTerm } from '~/utils/tracking-event';

defineOptions({ name: 'NmdMenuItem' });

const props = defineProps<{
  /** 目標元素 id（章節大標 BlurTitle） */
  anchor: string;
}>();

const isCurrent = ref(false);

onMounted(() => {
  const title = document.getElementById(props.anchor);
  const section = title?.closest('section');
  if (!title || !section) return;
  const mid = window.innerHeight / 2;
  isCurrent.value = title.getBoundingClientRect().top <= mid && section.getBoundingClientRect().bottom > mid;
});

async function go(e: MouseEvent) {
  gaClickMenu(menuTerm(props.anchor));
  const close = (e.currentTarget as HTMLElement).closest('.nmd-menu')?.querySelector<HTMLButtonElement>('.nmd-menu__button');
  close?.click();
  await nextTick();
  const el = document.getElementById(props.anchor);
  if (!el) return;
  // pin 大標開場是透明的：data-anchor-at（跑道進度）指到大標完整顯示的位置；pin 的捲動距離 = 跑道高 − 視窗高
  const jump = () => {
    const at = Number(el.dataset.anchorAt ?? 0);
    const offset = at * Math.max(0, el.offsetHeight - window.innerHeight);
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior: 'instant' });
  };
  jump();

  // 03 之後延後 hydration（utils/lazy-sections.ts）：跳過去之後，目標上方的 section 才 hydrate、高度微調，
  // 等它們好了再對一次（最多等 3 秒）；使用者已經自己捲了就不動
  const above = lazySectionsBefore(el.closest('section')?.id);
  if (!above.length) return;
  let userScrolled = false;
  const markUser = () => (userScrolled = true);
  const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  events.forEach((ev) => addEventListener(ev, markUser, { once: true, passive: true }));
  await Promise.race([whenSectionsHydrated(above), new Promise((r) => setTimeout(r, 3000))]);
  await nextTick();
  requestAnimationFrame(() => {
    events.forEach((ev) => removeEventListener(ev, markUser));
    if (!userScrolled) jump();
  });
}
</script>

<template>
  <li class="nmd-menu__list-item">
    <a
      :href="`#${anchor}`"
      class="nmd-menu__link"
      :class="{ 'nmd-menu__link--isCurrent': isCurrent }"
      :aria-current="isCurrent ? 'location' : undefined"
      data-ga="menu-item"
      @click.prevent="go"
    >
      <slot />
    </a>
  </li>
</template>

<style lang="scss">
// 兩個 class 疊起來蓋過 common-components 的單一 class，不靠載入順序
.nmd-menu__link.nmd-menu__link--isCurrent {
  pointer-events: auto;
  cursor: pointer;
}
</style>
