import { useState } from 'react';
import { cn } from '../../lib/utils';

export function LegendaryLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const [imgSrc, setImgSrc] = useState('/logo.png');
  const [failed, setFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      {!failed ? (
        <img
          src={imgSrc}
          alt="Legendary One logo"
          className="h-9 w-9 rounded-xl object-contain bg-white p-0.5 border border-sky-200 dark:border-slate-700 shrink-0"
          onError={() => {
            if (imgSrc === '/logo.png') {
              setImgSrc('https://www.legendaryone.in/logo.png');
            } else {
              setFailed(true);
            }
          }}
        />
      ) : (
        <div className="h-9 w-9 rounded-xl bg-sky-600 text-white font-black text-sm flex items-center justify-center shrink-0">
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            LEO ToyTrack
          </div>
          <div className="text-[10px] font-medium text-sky-700 dark:text-sky-300 truncate">
            Where Innovation Meets Excellence
          </div>
        </div>
      )}
    </div>
  );
}
