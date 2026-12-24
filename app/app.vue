<script lang="ts" setup>
import { useTracking } from '~/utils/tracking';
import { withTrailingSlash } from '~/utils/trailing-slash';

const meta = useCopy().meta;
const config = useRuntimeConfig();
const APP_MODE = config.public.APP_MODE;
const ASSETS_PATH = config.public.APP_ASSETS_PATH;

useSeoMeta({
  title: meta.metaTitle,
  description: meta.metaDesc,
  'og:title': meta.metaTitle,
  'og:description': meta.metaXDesc,
  'og:image': `${ASSETS_PATH}/${meta.metaImage}`,
  'twitter:title': meta.metaTitle,
  'twitter:description': meta.metaXDesc,
  twitterCard: 'summary_large_image',
  keywords: meta.metaKeywords,
  robots: APP_MODE === 'production' ? 'index, follow' : 'noindex, nofollow',
});

// <html lang>、canonical、hreflang（/ ↔ /en/ 互指）、og:url、og:locale。
// 網址最後都要有 /（見 nuxt.config.ts 的 trailingSlash）；模組組中文首頁的網址時會把 / 去掉，這裡補回來
const i18nHead = useLocaleHead();
useHead(() => ({
  htmlAttrs: { lang: i18nHead.value.htmlAttrs.lang },
  link: i18nHead.value.link.map((l) => ({ ...l, href: withTrailingSlash(l.href) })),
  meta: i18nHead.value.meta.map((m) => (m.property === 'og:url' ? { ...m, content: withTrailingSlash(m.content) } : m)),
}));

// favicon（UDN）
useHead({
  link: [
    {
      rel: 'icon',
      type: 'image/x-icon',
      href: 'https://vip.udn.com/static/img/favicon.ico',
    },
  ],
});

// UDN 追蹤碼（GTM / comScore / Alexa / etu…），集中於 utils/tracking.ts
useHead(useTracking());
</script>

<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
