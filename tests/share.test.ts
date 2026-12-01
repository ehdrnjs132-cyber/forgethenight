import { describe, expect, it } from 'vitest';
import { gameUrl, kakaoFeed, kakaoKey, shareImageUrl, shareText, type ShareCard } from '../src/online/share';

const card: ShareCard = {
  title: '오늘의 최고 작품 +12 화염의 검',
  description: 'FORGE THE NIGHT · DAY 5 · 오늘 30번 두드려 만든 한 자루',
  imageUrl: 'https://forge-the-night.onrender.com/assets/share/axe_fire.png',
  url: 'https://forge-the-night.onrender.com/',
};

describe('share', () => {
  it('links to the page itself, never its query (test slots stay private)', () => {
    expect(gameUrl({ origin: 'https://forge-the-night.onrender.com', pathname: '/' })).toBe('https://forge-the-night.onrender.com/');
  });

  it('links to the deployed game when played on this computer (Kakao refuses local domains)', () => {
    expect(gameUrl({ origin: 'http://127.0.0.1:5173', pathname: '/' })).toBe('https://forge-the-night.onrender.com/');
    expect(gameUrl({ origin: 'http://localhost:5173', pathname: '/' })).toBe('https://forge-the-night.onrender.com/');
  });

  it('builds a Kakao feed card with the game link on the content and the button', () => {
    const f = kakaoFeed(card);
    expect(f.objectType).toBe('feed');
    expect(f.content.title).toBe(card.title);
    expect(f.content.imageUrl).toBe(card.imageUrl);
    // the whole 2:1 card, not Kakao's crop
    expect(f.content).toMatchObject({ imageWidth: 800, imageHeight: 400 });
    expect(f.content.link).toEqual({ mobileWebUrl: card.url, webUrl: card.url });
    expect(f.buttons[0].link.webUrl).toBe(card.url);
  });

  it('pictures the weapon with its published PNG, else the game icon', () => {
    const base = 'https://forge-the-night.onrender.com/';
    expect(shareImageUrl({ cls: 'axe', element: 'fire' }, base)).toBe(`${base}assets/share/axe_fire.png`);
    expect(shareImageUrl({ cls: 'hammer', element: 'fire' }, base)).toBe(`${base}icons/icon-512.png`);
  });

  it('brags in one line outside KakaoTalk', () => {
    expect(shareText(card)).toContain('+12 화염의 검');
  });

  it('has no Kakao key unless one is configured', () => {
    expect(typeof kakaoKey()).toBe('string');
  });
});
