/** 網址路徑最後補上 /（?query、#hash 之前）；已經有就原樣回傳。原因見 nuxt.config.ts 的 i18n.trailingSlash */
export const withTrailingSlash = (url: string) => url.replace(/^([^?#]*?)\/*(?=[?#]|$)/, '$1/');
