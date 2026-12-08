import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LeagueSignInSheet } from './LeagueSignInSheet';

describe('LeagueSignInSheet accessibility', () => {
  it('has no violations when open', async () => {
    const { baseElement } = render(
      <LeagueSignInSheet open signInHref="/api/v1/auth/start" onClose={() => {}} />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
