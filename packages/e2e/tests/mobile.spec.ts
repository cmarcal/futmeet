import { expect, test, type Page } from '@playwright/test';
import {
  PLAYERS,
  addPlayer,
  addPlayers,
  moveCard,
  moveSheet,
  moveThroughSheet,
  nameInput,
  openGameWithPlayers,
  openWaitingRoom,
  playerOrder,
  snap,
  touchLongPressDrag,
  touchSwipe,
  watchErrors,
} from './helpers';

// The statistics card has a label and a number; only the waiting room names the section, so go by the label text.
const playersPerTeam = (page: Page) => page.getByRole('spinbutton', { name: 'Jogadores por time' });
const addButton = (page: Page) =>
  page.getByRole('button', { name: 'Adicionar jogador', exact: true });

test('home loads with both actions and no console errors', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: /organize suas peladas/i })
  ).toBeVisible();
  await expect(page.getByText('FutMeet', { exact: true })).toBeVisible();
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

  await test.step('set the match details on the waiting room', async () => {
    await expect(page.getByRole('region', { name: 'Detalhes da partida' })).toHaveCount(1);
    await expect(page.getByRole('link', { name: /no mapa/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Adicionar detalhes da partida' }).click();
    await page.getByLabel('Data').fill('2026-12-05');
    await page.getByLabel('Horário').fill('19:30');
    await page.getByLabel('Local').fill('Quadra do Parque');
    await page.getByLabel('Endereço ou link do mapa').fill('Rua das Flores, 123, Centro');
    await page.getByLabel('Valor por jogador (R$)').fill('12');
    await snap(page, testInfo, '05a-details-form');
    await page.getByRole('button', { name: 'Salvar detalhes da partida' }).click();
    await expect(page.getByText('sábado, 5 de dezembro de 2026 às 19:30')).toBeVisible();
    await expect(page.getByText('R$ 12 por jogador')).toBeVisible();
    await expect(page.getByText('Rua das Flores, 123, Centro')).toBeVisible();
    await expect(page.getByRole('link', { name: /no mapa/ })).toHaveCount(0);
    await expect(page.getByText('Quadra do Parque')).toBeVisible();
    await snap(page, testInfo, '05b-waiting-room-details');
    // Editing keeps the summary on screen above the form, filled with the saved values.
    await page.getByRole('button', { name: 'Editar detalhes da partida' }).click();
    await expect(page.getByLabel('Local')).toHaveValue('Quadra do Parque');
    await snap(page, testInfo, '05c-details-form-and-summary');
    await page.getByRole('button', { name: 'Editar detalhes da partida' }).click();
  });

  await test.step('copy the invite with the match details', async () => {
    await page.getByRole('button', { name: 'Copiar link da sala' }).click();
    await expect(page.getByText('Convite copiado')).toBeVisible();
  });

  await test.step('create the game with players and priority', async () => {
    await page.getByRole('button', { name: /Criar partida com os jogadores/ }).click();
    await page.getByRole('button', { name: 'Criar partida', exact: true }).click();
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.getByRole('heading', { name: 'Jogadores', level: 1 })).toBeVisible();
    await expect(page.getByText('sábado, 5 de dezembro de 2026 às 19:30')).toBeVisible();
    await expect(page.getByText('Quadra do Parque')).toBeVisible();
    for (const name of ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa']) {
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
    // The waiting room has no priority star, so Ana is marked here, on the game page.
    await page.getByRole('button', { name: 'Marcar como prioridade' }).first().click();
    // The priority shows only as a filled star: one toggle reads "Remover prioridade".
    await expect(page.getByRole('button', { name: 'Remover prioridade' })).toHaveCount(1);
    await snap(page, testInfo, '06-game');
  });

  await test.step('add a player to the game', async () => {
    await addPlayer(page, 'Gabi');
    await snap(page, testInfo, '07-game-add-player');
  });

  await test.step('change players per team from 6 to 2 and keep it after a reload', async () => {
    await expect(playersPerTeam(page)).toHaveAttribute('aria-valuenow', '6');
    await expect(page.getByText('Total: 6 jogadores · 2 times')).toBeVisible();
    await expect(page.getByText('2 times de 3', { exact: true })).toBeVisible();
    for (let i = 0; i < 4; i += 1) {
      await page.getByRole('button', { name: 'Diminuir jogadores por time' }).click();
    }
    await expect(playersPerTeam(page)).toHaveAttribute('aria-valuenow', '2');
    await expect(page.getByText('Total: 6 jogadores · 3 times')).toBeVisible();
    await expect(page.getByText('3 times de 2', { exact: true })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.reload();
    await expect(playersPerTeam(page)).toHaveAttribute('aria-valuenow', '2');
    await expect(page.getByText('Gabi', { exact: true }).first()).toBeVisible();
  });

  await test.step('remove a player from the game', async () => {
    await page.getByRole('button', { name: 'Remover Elisa' }).click();
    await expect(page.getByText('Elisa', { exact: true })).toHaveCount(0);
  });

  await test.step('reorder by long press and drag on the card', async () => {
    const names = ['Ana', 'Bruno', 'Carla', 'Diego', 'Gabi'];
    expect(await playerOrder(page, names)).toEqual(names);
    await touchLongPressDrag(page, 2, 0);
    await expect
      .poll(() => playerOrder(page, names))
      .toEqual(['Carla', 'Ana', 'Bruno', 'Diego', 'Gabi']);
    await snap(page, testInfo, '08-after-touch-reorder');
  });

  await test.step('sort the teams and keep them after a reload', async () => {
    await page.getByRole('button', { name: 'Sortear Times' }).click();
    await expect(page).toHaveURL(/\/results\//);
    await expect(page.getByRole('heading', { name: 'Resultado dos Times' })).toBeVisible();
    await expect(page.getByText('Quadra do Parque')).toBeVisible();

    const verifyTeams = async () => {
      const teams = page.getByRole('article');
      await expect(teams).toHaveCount(3);
      const sizes = await teams.evaluateAll((cards) =>
        cards.map((card) => card.querySelectorAll('li').length)
      );
      // Teams fill to the chosen size one after another: 2 per team gives 2, 2 and 1.
      expect(sizes).toEqual([2, 2, 1]);
      // Ana is the only priority player. She is shuffled between the first two teams, the ones that
      // play the first match, so she is in Time 1 or Time 2 and never in Time 3.
      const firstMatch = teams
        .filter({ has: page.getByRole('heading', { name: 'Time 1' }) })
        .or(teams.filter({ has: page.getByRole('heading', { name: 'Time 2' }) }));
      await expect(firstMatch).toHaveCount(2);
      await expect(firstMatch.filter({ hasText: 'Ana' })).toHaveCount(1);
      // The list order decides the group: Gabi is last in the list, so she is in Time 3 on every draw.
      const timeThree = teams.filter({ has: page.getByRole('heading', { name: 'Time 3' }) });
      await expect(timeThree.filter({ hasText: 'Gabi' })).toHaveCount(1);
    };

    await verifyTeams();
    // The share bar has no copy button any more: the result goes out through WhatsApp or the device share.
    await expect(page.getByRole('button', { name: 'Copiar resultado como texto' })).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: 'Enviar resultado pelo WhatsApp' })
    ).toHaveAttribute('href', /wa\.me|whatsapp/);
    await expect(page.getByRole('button', { name: 'Página inicial' })).toBeVisible();
    await snap(page, testInfo, '09-results');
    await page.reload();
    await verifyTeams();
    await snap(page, testInfo, '10-results-after-reload');
  });
});

