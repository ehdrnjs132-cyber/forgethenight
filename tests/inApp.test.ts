// In-app browser detection (user 2026-12-01: friends on iPhones could not sign in with Google from a
// KakaoTalk link). Real user-agent strings from each app.
import { describe, expect, it } from 'vitest';
import { detectInApp } from '../src/online/inApp';

const UA = {
  kakaoIOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.8.5',
  kakaoAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.179 Mobile Safari/537.36 KAKAOTALK/10.7.6 (INAPP)',
  instagramIOS:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.3.12.90 (iPhone14,2; iOS 17_5; ko_KR; ko; scale=3.00; 1170x2532; 600000000)',
  naverIOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.6.3; 14PROMAX)',
  lineIOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.8.0',
  webviewIOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  webviewAndroid: 'Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36',
  safariIOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  chromeIOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
  samsungAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
};

describe('in-app browsers', () => {
  it('names the apps', () => {
    expect(detectInApp(UA.kakaoIOS)).toBe('kakao');
    expect(detectInApp(UA.kakaoAndroid)).toBe('kakao');
    expect(detectInApp(UA.instagramIOS)).toBe('instagram');
    expect(detectInApp(UA.naverIOS)).toBe('naver');
    expect(detectInApp(UA.lineIOS)).toBe('line');
  });

  it('catches other web views', () => {
    expect(detectInApp(UA.webviewIOS)).toBe('other');
    expect(detectInApp(UA.webviewAndroid)).toBe('other');
  });

  it('leaves real browsers and the installed app alone', () => {
    for (const ua of [UA.safariIOS, UA.chromeIOS, UA.chromeAndroid, UA.samsungAndroid, UA.desktop]) expect(detectInApp(ua)).toBeNull();
    expect(detectInApp(UA.webviewIOS, true)).toBeNull(); // home-screen app
  });
});
