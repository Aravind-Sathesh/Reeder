import React from 'react';

interface FeedIconProps {
  icon?: string;
  title?: string;
  className?: string;
}

export function FeedIcon({
  icon,
  title,
  className = 'w-6 h-6',
}: FeedIconProps) {
  const isUrl = icon?.startsWith('http') || icon?.startsWith('/');

  return (
    <div
      className={`shrink-0 flex items-center justify-center bg-white/90 border border-white/5 p-0.5 text-white rounded-xs overflow-hidden shadow-sm ${className}`}
    >
      {isUrl ? (
        <img
          src={icon}
          alt={title || 'Feed icon'}
          className='w-full h-full object-cover'
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ) : icon ? (
        <span className='text-xs leading-none'>{icon}</span>
      ) : (
        <span className='text-xs font-semibold leading-none'>
          {title?.charAt(0).toUpperCase() || 'R'}
        </span>
      )}
    </div>
  );
}
