'use client';

import { useState, useEffect, useRef } from 'react';
import { Article, Feed } from '@/lib/mock-data';
import { supabase } from '@/lib/supabase';
import { BottomNav } from '@/components/bottom-nav';
import { FeedList } from '@/components/feed-list';
import { SavedArticles } from '@/components/saved-articles';
import { ManageFeeds } from '@/components/manage-feeds';
import { ArticleDetail } from '@/components/article-detail';
import { AnimatePresence, motion } from 'framer-motion';

type Tab = 'feed' | 'saved' | 'manage';
type ReadFilter = 'all' | 'unread' | 'read';
type ProcessedFilter = 'all' | 'processed';

const tabVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? '100%' : '-100%',
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? '-100%' : '100%',
    opacity: 0,
  }),
};

const detailVariants = {
  enter: (direction: number) =>
    direction === 0
      ? { y: 28, opacity: 0, scale: 0.985 }
      : { x: direction > 0 ? '100%' : '-100%', opacity: 1, scale: 1 },
  center: {
    x: 0,
    y: 0,
    opacity: 1,
    scale: 1,
  },
  exit: (direction: number) =>
    direction === 0
      ? { y: 20, opacity: 0, scale: 0.985 }
      : { x: direction > 0 ? '-100%' : '100%', opacity: 1, scale: 1 },
};

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>('feed');
  const [direction, setDirection] = useState(0);
  const [articles, setArticles] = useState<Article[]>([]);
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [processedFilter, setProcessedFilter] =
    useState<ProcessedFilter>('all');
  const [isLoadingArticles, setIsLoadingArticles] = useState(false);
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  const latestArticlesRequestRef = useRef(0);

  const fetchFeeds = async () => {
    const { data: feedsData } = await supabase.from('feeds').select('*');
    if (feedsData) {
      setFeeds(
        feedsData.map((f: any) => ({
          id: f.id,
          title: f.title || '',
          description: '',
          url: f.url,
          icon: f.favicon_url,
        })),
      );
    }
  };

  const fetchArticles = async () => {
    const requestId = latestArticlesRequestRef.current + 1;
    latestArticlesRequestRef.current = requestId;
    setIsLoadingArticles(true);
    const cleanedQuery = debouncedQuery.replace(/[%_,]/g, ' ').trim();
    let articlesQuery = supabase
      .from('articles')
      .select('*')
      .order('published_at', { ascending: false });

    if (activeTab === 'saved') {
      articlesQuery = articlesQuery.eq('is_saved', true);
    }
    if (readFilter === 'read') {
      articlesQuery = articlesQuery.eq('is_read', true);
    }
    if (readFilter === 'unread') {
      articlesQuery = articlesQuery.eq('is_read', false);
    }
    if (processedFilter === 'processed') {
      articlesQuery = articlesQuery.eq('is_processed', true);
    }
    if (cleanedQuery) {
      const searchValue = `%${cleanedQuery}%`;
      articlesQuery = articlesQuery.or(
        `title.ilike.${searchValue},content_snippet.ilike.${searchValue},content_processed.ilike.${searchValue}`,
      );
    }

    try {
      const { data: articlesData, error } = await articlesQuery;
      if (requestId !== latestArticlesRequestRef.current) {
        return;
      }

      if (error) {
        console.error('Failed to load articles', error);
        return;
      }

      if (articlesData) {
        setArticles(
          articlesData.map((a: any) => ({
            id: a.id,
            feedId: a.feed_id,
            title: a.title,
            description: a.content_snippet || '',
            content: a.content_processed || '',
            publishedAt: new Date(a.published_at),
            updatedAt: new Date(a.updated_at),
            link: a.url,
            read: a.is_read,
            saved: a.is_saved,
            isProcessed: a.is_processed,
          })),
        );
      }
    } finally {
      if (requestId === latestArticlesRequestRef.current) {
        setIsLoadingArticles(false);
      }
    }
  };

  useEffect(() => {
    fetchFeeds();
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storedRead = window.localStorage.getItem('reeder.filter.read');
    if (
      storedRead === 'all' ||
      storedRead === 'unread' ||
      storedRead === 'read'
    ) {
      setReadFilter(storedRead);
    }
    const storedProcessed = window.localStorage.getItem(
      'reeder.filter.processed',
    );
    if (storedProcessed === 'processed') {
      setProcessedFilter('processed');
    }
    setFiltersHydrated(true);
  }, []);
  useEffect(() => {
    if (!filtersHydrated || typeof window === 'undefined') return;
    window.localStorage.setItem('reeder.filter.read', readFilter);
    window.localStorage.setItem('reeder.filter.processed', processedFilter);
  }, [filtersHydrated, readFilter, processedFilter]);
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timeout);
  }, [searchQuery]);
  useEffect(() => {
    if (!filtersHydrated) return;
    fetchArticles();
  }, [activeTab, readFilter, processedFilter, debouncedQuery, filtersHydrated]);
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [articleDirection, setArticleDirection] = useState(0);
  const [readTimeout, setReadTimeout] = useState<NodeJS.Timeout | null>(null);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullProgress, setPullProgress] = useState(0);
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(
    null,
  );
  const activeScrollContainerRef = useRef<HTMLElement | null>(null);
  const canPullRefreshRef = useRef(false);

  const findPullRefreshContainer = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return null;
    return target.closest<HTMLElement>('[data-pull-refresh-scroll="true"]');
  };

  const handleTabChange = (newTab: Tab) => {
    if (newTab === activeTab) return;

    const tabs: Tab[] = ['feed', 'saved', 'manage'];
    const currentIdx = tabs.indexOf(activeTab);
    const newIdx = tabs.indexOf(newTab);
    setDirection(newIdx > currentIdx ? 1 : -1);

    if (newTab === 'saved') {
      setArticles([]);
    }

    setActiveTab(newTab);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (selectedArticle) return;

    const scrollContainer = findPullRefreshContainer(e.target);
    activeScrollContainerRef.current = scrollContainer;
    canPullRefreshRef.current =
      !!scrollContainer && scrollContainer.scrollTop <= 0 && !isRefreshing;

    setTouchStart({ x: e.touches[0].clientX, y: e.touches[0].clientY });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (selectedArticle) return;
    if (!touchStart) return;

    const scrollContainer = activeScrollContainerRef.current;
    if (!scrollContainer || isRefreshing) return;

    if (scrollContainer.scrollTop > 0) {
      canPullRefreshRef.current = false;
      return;
    }

    const xDiff = e.touches[0].clientX - touchStart.x;
    const yDiff = e.touches[0].clientY - touchStart.y;

    if (Math.abs(yDiff) <= Math.abs(xDiff) || yDiff <= 0) {
      if (pullProgress > 0) setPullProgress(0);
      return;
    }

    if (!canPullRefreshRef.current) return;

    const dragDistance = Math.max(0, yDiff - 8);
    setPullProgress(Math.min((dragDistance / 90) * 100, 100));

    if (e.cancelable) {
      e.preventDefault();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (selectedArticle) return;
    if (!touchStart) return;
    const xDiff = touchStart.x - e.changedTouches[0].clientX;
    const yDiff = e.changedTouches[0].clientY - touchStart.y;
    const shouldTriggerRefresh =
      canPullRefreshRef.current && pullProgress >= 58 && !isRefreshing;

    if (Math.abs(xDiff) > 50 && Math.abs(xDiff) > Math.abs(yDiff)) {
      const tabs: Tab[] = ['feed', 'saved', 'manage'];
      const currentIdx = tabs.indexOf(activeTab);
      if (xDiff > 0 && currentIdx < tabs.length - 1) {
        handleTabChange(tabs[currentIdx + 1]);
      } else if (xDiff < 0 && currentIdx > 0) {
        handleTabChange(tabs[currentIdx - 1]);
      }
    }

    if (shouldTriggerRefresh) {
      setIsRefreshing(true);
      supabase.functions
        .invoke('process-feeds', { body: { mode: 'enqueue_only' } })
        .then(({ data, error }) => {
          if (error) {
            console.error('process-feeds failed', error);
            return;
          }
          console.log('process-feeds response', data);
        })
        .finally(() => {
          fetchArticles().finally(() => {
            setIsRefreshing(false);
            setPullProgress(0);
          });
        });
    } else {
      setPullProgress(0);
    }

    activeScrollContainerRef.current = null;
    canPullRefreshRef.current = false;
    setTouchStart(null);
  };

  useEffect(() => {
    if (selectedArticle) {
      const timeout = setTimeout(async () => {
        if (!selectedArticle.read) {
          setArticles((prev) =>
            prev.map((a) =>
              a.id === selectedArticle.id ? { ...a, read: true } : a,
            ),
          );
          await supabase
            .from('articles')
            .update({ is_read: true })
            .eq('id', selectedArticle.id);
          await fetchArticles();
        }
      }, 10000);

      setReadTimeout(timeout);

      return () => {
        if (timeout) clearTimeout(timeout);
      };
    }
  }, [selectedArticle]);

  const handleToggleSave = async (articleId: string) => {
    const article = articles.find((a) => a.id === articleId);
    if (!article) return;
    const newSaved = !article.saved;
    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? { ...a, saved: newSaved } : a)),
    );

    if (selectedArticle?.id === articleId) {
      setSelectedArticle((prev) =>
        prev ? { ...prev, saved: newSaved } : null,
      );
    }
    await supabase
      .from('articles')
      .update({ is_saved: newSaved })
      .eq('id', articleId);
    await fetchArticles();
  };

  const handleToggleRead = async (articleId: string) => {
    const article = articles.find((a) => a.id === articleId);
    if (!article) return;
    const newRead = !article.read;
    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? { ...a, read: newRead } : a)),
    );
    await supabase
      .from('articles')
      .update({ is_read: newRead })
      .eq('id', articleId);
    await fetchArticles();
  };

  const handleAddFeed = async (newFeed: Omit<Feed, 'id'>) => {
    const { data } = await supabase
      .from('feeds')
      .insert([
        {
          url: newFeed.url,
          title: newFeed.title,
          favicon_url: newFeed.icon,
        },
      ])
      .select()
      .single();

    if (data) {
      setFeeds((prev) => [
        ...prev,
        {
          id: data.id,
          title: data.title || '',
          description: '',
          url: data.url,
          icon: data.favicon_url,
        },
      ]);
    }
  };

  const handleRemoveFeed = async (feedId: string) => {
    await supabase.from('feeds').delete().eq('id', feedId);
    setFeeds((prev) => prev.filter((f) => f.id !== feedId));
    setArticles((prev) => prev.filter((a) => a.feedId !== feedId));
  };

  const handleSelectArticle = (article: Article) => {
    setArticleDirection(0);
    setSelectedArticle(article);
  };

  const handleNavigateArticle = (navDirection: 'prev' | 'next') => {
    if (!selectedArticle) return;

    const currentIndex = articles.findIndex((a) => a.id === selectedArticle.id);
    let nextIndex = -1;

    if (navDirection === 'next' && currentIndex < articles.length - 1) {
      nextIndex = currentIndex + 1;
    } else if (navDirection === 'prev' && currentIndex > 0) {
      nextIndex = currentIndex - 1;
    }

    if (nextIndex !== -1) {
      setArticleDirection(navDirection === 'next' ? 1 : -1);
      setSelectedArticle(articles[nextIndex]);
    }
  };

  const getCanNavigate = () => {
    if (!selectedArticle) return { prev: false, next: false };
    const currentIndex = articles.findIndex((a) => a.id === selectedArticle.id);
    return {
      prev: currentIndex > 0,
      next: currentIndex < articles.length - 1,
    };
  };

  const handleCloseDetail = () => {
    setArticleDirection(0);
    setSelectedArticle(null);
    if (readTimeout) {
      clearTimeout(readTimeout);
      setReadTimeout(null);
    }
  };

  return (
    <main
      className='flex flex-col h-screen bg-background text-foreground overflow-hidden relative'
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Pull to refresh indicator */}
      {(pullProgress > 0 || isRefreshing) && (
        <div className='absolute top-0 left-0 right-0 z-50 flex justify-center'>
          <div
            className='h-1 bg-blue-500 transition-all duration-300 ease-out shadow-[0_0_8px_rgba(59,130,246,0.8)]'
            style={{
              width: isRefreshing ? '100%' : `${pullProgress}%`,
              opacity: isRefreshing ? 1 : pullProgress / 100,
            }}
          />
        </div>
      )}

      {/* Content with bottom padding for floating nav */}
      <div className='flex-1 overflow-hidden relative'>
        <AnimatePresence initial={false} custom={direction} mode='popLayout'>
          <motion.div
            key={activeTab}
            custom={direction}
            variants={tabVariants}
            initial='enter'
            animate='center'
            exit='exit'
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className='absolute inset-0 flex flex-col'
          >
            {activeTab === 'feed' && (
              <FeedList
                articles={articles}
                feeds={feeds}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                readFilter={readFilter}
                onReadFilterChange={setReadFilter}
                processedFilter={processedFilter}
                onProcessedFilterChange={setProcessedFilter}
                isLoading={isLoadingArticles}
                onSelectArticle={handleSelectArticle}
                onToggleSave={handleToggleSave}
                onToggleRead={handleToggleRead}
              />
            )}

            {activeTab === 'saved' && (
              <SavedArticles
                articles={articles}
                feeds={feeds}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                readFilter={readFilter}
                onReadFilterChange={setReadFilter}
                processedFilter={processedFilter}
                onProcessedFilterChange={setProcessedFilter}
                isLoading={isLoadingArticles}
                onSelectArticle={handleSelectArticle}
                onToggleSave={handleToggleSave}
                onToggleRead={handleToggleRead}
              />
            )}

            {activeTab === 'manage' && (
              <ManageFeeds
                feeds={feeds}
                onAddFeed={handleAddFeed}
                onRemoveFeed={handleRemoveFeed}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Navigation */}
      <div className='z-20 relative'>
        <BottomNav activeTab={activeTab} onTabChange={handleTabChange} />
      </div>

      <AnimatePresence initial={false} custom={articleDirection} mode='sync'>
        {selectedArticle && (
          <motion.div
            key={selectedArticle.id}
            custom={articleDirection}
            variants={detailVariants}
            initial='enter'
            animate='center'
            exit='exit'
            transition={{ type: 'spring', stiffness: 340, damping: 34 }}
            className='fixed inset-0 z-50'
          >
            <ArticleDetail
              article={selectedArticle}
              feeds={feeds}
              onClose={handleCloseDetail}
              onToggleSave={handleToggleSave}
              onNavigate={handleNavigateArticle}
              canNavigate={getCanNavigate()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
