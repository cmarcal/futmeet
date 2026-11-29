import styles from './Skeleton.module.css';

export type SkeletonVariant = 'text' | 'card' | 'circle';

export interface SkeletonProps {
  variant?: SkeletonVariant;
  className?: string;
}

export const Skeleton = ({ variant = 'text', className = '' }: SkeletonProps) => {
  const classes = [styles.skeleton, styles[variant], className].filter(Boolean).join(' ');
  return <div className={classes} aria-hidden="true" />;
};
