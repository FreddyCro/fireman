import { describe, expect, it } from 'vitest';
import { GA_SITE, createOnceGate, menuTerm, resolveLinkEvent, toTerm } from '../app/utils/tracking-event';

const site = { site: GA_SITE };

describe('resolveLinkEvent：common-components 的 data-ga', () => {
  it.each([
    ['share-facebook-top', 'share_facebook'],
    ['share-facebook-bottom', 'share_facebook'],
    ['share-line-top', 'share_line'],
    ['share-line-bottom', 'share_line'],
    ['share-twitter-top', 'share_twitter'],
    ['share-twitter-bottom', 'share_twitter'],
  ])('分享 %s → %s', (ga, action) => {
    expect(resolveLinkEvent({ ga })).toEqual({ action, params: site });
  });

  it.each([
    ['udn-facebook', 'social_media_facebook'],
    ['udn-instagram', 'social_media_instagram'],
    ['udn-youtube', 'social_media_youtube'],
    ['udn-line', 'social_media_line'],
  ])('社群 %s → %s', (ga, action) => {
    expect(resolveLinkEvent({ ga })).toEqual({ action, params: site });
  });

  it('頁首 logo', () => {
    expect(resolveLinkEvent({ ga: 'udn-logo' })).toEqual({ action: 'logo', params: site });
  });

  it('頁首訂閱數位版', () => {
    expect(resolveLinkEvent({ ga: 'subscribe-top' })).toEqual({ action: 'subscribe', params: site });
  });

  it('不認得的 data-ga 不送', () => {
    expect(resolveLinkEvent({ ga: 'something-else' })).toBeNull();
  });

  it('沒有 data-ga、也不在頁尾 nav 的連結不送', () => {
    expect(resolveLinkEvent({ href: 'https://vip.udn.com/vip/index' })).toBeNull();
  });
});

describe('resolveLinkEvent：頁尾站台連結（比 href）', () => {
  it.each([
    ['https://vip.udn.com?from=footer_Newmedia', 'footer_vip'],
    ['http://www.udngroup.com/members/udn_privacy?from=footer_Newmedia', 'footer_privacy'],
    ['http://www.udngroup.com/members/service?from=footer_Newmedia', 'footer_service'],
  ])('%s → %s', (href, action) => {
    expect(resolveLinkEvent({ href, inFooterNav: true })).toEqual({ action, params: site });
  });

  it('頁尾 nav 內不認得的連結不送', () => {
    expect(resolveLinkEvent({ href: 'https://example.com', inFooterNav: true })).toBeNull();
  });
});

describe('createOnceGate', () => {
  it('同一個 key 只放行第一次', () => {
    const gate = createOnceGate();
    expect(gate('a')).toBe(true);
    expect(gate('a')).toBe(false);
    expect(gate('b')).toBe(true);
  });

  it('空字串不放行', () => {
    expect(createOnceGate()('')).toBe(false);
  });
});

describe('term 轉換', () => {
  it.each([
    ['newTaipei', 'new_taipei'],
    ['pingtung', 'pingtung'],
    ['no-trapped', 'no_trapped'],
  ])('toTerm(%s) → %s', (id, term) => {
    expect(toTerm(id)).toBe(term);
  });

  it.each([
    ['no-trapped-title', 'no_trapped'],
    ['violation-title', 'violation'],
    ['manpower-title', 'manpower'],
  ])('menuTerm(%s) → %s', (anchor, term) => {
    expect(menuTerm(anchor)).toBe(term);
  });
});
