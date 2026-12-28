import { cn } from '@/utils/cn';

const AVATAR_PALETTE = [
  'bg-primary-100 text-primary-dark dark:text-primary',
  'bg-success-bg text-success',
  'bg-info-bg text-info',
  'bg-warning-bg text-warning',
];

const SIZE_CLASSES = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-12 w-12 text-lg',
  lg: 'h-16 w-16 text-2xl',
  xl: 'h-20 w-20 text-3xl',
} as const;

function avatarTone(name: string): string {
  const total = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_PALETTE[total % AVATAR_PALETTE.length];
}

export function ChildAvatar({
  name,
  photoDataUrl,
  size = 'md',
  className,
}: {
  name: string;
  photoDataUrl?: string;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold',
        SIZE_CLASSES[size],
        !photoDataUrl && avatarTone(name),
        className,
      )}
    >
      {photoDataUrl ? (
        <img
          src={photoDataUrl}
          alt=""
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        name.slice(0, 1).toUpperCase() || '?'
      )}
    </span>
  );
}
