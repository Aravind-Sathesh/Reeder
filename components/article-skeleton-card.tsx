import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface ArticleSkeletonCardProps {
  opacity?: number;
  className?: string;
}

export function ArticleSkeletonCard({
  opacity = 1,
  className,
}: ArticleSkeletonCardProps) {
  return (
    <div
      className={cn(
        'p-4 rounded-2xl bg-[#0a0a0a] border border-zinc-800/50',
        className,
      )}
      style={{ opacity }}
    >
      <div className='flex items-start justify-between gap-3'>
        <div className='flex-1 min-w-0'>
          <div className='flex items-center gap-2 mb-2'>
            <Skeleton className='w-5 h-5 rounded-md bg-zinc-800' />
            <Skeleton className='h-3 w-28 bg-zinc-800' />
          </div>
          <Skeleton className='h-4 w-[92%] mb-2 bg-zinc-800' />
          <Skeleton className='h-4 w-[78%] mb-3 bg-zinc-800' />
          <div className='flex items-center gap-2'>
            <Skeleton className='h-3 w-24 bg-zinc-800' />
            <Skeleton className='h-3 w-14 bg-zinc-800' />
          </div>
        </div>
        <Skeleton className='w-9 h-9 rounded-xl bg-zinc-800' />
      </div>
    </div>
  );
}
