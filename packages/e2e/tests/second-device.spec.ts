import { expect, test } from '@playwright/test';
import { addPlayers, openWaitingRoom, snap } from './helpers';

// The project for this file runs on a Pixel 7. A phone with its own browser profile opens the link
// that another phone shared and must see the same room.
test('a second phone sees the players of a shared room', async ({ page, browser }, testInfo) => {
  const host = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: testInfo.project.use.baseURL,
  });
  try {
    const hostPage = await host.newPage();
    await openWaitingRoom(hostPage);
    await addPlayers(hostPage, ['Ana', 'Bruno']);
    const roomUrl = hostPage.url();

    await page.goto(roomUrl);
    await expect(page.getByText('Ana', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Bruno', { exact: true }).first()).toBeVisible();
    await snap(page, testInfo, '14-second-device');
  } finally {
    await host.close();
  }
});
