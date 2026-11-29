import { expect, type Page, type TestInfo } from '@playwright/test';

export const PLAYERS = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fabio'];

/** Viewport screenshot written to the test output folder and attached to the report. */
export const snap = async (page: Page, testInfo: TestInfo, name: string): Promise<void> => {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: false });
  await testInfo.attach(name, { path, contentType: 'image/png' });
};

/** Collects console errors and uncaught page errors so a test can assert there were none. */
export const watchErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
};

/** The players list, found by its role and accessible name. */
export const playerRows = (page: Page) =>
  page.getByRole('list', { name: 'Jogadores' }).getByRole('listitem');

export const nameInput = (page: Page) => page.getByRole('textbox', { name: 'Nome do jogador' });
export const addButton = (page: Page) =>
  page.getByRole('button', { name: 'Adicionar jogador', exact: true });

export const addPlayer = async (page: Page, name: string): Promise<void> => {
  await nameInput(page).fill(name);
  await addButton(page).click();
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
};

export const addPlayers = async (page: Page, names: string[]): Promise<void> => {
  for (const name of names) await addPlayer(page, name);
};

export const openWaitingRoom = async (page: Page): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name: /Sala de Espera/ }).click();
  await expect(page).toHaveURL(/\/waiting-room\//);
  await expect(nameInput(page)).toBeVisible();
};

/** Creates a game from the home page and adds the given players to it. */
export const openGameWithPlayers = async (page: Page, names: string[]): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar Partida' }).click();
  await expect(page).toHaveURL(/\/game\//);
  await expect(nameInput(page)).toBeVisible();
  await addPlayers(page, names);
};

/** The known names, in the order their rows are displayed. */
export const playerOrder = async (page: Page, names: string[]): Promise<string[]> => {
  const rows = await playerRows(page).allInnerTexts();
  return rows.flatMap((row) => names.filter((name) => row.includes(name)).slice(0, 1));
};

/**
 * Touch drag on the row body through CDP touch events. The drag handle does not react to touch yet
 * (issue #127), so this is the touch path that works today.
 */
export const touchDragRow = async (
  page: Page,
  fromIndex: number,
  toIndex: number
): Promise<void> => {
  const cdp = await page.context().newCDPSession(page);
  const rows = playerRows(page);
  await rows.nth(fromIndex).scrollIntoViewIfNeeded();
  const from = await rows.nth(fromIndex).boundingBox();
  const to = await rows.nth(toIndex).boundingBox();
  if (!from || !to) throw new Error('player rows are not laid out');
  const x = from.x + from.width * 0.5;
  const startY = from.y + from.height / 2;
  const endY = toIndex < fromIndex ? to.y - 6 : to.y + to.height + 6;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: startY }],
  });
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const y = startY + ((endY - startY) * i) / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
