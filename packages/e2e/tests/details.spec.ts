import { expect, test } from '@playwright/test';
import { addPlayers, openWaitingRoom, snap, watchErrors } from './helpers';

test('match details set on the waiting room show on the game page', async ({ page }, testInfo) => {
  const errors = watchErrors(page);

  await test.step('open the waiting room with three players and no details', async () => {
    await openWaitingRoom(page);
    await addPlayers(page, ['Ana', 'Bruno', 'Carla']);
    await expect(page.getByRole('region', { name: 'Detalhes da partida' })).toHaveCount(1);
    await expect(page.getByRole('link', { name: /no mapa/ })).toHaveCount(0);
    await snap(page, testInfo, '10-waiting-room-no-details');
  });

  await test.step('fill and save the details', async () => {
    await page.getByRole('button', { name: 'Adicionar detalhes da partida' }).click();
    await page.getByLabel('Data').fill('2026-12-05');
    await page.getByLabel('Horário').fill('19:30');
    await page.getByLabel('Local').fill('Quadra do Parque');
    await page.getByLabel('Link do mapa').fill('https://maps.example.com/quadra');
    await page.getByLabel('Valor (R$)').fill('120');
    await page.getByRole('radio', { name: 'Total da partida' }).check();
    await snap(page, testInfo, '11-details-form');
    await page.getByRole('button', { name: 'Salvar detalhes da partida' }).click();

    await expect(page.getByText('sábado, 5 de dezembro de 2026 às 19:30')).toBeVisible();
    await expect(page.getByText('Quadra do Parque')).toBeVisible();
    await expect(page.getByText('R$ 120 no total · R$ 40 por jogador (3 jogadores)')).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Abrir Quadra do Parque no mapa' })
    ).toHaveAttribute('rel', 'noopener noreferrer');
    await snap(page, testInfo, '12-waiting-room-details');
  });

  await test.step('details survive a reload', async () => {
    await page.reload();
    await expect(page.getByText('Quadra do Parque')).toBeVisible();
  });

  await test.step('start the game and see the same details', async () => {
    await page.getByRole('button', { name: /Criar partida com os jogadores/ }).click();
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.getByRole('heading', { name: 'Jogadores', level: 1 })).toBeVisible();
    await expect(page.getByText('sábado, 5 de dezembro de 2026 às 19:30')).toBeVisible();
    await expect(page.getByText('Quadra do Parque')).toBeVisible();
    await expect(page.getByText('R$ 120 no total · R$ 40 por jogador (3 jogadores)')).toBeVisible();
    await snap(page, testInfo, '13-game-details');
  });

  expect(errors).toEqual([]);
});

test('a room without details starts a game with no details section', async ({ page }) => {
  await openWaitingRoom(page);
  await addPlayers(page, ['Ana', 'Bruno']);
  await page.getByRole('button', { name: /Criar partida com os jogadores/ }).click();
  await expect(page).toHaveURL(/\/game\//);
  await expect(page.getByRole('heading', { name: 'Jogadores' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Detalhes da partida' })).toHaveCount(0);
});
