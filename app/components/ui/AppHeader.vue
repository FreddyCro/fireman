<script setup lang="ts">
import {
  NmdHamburger,
  NmdHeader,
  NmdHeaderShare,
  NmdMenu,
  NmdProgressbar,
} from '@udn-digital-center/common-components';
import { useShareUrls } from '@/utils/share';

const share = useShareUrls();
const strHeader = useCopy().header;
</script>

<template>
  <div class="app-header">
    <NmdProgressbar />
    <NmdHeader>
      <ClientOnly>
        <NmdHeaderShare
          :facebook="{ href: share.fb }"
          :line="{ href: share.line.value, target: '_blank' }"
          :twitter="{ href: share.twitter }"
          twitter-icon="x"
        />
      </ClientOnly>
      <NmdHamburger />
    </NmdHeader>
    <!-- NmdMenuItem 一律 target="_blank"，站內章節改用 AppMenuAnchor；語系切換另見 AppMenuLangs。 -->
    <NmdMenu>
      <AppMenuLangs />
      <AppMenuAnchor v-for="item in strHeader.menu" :key="item.anchor" :anchor="item.anchor">
        {{ item.title }}
      </AppMenuAnchor>
    </NmdMenu>
  </div>
</template>
