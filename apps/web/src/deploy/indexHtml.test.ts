import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import favicon from '../../public/favicon.svg?raw';

describe('index.html', () => {
  it('links the favicon that ships in public/', () => {
    expect(html).toContain('href="/favicon.svg"');
    expect(favicon).toContain('<svg');
  });

  it('draws the lime trophy mark from the home screen as the favicon', () => {
    expect(favicon).toContain('fill="#c6f432"');
    expect(favicon).toContain('stroke="#06160c"');
    expect(favicon).not.toContain('#2e7d32');
  });

  it('declares a single Portuguese description', () => {
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain('Organize rachas de futebol');
    expect(html).not.toContain('pickup');
    expect(html).not.toContain(' / ');
  });

  it('uses Portuguese for the language, title and Open Graph tags', () => {
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('<title>FutMeet - Organize sua pelada</title>');
    expect(html).toContain('property="og:title" content="FutMeet - Organize sua pelada"');
    expect(html).toContain(
      'content="Crie uma sala, confirme os jogadores e sorteie times equilibrados."'
    );
  });

  it('declares pt_BR as the only locale', () => {
    expect(html).toContain('property="og:locale" content="pt_BR"');
    expect(html).not.toContain('en_US');
    expect(html).not.toContain('og:locale:alternate');
  });
});
