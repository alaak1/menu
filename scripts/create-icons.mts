import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%"><path d="M224 444 512 208l288 236" fill="none" stroke="#FAF8ED" stroke-width="52" stroke-linecap="round" stroke-linejoin="round"/><path d="M306 422v332c0 25 20 45 45 45h322c25 0 45-20 45-45V422" fill="none" stroke="#FAF8ED" stroke-width="48" stroke-linecap="round"/><path d="M466 480v108m-50-108v72c0 40 100 40 100 0v-72m-50 108v126" fill="none" stroke="#FAF8ED" stroke-width="30" stroke-linecap="round"/><path d="M612 462c-80 40-78 133 0 148 78-66 53-114 0-148Z" fill="#CCD8A9"/><path d="M612 500v214" fill="none" stroke="#FAF8ED" stroke-width="24" stroke-linecap="round"/></svg>`;
await writeFile('assets/brand-mark.svg', mark);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 1024 },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<style>html,body{margin:0;width:100%;height:100%;background:#586B36}</style>${mark}`,
  );
  await page.screenshot({ path: 'assets/icon.png' });
  await page.setContent(
    `<style>html,body{margin:0;width:100%;height:100%;background:transparent}svg{transform:scale(.78)}</style>${mark}`,
  );
  await page.screenshot({ path: 'assets/android-icon-foreground.png', omitBackground: true });
  await page.setViewportSize({ width: 64, height: 64 });
  await page.setContent(
    `<style>html,body{margin:0;width:100%;height:100%;background:#586B36}</style>${mark}`,
  );
  await page.screenshot({ path: 'assets/favicon.png' });
} finally {
  await browser.close();
}
