/** Grades are kept as integer tenths: 7.5 is 75. The UI shows them with a comma, like "7,5". */
export const MAX_SCORE_TENTHS = 100;

const SCORE_TEXT = /^(\d{1,2})(?:[.,](\d))?$/;

/** 75 -> "7,5", 90 -> "9,0". */
export const formatTenths = (tenths: number): string =>
  `${Math.floor(tenths / 10)},${Math.abs(tenths % 10)}`;

export type ParsedScore = { ok: true; tenths: number | null } | { ok: false };

/** Reads what the owner typed. Blank means no grade (tenths null); anything else must be 0 to 10 with at most one decimal. */
export const parseScore = (text: string): ParsedScore => {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, tenths: null };
  const match = SCORE_TEXT.exec(trimmed);
  if (!match) return { ok: false };
  const tenths = Number(match[1]) * 10 + Number(match[2] ?? 0);
  if (tenths > MAX_SCORE_TENTHS) return { ok: false };
  return { ok: true, tenths };
};

export const MAX_STAT = 99;

export type ParsedCount = { ok: true; count: number | null } | { ok: false };

/** Reads goals or assists as typed. Blank means not recorded (null); otherwise a whole number from 0 to 99. */
export const parseCount = (text: string): ParsedCount => {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, count: null };
  if (!/^\d{1,2}$/.test(trimmed)) return { ok: false };
  const count = Number(trimmed);
  return count > MAX_STAT ? { ok: false } : { ok: true, count };
};

const SCORE_IN_PROGRESS = /^\d{1,2}[.,]$/;

/** A grade typed up to its separator, like "7," or "7.": not valid yet, but not wrong either while the owner is still typing. */
export const isScoreInProgress = (text: string): boolean => SCORE_IN_PROGRESS.test(text.trim());

/** "Ana", "Ana e Bruno", "Ana, Bruno e Carla". */
export const joinNames = (names: readonly string[]): string => {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
};