// One game for every gesture: the API allows 10 creations a minute and each test makes its own.
test('players move by long press and drag, by tapping the card and by keyboard', async ({
  page,
}) => {
  const names = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fabio', 'Gabi', 'Hugo', 'Iris'];
  const order = () => playerOrder(page, names);
  await openGameWithPlayers(page, names);
  await expect(page.getByRole('button', { name: 'Arrastar para reordenar jogador' })).toHaveCount(
    0
  );

  await test.step('long press and drag from anywhere on the card', async () => {
    await touchLongPressDrag(page, 2, 0);
    await expect.poll(order).toEqual(['Carla', 'Ana', 'Bruno', ...names.slice(3)]);
    await expect(moveSheet(page)).toHaveCount(0);
  });

  await test.step('a swipe on a card scrolls the page and neither drags nor opens the sheet', async () => {
    const before = await order();
    await moveCard(page, 4).scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    expect(scrollBefore).toBeGreaterThan(150);
    // A finger moving down drags the page content down, so the scroll position decreases.
    await touchSwipe(page, 4, 150);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(scrollBefore);
    expect(await order()).toEqual(before);
    await expect(moveSheet(page)).toHaveCount(0);
  });

  await test.step('tap a card, move the last player to the first position, then undo', async () => {
    const before = await order();
    await moveThroughSheet(page, 8, 1);
    await expect.poll(order).toEqual([before[8], ...before.slice(0, 8)]);
    await expect(page.getByText(`${before[8]} agora é a 1ª`)).toBeVisible();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect.poll(order).toEqual(before);
  });

  await test.step('keyboard: Enter opens the sheet, Escape closes it, a quick move reorders', async () => {
    const card = moveCard(page, 0);
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(moveSheet(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(moveSheet(page)).toHaveCount(0);
    await expect(card).toBeFocused();

    const before = await order();
    await page.keyboard.press('Space');
    await moveSheet(page).getByRole('button', { name: 'Descer 1' }).click();
    await expect.poll(order).toEqual([before[1], before[0], ...before.slice(2)]);
    await expect(
      page.getByRole('status').filter({ hasText: 'movido para a posição 2 de 9' })
    ).toBeAttached();
  });

  await test.step('arrow keys on the focused card still move a player one place', async () => {
    const before = await order();
    await moveCard(page, 0).focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(order).toEqual([before[1], before[0], ...before.slice(2)]);
  });
});

test('the waiting room reorders through the sheet and offers the priority star', async ({
  page,
}) => {
  const names = ['Ana', 'Bruno', 'Carla', 'Diego'];
  await openWaitingRoom(page);
  await addPlayers(page, names);
  await expect(page.getByRole('button', { name: 'Marcar como prioridade' })).toHaveCount(4);
  await moveThroughSheet(page, 3, 1);
  await expect.poll(() => playerOrder(page, names)).toEqual(['Diego', 'Ana', 'Bruno', 'Carla']);
});

test('unknown routes and a missing game show a not found state', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await page.goto('/nao-existe');
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  await snap(page, testInfo, '11-unknown-route');
  await page.getByRole('button', { name: 'Voltar ao início' }).click();
  await expect(page.getByRole('button', { name: 'Iniciar Partida' })).toBeVisible();

  await page.goto('/game/AAAAAAAAAAAAAAAAAAAAA');
  // A game that does not exist shows a not found state with a way back home.
  await expect(page.getByRole('heading', { name: 'Jogo não encontrado' })).toBeVisible();
  await snap(page, testInfo, '12-unknown-game');
  await page.getByRole('button', { name: 'Voltar ao início' }).click();
  await expect(page).toHaveURL(new RegExp('/$'));
  await expect(page.getByRole('button', { name: 'Iniciar Partida' })).toBeVisible();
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
