import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Layout } from './Layout';

describe('Layout accessibility', () => {
  it.each(['narrow', 'default', 'wide'] as const)(
    'should have no violations at the %s width',
    async (width) => {
      const { container } = render(
        <Layout width={width}>
          <h1>Título</h1>
        </Layout>
      );
      expect(await axe(container)).toHaveNoViolations();
    }
  );

  it('should expose one main landmark for the skip link', () => {
    render(<Layout>content</Layout>);
    expect(screen.getAllByRole('main')).toHaveLength(1);
  });
});
