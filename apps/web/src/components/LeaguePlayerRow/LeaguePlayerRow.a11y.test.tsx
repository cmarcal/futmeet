import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LeaguePlayerRow } from './LeaguePlayerRow';

const noop = () => {};

describe('LeaguePlayerRow accessibility', () => {
  it.each([true, false])('has no violations with the picker open: %s', async (pickerOpen) => {
    const { container } = render(
      <ul>
        <LeaguePlayerRow
          player={{ id: 'p1', name: 'Ana', kind: 'rotating', role: null, position: 0 }}
          pickerOpen={pickerOpen}
          onPickerOpenChange={noop}
          onSetRole={noop}
          onToggleKind={noop}
          onRemove={noop}
        />
      </ul>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
