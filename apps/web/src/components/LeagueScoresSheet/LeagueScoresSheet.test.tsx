import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeagueScoresSheet, type LeagueScoresSheetProps } from './LeagueScoresSheet';
import css from './LeagueScoresSheet.module.css?raw';

const rows = [
  { playerId: 'p1', name: 'Lucas S.', valueTenths: 80, goals: null, assists: null, editable: true },
  { playerId: 'p2', name: 'Ana', valueTenths: null, goals: null, assists: null, editable: true },
  { playerId: 'p3', name: 'Bruno', valueTenths: 85, goals: null, assists: null, editable: true },
  { playerId: 'p4', name: 'Fabio', valueTenths: 60, goals: null, assists: null, editable: false },
];

const setup = (props: Partial<LeagueScoresSheetProps> = {}) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <LeagueScoresSheet
      open
      roundNumber={3}
      rows={rows}
      isPending={false}
      errorMessage={null}
      onSave={onSave}
      onClose={onClose}
      {...props}
    />
  );
  return { onSave, onClose, ...view };
};

const field = (name: string) => screen.getByRole('textbox', { name: `Nota de ${name}` });

describe('LeagueScoresSheet', () => {
  it.each([
    [['Fabio'], 'Fabio jogou como rotativo, sem nota.'],
    [['Fabio', 'Gil'], 'Fabio e Gil jogaram como rotativos, sem nota.'],
    [['Fabio', 'Gil', 'Hugo'], 'Fabio, Gil e Hugo jogaram como rotativos, sem nota.'],
  ])('notes the rotating players %j', (rotatingNames, text) => {
    setup({ rotatingNames });
    expect(screen.getByText(text)).toBeVisible();
  });

  it('shows no note without rotating players', () => {
    setup();
    expect(screen.queryByText(/rotativo/)).not.toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the title, the text and a prefilled input per editable player', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Notas da rodada 3' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(
      'Uma nota de 0 a 10 para cada fixo que jogou. Pode usar uma casa decimal, como 7,5. Deixe em branco quem não for avaliado. Gols e assistências são opcionais e só valem para quem tem nota.'
    );
    expect(field('Lucas S.')).toHaveValue('8,0');
    expect(field('Ana')).toHaveValue('');
    expect(field('Ana')).toHaveAttribute('placeholder', 'sem nota');
    expect(field('Ana')).toHaveAttribute('inputmode', 'decimal');
    expect(field('Bruno')).toHaveValue('8,5');
  });

  it('shows a player who is no longer regular as read-only text', () => {
    setup();
    expect(screen.getByText('Fabio')).toBeInTheDocument();
    expect(screen.getByText('6,0')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Nota de Fabio' })).not.toBeInTheDocument();
  });

  it('sends only the changed grades', async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.type(field('Ana'), '7.5');
    await user.clear(field('Lucas S.'));
    await user.type(field('Lucas S.'), '9');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(onSave).toHaveBeenCalledWith([
      { playerId: 'p1', valueTenths: 90, goals: null, assists: null },
      { playerId: 'p2', valueTenths: 75, goals: null, assists: null },
    ]);
  });

  it('sends null for a cleared grade', async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.clear(field('Bruno'));
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(onSave).toHaveBeenCalledWith([
      { playerId: 'p3', valueTenths: null, goals: null, assists: null },
    ]);
  });

  it('does not count a different spelling of the same grade as a change', async () => {
    const user = userEvent.setup();
    const { onSave, onClose } = setup();
    await user.clear(field('Lucas S.'));
    await user.type(field('Lucas S.'), '8');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('prefills goals and assists and sends the whole row when only a stat changes', async () => {
    const user = userEvent.setup();
    const { onSave } = setup({
      rows: [
        {
          playerId: 'p1',
          name: 'Lucas S.',
          valueTenths: 80,
          goals: 2,
          assists: null,
          editable: true,
        },
      ],
    });
    expect(screen.getByRole('textbox', { name: 'Gols de Lucas S.' })).toHaveValue('2');
    expect(screen.getByRole('textbox', { name: 'Assistências de Lucas S.' })).toHaveValue('');
    await user.type(screen.getByRole('textbox', { name: 'Assistências de Lucas S.' }), '1');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(onSave).toHaveBeenCalledWith([
      { playerId: 'p1', valueTenths: 80, goals: 2, assists: 1 },
    ]);
  });

  it('clearing a goals field sends null, and 0 is kept as 0', async () => {
    const user = userEvent.setup();
    const { onSave } = setup({
      rows: [
        { playerId: 'p1', name: 'Lucas S.', valueTenths: 80, goals: 2, assists: 1, editable: true },
      ],
    });
    await user.clear(screen.getByRole('textbox', { name: 'Gols de Lucas S.' }));
    await user.clear(screen.getByRole('textbox', { name: 'Assistências de Lucas S.' }));
    await user.type(screen.getByRole('textbox', { name: 'Assistências de Lucas S.' }), '0');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(onSave).toHaveBeenCalledWith([
      { playerId: 'p1', valueTenths: 80, goals: null, assists: 0 },
    ]);
  });

  it.each(['-1', '1,5', '100', 'x'])('blocks save and flags %j typed as goals', async (text) => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Gols de Lucas S.' }), text);
    expect(screen.getByRole('textbox', { name: 'Gols de Lucas S.' })).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Salvar notas' })).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('blocks goals or assists for a player without a grade', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByRole('textbox', { name: 'Gols de Ana' }), '1');
    expect(field('Ana')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Salvar notas' })).toBeDisabled();
    await user.type(field('Ana'), '7');
    expect(screen.getByRole('button', { name: 'Salvar notas' })).toBeEnabled();
  });

  it('shows the stats of a player who is no longer regular, without inputs', () => {
    setup({
      rows: [
        { playerId: 'p4', name: 'Fabio', valueTenths: 60, goals: 3, assists: 1, editable: false },
      ],
    });
    expect(screen.queryByRole('textbox', { name: 'Gols de Fabio' })).not.toBeInTheDocument();
    expect(screen.getByText('3')).toBeVisible();
    expect(screen.getByText('1')).toBeVisible();
  });

  it('names every invalid player as soon as it is typed, before any save', async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.type(field('Ana'), '11');
    await user.clear(field('Bruno'));
    await user.type(field('Bruno'), '7,55');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Use uma nota de 0 a 10, com no máximo uma casa decimal, e gols e assistências de 0 a 99 (gols e assistências precisam de nota). Confira Ana e Bruno.'
    );
    expect(field('Ana')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Bruno')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Lucas S.')).toHaveAttribute('aria-invalid', 'false');
  });

  it('marks an input the moment it is wrong and clears the mark when it is fixed', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(field('Ana'), 'x');
    expect(field('Ana')).toHaveAttribute('aria-invalid', 'true');
    await user.clear(field('Ana'));
    expect(field('Ana')).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('flags 70 right away and accepts 7 after the extra digit is removed', async () => {
    const user = userEvent.setup();
    setup();
    await user.clear(field('Lucas S.'));
    await user.type(field('Lucas S.'), '70');
    expect(field('Lucas S.')).toHaveAttribute('aria-invalid', 'true');
    await user.type(field('Lucas S.'), '{Backspace}');
    expect(field('Lucas S.')).toHaveAttribute('aria-invalid', 'false');
  });

  it('does not flag a grade that is only typed up to the comma', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(field('Ana'), '7,');
    expect(field('Ana')).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.type(field('Ana'), '5');
    expect(field('Ana')).toHaveAttribute('aria-invalid', 'false');
  });

  it('disables Salvar notas while any grade is wrong or unfinished, and sends nothing', async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    const save = screen.getByRole('button', { name: 'Salvar notas' });
    expect(save).toBeEnabled();
    await user.type(field('Ana'), '7,');
    expect(save).toBeDisabled();
    await user.type(field('Ana'), '5');
    expect(save).toBeEnabled();
    await user.clear(field('Bruno'));
    await user.type(field('Bruno'), '11');
    expect(save).toBeDisabled();
    await user.click(save);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('shows a server error inside the sheet as an alert', () => {
    setup({ errorMessage: 'Algo deu errado.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado.');
  });

  it('shows a pending state and blocks every action', async () => {
    const user = userEvent.setup();
    const { onSave, onClose } = setup({ isPending: true });
    const save = screen.getByRole('button', { name: 'Salvar notas' });
    expect(save).toBeDisabled();
    expect(save).toHaveTextContent('Salvando...');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(field('Ana')).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes with Cancelar, Escape and the scrim', async () => {
    const user = userEvent.setup();
    const { onClose, container } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.keyboard('{Escape}');
    await user.click(container.querySelector('[aria-hidden="true"]') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('focuses the first input and keeps Tab inside the sheet', async () => {
    const user = userEvent.setup();
    setup();
    expect(field('Lucas S.')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await user.tab();
    expect(field('Lucas S.')).toHaveFocus();
  });

  it('returns focus to the opener when it closes', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { rerender } = setup();
    rerender(
      <LeagueScoresSheet
        open={false}
        roundNumber={3}
        rows={rows}
        isPending={false}
        errorMessage={null}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('gives the column labels the width of the rows, so they sit over their inputs', () => {
    // A shrink-to-fit header gets centered in the sheet and its labels land one column to the left.
    expect(css).toMatch(/\.head \{[^}]*display: flex;[^}]*width: 100%;/);
  });

  it('adds only its own classes and uses tokens only', () => {
    expect(css).not.toContain('composes:');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/font-size:\s*\d/);
  });
});

describe('LeagueScoresSheet read-only', () => {
  it('shows the grades in disabled fields, with the closed-round tag and a single Fechar button', async () => {
    const user = userEvent.setup();
    const { onClose, onSave } = setup({ readOnly: true });
    expect(screen.getByRole('dialog', { name: 'Notas da rodada 3' })).toBeVisible();
    expect(screen.getByText('Rodada encerrada · só leitura')).toBeVisible();
    expect(field('Lucas S.')).toBeDisabled();
    expect(field('Lucas S.')).toHaveValue('8,0');
    expect(field('Ana')).toBeDisabled();
    expect(screen.getByText('6,0')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Salvar notas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps the focus on Fechar, traps Tab and closes with Escape', async () => {
    const user = userEvent.setup();
    const { onClose } = setup({ readOnly: true });
    const close = screen.getByRole('button', { name: 'Fechar' });
    expect(close).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows neither the tag nor Fechar when editable', () => {
    setup();
    expect(screen.queryByText('Rodada encerrada · só leitura')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument();
  });
});
