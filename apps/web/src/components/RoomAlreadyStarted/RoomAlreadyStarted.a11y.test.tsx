import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { RoomAlreadyStarted } from './RoomAlreadyStarted';

describe('RoomAlreadyStarted accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <RoomAlreadyStarted gameId="abcdefghijklmnopqrstu" />
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
