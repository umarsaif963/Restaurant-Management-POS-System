import { useState } from 'react';
import { getInitials } from '@/utils/user';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  /** Size classes for the square avatar box, e.g. `h-16 w-16 text-lg`. */
  className?: string;
  /** Ring classes, e.g. `ring-4 ring-clay-50`. */
  ringClassName?: string;
}

/**
 * Shared user avatar. Shows the uploaded profile picture when present and
 * falls back to a branded default avatar with the user's initials when there
 * is no image or the image fails to load.
 */
export function UserAvatar({
  name,
  avatarUrl,
  className = 'h-10 w-10 text-sm',
  ringClassName = 'ring-1 ring-clay-600/20',
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(avatarUrl) && failedUrl !== avatarUrl;

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-clay-500 to-clay-700 font-bold tracking-tight text-white shadow-sm ${className} ${ringClassName}`}
    >
      {showImage ? (
        <img
          src={avatarUrl ?? undefined}
          alt={`${name}'s profile picture`}
          className="h-full w-full object-cover"
          onError={() => setFailedUrl(avatarUrl ?? null)}
        />
      ) : (
        <span aria-hidden="true">{getInitials(name) || '?'}</span>
      )}
    </span>
  );
}
