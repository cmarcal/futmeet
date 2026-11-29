import { expect, test, type Page } from '@playwright/test';
import {
  PLAYERS,
  addPlayer,
  addPlayers,
  nameInput,
  openGameWithPlayers,
  openWaitingRoom,
  playerOrder,
  snap,
  touchDragRow,
  watchErrors,
} from './helpers';

// The statistics card has a label and a number; only the waiting room names the section, so go by the label text.
const priorityCard = (page: Page) => page.getByText('Prioridade', { exact: true }).locator('..');
const teamCount = (page: Page) => page.getByRole('spinbutton', { name: /Número de times/ });
const addButton = (page: Page) =>
  page.getByRole('button', { name: 'Adicionar jogador', exact: true });

test('home loads with both actions and no console errors', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'FutMeet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Iniciar Partida' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Sala de Espera/ })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await snap(page, testInfo, '01-home');
  expect(errors).toEqual([]);
});

test('waiting room to sorted teams on a phone', async ({ page }, testInfo) => {
  await test.step('home to waiting room', async () => {
    await openWaitingRoom(page);
    await snap(page, testInfo, '02-waiting-room-empty');
  });

  await test.step('add six players and keep them after a reload', async () => {
    await addPlayers(page, PLAYERS);
    await snap(page, testInfo, '03-waiting-room-players');
    await page.reload();
    for (const name of PLAYERS) {
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
  });

  await test.step('reject names with angle brackets and names over 50 characters', async () => {
    await nameInput(page).fill('<b>Hack</b>');
    await addButton(page).click();
    await expect(page.getByText('O nome não pode conter os caracteres < ou >')).toBeVisible();
    await snap(page, testInfo, '04-invalid-name');

    await nameInput(page).fill('x'.repeat(51));
    await addButton(page).click();
    await expect(page.getByText('O nome deve ter no máximo 50 caracteres')).toBeVisible();
    await nameInput(page).fill('');
  });

  await test.step('remove a player', async () => {
    await page.getByRole('button', { name: 'Remover Fabio' }).click();
    await expect(page.getByText('Fabio', { exact: true })).toHaveCount(0);
  });

  await test.step('mark a priority player', async () => {
    await page.getByRole('button', { name: 'Marcar como prioridade' }).first().click();
    await expect(priorityCard(page)).toContainText(/1\s*Prioridade/);
    await snap(page, testInfo, '05-priority');
  });

  await test.step('create the game with players and priority', async () => {
    await page.getByRole('button', { name: /Criar partida com os jogadores/ }).click();
    await expect(page).toHaveURL(/\/game\//);
    for (const name of ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa']) {
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
    await expect(priorityCard(page)).toContainText(/1\s*Prioridade/);
    await expect(page.getByRole('button', { name: 'Remover prioridade' })).toHaveCount(1);
    await snap(page, testInfo, '06-game');
  });

  await test.step('add a player to the game', async () => {
    await addPlayer(page, 'Gabi');
    await snap(page, testInfo, '07-game-add-player');
  });

  await test.step('change the team count from 2 to 3 and keep it after a reload', async () => {
    await expect(teamCount(page)).toHaveValue('2');
    await page.getByRole('button', { name: /Aumentar número de times/ }).click();
    await expect(teamCount(page)).toHaveValue('3');
    // Let the save finish before reloading.
    await page.waitForLoadState('networkidle');
    await page.reload();
    await expect(teamCount(page)).toHaveValue('3');
    await expect(page.getByText('Gabi', { exact: true }).first()).toBeVisible();
  });

  await test.step('remove a player from the game', async () => {
    await page.getByRole('button', { name: 'Remover Elisa' }).click();
    await expect(page.getByText('Elisa', { exact: true })).toHaveCount(0);
  });

  await test.step('reorder by touching the row body', async () => {
    const names = ['Ana', 'Bruno', 'Carla', 'Diego', 'Gabi'];
    expect(await playerOrder(page, names)).toEqual(names);
    await touchDragRow(page, 2, 0);
    await expect
      .poll(() => playerOrder(page, names))
      .toEqual(['Carla', 'Ana', 'Bruno', 'Diego', 'Gabi']);
    await snap(page, testInfo, '08-after-touch-reorder');
  });

  await test.step('sort the teams and keep them after a reload', async () => {
    await page.getByRole('button', { name: 'Sortear Times' }).click();
    await expect(page).toHaveURL(/\/results\//);
    await expect(page.getByRole('heading', { name: 'Resultado dos Times' })).toBeVisible();

    const verifyTeams = async () => {
      const teams = page.getByRole('article');
      await expect(teams).toHaveCount(3);
      const sizes = await teams.evaluateAll((cards) =>
        cards.map((card) => card.querySelectorAll('li').length)
      );
      expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(5);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      // Priority players are dealt first, so Ana opens Time 1.
      await expect(
        teams.filter({ has: page.getByRole('heading', { name: 'Time 1' }) })
      ).toContainText('Ana');
    };

    await verifyTeams();
    await snap(page, testInfo, '09-results');
    await page.reload();
    await verifyTeams();
    await snap(page, testInfo, '10-results-after-reload');
  });
});

test('touch drag on the handle reorders players', async ({ page }) => {
  test.fixme(
    true,
    'The drag handle ignores touch input, see https://github.com/cmarcal/futmeet/issues/127'
  );
  const names = ['Ana', 'Bruno', 'Carla'];
  await openGameWithPlayers(page, names);
  const handle = page.getByRole('button', { name: 'Arrastar para reordenar jogador' });
  const from = await handle.nth(2).boundingBox();
  const to = await handle.nth(0).boundingBox();
  if (!from || !to) throw new Error('handles are not laid out');
  const cdp = await page.context().newCDPSession(page);
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x, y: to.y - 6 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => playerOrder(page, names)).toEqual(['Carla', 'Ana', 'Bruno']);
});

test('unknown routes do not crash and a missing game goes home', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  // There is no not-found page yet: an unmatched path renders an empty shell, not an error. The
  // router reporting that nothing matched is the signal that the app booted and routed the path.
  const unmatched = page.waitForEvent('console', (message) =>
    message.text().includes('No routes matched location')
  );
  await page.goto('/nao-existe');
  await unmatched;
  await expect(page.getByRole('button')).toHaveCount(0);
  await snap(page, testInfo, '11-unknown-route');

  await page.goto('/game/AAAAAAAAAAAAAAAAAAAAA');
  // A game that does not exist sends the visitor back to the home page.
  await expect(page).toHaveURL(new RegExp('/$'));
  await expect(page.getByRole('button', { name: 'Iniciar Partida' })).toBeVisible();
  await snap(page, testInfo, '12-unknown-game');
  expect(errors.filter((message) => message.startsWith('pageerror'))).toEqual([]);
});

test('Iniciar Partida creates an empty game', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar Partida' }).click();
  await expect(page).toHaveURL(/\/game\/[A-Za-z0-9]{21}$/);
  await expect(page.getByRole('heading', { name: 'Jogadores', exact: true })).toBeVisible();
  await expect(page.getByText('Nenhum jogador ainda')).toBeVisible();
  await snap(page, testInfo, '13-new-game-empty');
});
