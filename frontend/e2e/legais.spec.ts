import { expect, test } from '@playwright/test';

import { semRolagemLateral, semViolacoesAxe, vigiarCsp } from './ajudantes';
import { simularApi } from './apiSimulada';

test.beforeEach(async ({ page }) => {
  await simularApi(page);
});

test.describe('Termos de uso e política de privacidade', () => {
  test('rodapé → termos → sumário leva à seção → política, sem CSP violada nem rolagem lateral', async ({ page }) => {
    const violacoes = await vigiarCsp(page);
    await page.goto('/');

    await page.getByRole('navigation', { name: 'Rodapé' }).getByRole('link', { name: 'Termos de uso' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Termos de uso da COE Serviços' })).toBeVisible();
    await expect(page.getByText('Vigente a partir de 11 de dezembro de 2026.')).toBeVisible();
    await semRolagemLateral(page);
    await semViolacoesAxe(page);

    await page
      .getByRole('navigation', { name: 'Nesta página' })
      .getByRole('link', { name: '10. Cancelamento pelo cliente' })
      .click();
    await expect(page.getByRole('heading', { name: '10. Cancelamento pelo cliente' })).toBeInViewport();

    await page.getByRole('main').getByRole('link', { name: 'Política de privacidade' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Política de privacidade da COE Serviços' })).toBeVisible();
    await semRolagemLateral(page);
    await semViolacoesAxe(page);
    expect(violacoes).toEqual([]);
  });
});
