const reaisFormat = (cents: number): Intl.NumberFormat =>
  new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

/** 12000 to "R$ 120", 1250 to "R$ 12,50". */
export const formatReais = (cents: number): string =>
  `R$ ${reaisFormat(cents).format(cents / 100)}`;

/** "2026-12-05" to "sábado, 5 de dezembro de 2026". The date has no time zone, so it is read as local. */
export const formatDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
};

/** Price per player as plain information: "R$ 12 por jogador". */
export const formatCost = (costPerPlayerCents: number): string =>
  `${formatReais(costPerPlayerCents)} por jogador`;
