import type { SVGAttributes } from 'react';

export interface GoalkeeperGloveIconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
  'aria-hidden'?: SVGAttributes<SVGSVGElement>['aria-hidden'];
}

/**
 * Goalkeeper glove. lucide-react has no glove, so this one follows its conventions: a 24px grid,
 * stroke-only paths in `currentColor`, round caps and joins, and the same props. Decorative: pair it
 * with a text label.
 */
export const GoalkeeperGloveIcon = ({
  size = 24,
  strokeWidth = 2,
  className,
  'aria-hidden': ariaHidden = true,
}: GoalkeeperGloveIconProps) => {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={ariaHidden}
      focusable="false"
      data-testid="goalkeeper-glove-icon"
    >
      <path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10" />
      <path d="M11 10V4a1.5 1.5 0 0 1 3 0v6" />
      <path d="M14 10V5.5a1.5 1.5 0 0 1 3 0V13" />
      <path d="M8 11 6.3 9.4a1.5 1.5 0 0 0-2.2 2L6 14.5" />
      <path d="M17 13v1a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4v-0.5" />
      <path d="M7 21h10" />
    </svg>
  );
};
