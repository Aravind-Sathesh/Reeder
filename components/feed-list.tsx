'use client';

import { Article, Feed } from '@/lib/mock-data';
import { formatDistanceToNow } from 'date-fns';
import { Bookmark, BookmarkCheck, SlidersHorizontal } from 'lucide-react';
import { FeedIcon } from '@/components/feed-icon';
import { FilterModal } from '@/components/filter-modal';
import { ArticleSkeletonCard } from '@/components/article-skeleton-card';
import { useRef, useState } from 'react';
import { decodeHtml } from '@/lib/decode-html';

const GeminiIcon = ({ className }: { className?: string }) => (
  <img
    src='/gemini.png'
    alt='Gemini'
    className={className}
    style={{ filter: 'grayscale(100%)', opacity: 0.3 }}
  />
);

type ReadFilter = 'all' | 'unread' | 'read';
type ProcessedFilter = 'all' | 'processed';

interface FeedListProps {
  articles: Article[];
  feeds: Feed[];
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  readFilter: ReadFilter;
  onReadFilterChange: (filter: ReadFilter) => void;
  processedFilter: ProcessedFilter;
  onProcessedFilterChange: (filter: ProcessedFilter) => void;
  isLoading?: boolean;
  onSelectArticle: (article: Article) => void;
  onToggleSave: (articleId: string) => void;
  onToggleRead: (articleId: string) => void;
}

export function FeedList({
  articles,
  feeds,
  searchQuery,
  onSearchQueryChange,
  readFilter,
  onReadFilterChange,
  processedFilter,
  onProcessedFilterChange,
  isLoading = false,
  onSelectArticle,
  onToggleSave,
  onToggleRead,
}: FeedListProps) {
  const sortedArticles = [...articles].sort(
    (a, b) =>
      new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  const isLongPressTriggered = useRef(false);
  const hasActiveFilters = readFilter !== 'all' || processedFilter !== 'all';
  const unreadCount = articles.filter((article) => !article.read).length;

  const startPress = (articleId: string, x: number, y: number) => {
    isLongPressTriggered.current = false;
    startPos.current = { x, y };
    timerRef.current = setTimeout(() => {
      isLongPressTriggered.current = true;
      onToggleRead(articleId);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(50);
      }
      timerRef.current = null;
      startPos.current = null;
    }, 500);
  };

  const cancelPress = (x?: number, y?: number) => {
    if (x !== undefined && y !== undefined && startPos.current) {
      if (
        Math.abs(x - startPos.current.x) < 10 &&
        Math.abs(y - startPos.current.y) < 10
      ) {
        return;
      }
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPos.current = null;
  };
  return (
    <div
      className='flex flex-col h-full'
      style={{ paddingTop: 'var(--safe-area-inset-top)' }}
    >
      <div className='px-5 pt-4 pb-3 shrink-0'>
        <div className='mb-3'>
          <h1 className='text-3xl font-bold tracking-tight'>Feed</h1>
          <p className='text-sm text-zinc-500 mt-1'>
            {unreadCount} unread • {articles.length} total
          </p>
        </div>
        <div className='flex items-center gap-2'>
          <input
            type='text'
            placeholder='Search articles...'
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            className='flex-1 px-4 py-2.5 rounded-xl bg-[#0a0a0a] border border-zinc-800/50 text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-600'
          />
          <button
            onClick={() => setIsFilterOpen(true)}
            className={`px-3.5 py-3.5 rounded-xl text-sm font-medium transition-colors ${hasActiveFilters ? 'bg-blue-500 text-white' : 'bg-[#0a0a0a] border border-zinc-800/50 text-zinc-400'}`}
            aria-label='Filters'
          >
            <SlidersHorizontal className='w-4 h-4' />
            <span className='sr-only'>Filters</span>
          </button>
        </div>
        <FilterModal
          open={isFilterOpen}
          onOpenChange={setIsFilterOpen}
          readFilter={readFilter}
          onReadFilterChange={onReadFilterChange}
          processedFilter={processedFilter}
          onProcessedFilterChange={onProcessedFilterChange}
        />
      </div>
      <div
        data-pull-refresh-scroll='true'
        className='flex-1 overflow-y-auto space-y-4 px-4 py-2 pb-32'
      >
        {isLoading && sortedArticles.length === 0 ? (
          <div className='space-y-4 pb-4'>
            {[1, 0.7, 0.45].map((opacity, index) => (
              <ArticleSkeletonCard key={index} opacity={opacity} />
            ))}
          </div>
        ) : sortedArticles.length === 0 ? (
          <div className='flex items-center justify-center h-full text-zinc-500'>
            <p>No articles yet. Add a feed to get started.</p>
          </div>
        ) : (
          sortedArticles.map((article) => {
            const feed = feeds.find((f) => f.id === article.feedId);
            const estimatedTime = Math.max(
              1,
              Math.ceil((article.content || article.description).length / 1000),
            );
            return (
              <article
                key={article.id}
                className={`relative group p-4 rounded-2xl bg-[#0a0a0a] border border-zinc-800/50 cursor-pointer transition-all active:scale-[0.98] select-none ${article.read ? 'opacity-50' : ''}`}
                onClick={(e) => {
                  if (isLongPressTriggered.current) {
                    e.preventDefault();
                    return;
                  }
                  onSelectArticle(article);
                }}
                onPointerDown={(e) =>
                  startPress(article.id, e.clientX, e.clientY)
                }
                onPointerMove={(e) => cancelPress(e.clientX, e.clientY)}
                onPointerUp={() => cancelPress()}
                onPointerCancel={() => cancelPress()}
                onContextMenu={(e) => e.preventDefault()}
                role='button'
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ')
                    onSelectArticle(article);
                }}
              >
                <div className='flex items-start justify-between gap-3'>
                  <div className='flex-1 min-w-0'>
                    <div className='flex items-center gap-2 mb-2'>
                      <FeedIcon
                        icon={feed?.icon}
                        title={feed?.title}
                        className='w-5 h-5'
                      />
                      <span className='text-xs text-zinc-500 font-medium'>
                        {feed?.title}
                      </span>
                    </div>
                    <h3 className='font-semibold text-zinc-100 line-clamp-2 text-[15px]'>
                      {decodeHtml(article.title)}
                    </h3>
                    <div className='flex items-center flex-wrap gap-x-2 gap-y-1 mt-2.5 text-xs text-zinc-600'>
                      {article.author && <span>{article.author}</span>}
                      {article.author && <span>•</span>}
                      <span>
                        {formatDistanceToNow(new Date(article.publishedAt), {
                          addSuffix: true,
                        })}
                      </span>
                      <span>•</span>
                      <span>{estimatedTime} min read</span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSave(article.id);
                    }}
                    className={`shrink-0 p-2 rounded-xl transition-colors ${article.saved ? 'bg-blue-500/10 text-blue-500' : 'active:bg-zinc-800 text-zinc-600'}`}
                  >
                    {article.saved ? (
                      <BookmarkCheck className='w-5 h-5 text-blue-500 fill-blue-500' />
                    ) : (
                      <Bookmark className='w-5 h-5' />
                    )}
                  </button>
                </div>
                {article.isProcessed && (
                  <div
                    className='absolute bottom-3 right-3 text-zinc-500/30'
                    title='Processed by Gemini'
                  >
                    <GeminiIcon className='w-5 h-5 mr-3 mb-2' />
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
