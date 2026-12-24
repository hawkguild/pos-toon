import React, { useState } from 'react';
import { UserRound } from 'lucide-react';

/** A user's picture, or an icon when there is none or it does not load. */
export const UserAvatar: React.FC<{ src?: string; alt?: string; className: string }> = ({ src, alt = '', className }) => {
  const [failedSrc, setFailedSrc] = useState<string>();

  if (!src || src === failedSrc) {
    return (
      <span
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        className={`${className} shrink-0 inline-flex items-center justify-center bg-slate-200 text-slate-600`}
      >
        <UserRound className="w-3/5 h-3/5" />
      </span>
    );
  }
  return <img src={src} alt={alt} onError={() => setFailedSrc(src)} className={className} />;
};
