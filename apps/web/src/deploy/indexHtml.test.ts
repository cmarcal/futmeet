import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import favicon from '../../public/favicon.svg?raw';

describe('index.html', () => {
  it('links the favicon that ships in public/', () => {
    expect(html).toContain('href="/favicon.svg"');
    expect(favicon).toContain('<svg');
  });

  it('declares a single description with English and Portuguese text', () => {
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain('Organize casual football pickup games');
    expect(html).toContain('Organize rachas de futebol');
  });

  it('offers pt_BR as an alternate locale', () => {
    expect(html).toContain('content="pt_BR"');
  });
});
