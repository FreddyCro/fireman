<!--
  頁尾黑條（udn 社群連結、數位版／隱私政策／服務協議、著作權）。
  common-components 的 NmdFooter 文字寫死中文、沒有 props 或 slot，英文頁換不掉，所以照它的 markup 自己輸出：
  class、連結、data-ga 都跟 NmdFooter 一樣、直接用它的樣式（index.scss），只把文字換成 locales footer.json 的 bar。
  升級 common-components 時要對一下 NmdFooter 的 markup 有沒有變。
-->
<script setup lang="ts">
import {
  NmdIconFacebookCircle,
  NmdIconInstagram,
  NmdIconLine,
  NmdIconYoutube,
} from '@udn-digital-center/common-components';
import '@udn-digital-center/common-components/src/components/NmdFooter/index.scss';

const props = defineProps<{ year: number }>();
const str = useCopy().footer.bar;

const SOCIALS = [
  { href: 'https://bit.ly/317wi2M', label: "udn's facebook", ga: 'udn-facebook', icon: NmdIconFacebookCircle },
  { href: 'https://bit.ly/2Q6gas5', label: "udn's instagram", ga: 'udn-instagram', icon: NmdIconInstagram },
  { href: 'https://bit.ly/3hchIwv', label: "udn's youtube", ga: 'udn-youtube', icon: NmdIconYoutube },
  { href: 'https://bit.ly/2XP6XZq', label: "udn's line", ga: 'udn-line', icon: NmdIconLine },
];

const NAV = [
  { key: 'digital', href: 'https://vip.udn.com?from=footer_Newmedia' },
  { key: 'privacy', href: 'http://www.udngroup.com/members/udn_privacy?from=footer_Newmedia' },
  { key: 'terms', href: 'http://www.udngroup.com/members/service?from=footer_Newmedia' },
] as const;

const copyright = computed(() => str.copyright.replace('{year}', String(props.year)));
</script>

<template>
  <div class="nmd-footer">
    <div class="nmd-footer__links">
      <a
        v-for="s in SOCIALS"
        :key="s.ga"
        :href="s.href"
        target="_blank"
        rel="noreferrer noopener"
        :aria-label="s.label"
        :title="s.label"
        :data-ga="s.ga"
      >
        <component :is="s.icon" />
      </a>
    </div>
    <div class="nmd-footer__nav">
      <template v-for="(n, i) in NAV" :key="n.key">
        <template v-if="i > 0"> ︱ </template>
        <a class="footer__link" :href="n.href" target="_blank" rel="noreferrer noopener">{{ str.links[n.key] }}</a>
      </template>
    </div>
    <div class="nmd-footer__copyright">{{ copyright }}</div>
  </div>
</template>

<style lang="scss">
// 英文連結較長，手機一行放不下：每個連結不從中間斷（「Terms of Service」不拆成兩行），只在連結之間換行
.nmd-footer__nav .footer__link {
  white-space: nowrap;
}
</style>
