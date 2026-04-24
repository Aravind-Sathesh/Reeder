'use client';

import React from 'react';
import { Article, Feed } from '@/lib/mock-data';
import { formatDistanceToNow } from 'date-fns';
import {
  X,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Type,
} from 'lucide-react';
import { useState, useRef, useEffect, useCallback } from 'react';
import { FeedIcon } from '@/components/feed-icon';
import { decodeHtml } from '@/lib/decode-html';

interface ArticleDetailProps {
  article: Article;
  feeds: Feed[];
  onClose: () => void;
  onToggleSave: (articleId: string) => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  canNavigate?: { prev: boolean; next: boolean };
}

type FontFamily = 'serif' | 'sans' | 'mono';
type FontSize = 'sm' | 'base' | 'lg' | 'xl' | '2xl';
type LineHeight = 'normal' | 'relaxed' | 'loose';

const READABILITY_STORAGE_KEY = 'reeder.readability.settings';

const isFontFamily = (value: unknown): value is FontFamily =>
  value === 'serif' || value === 'sans' || value === 'mono';

const isFontSize = (value: unknown): value is FontSize =>
  value === 'sm' ||
  value === 'base' ||
  value === 'lg' ||
  value === 'xl' ||
  value === '2xl';

const isLineHeight = (value: unknown): value is LineHeight =>
  value === 'normal' || value === 'relaxed' || value === 'loose';

export function ArticleDetail({
  article,
  feeds,
  onClose,
  onToggleSave,
  onNavigate,
  canNavigate = { prev: true, next: true },
}: ArticleDetailProps) {
  const feed = feeds.find((f) => f.id === article.feedId);
  const [fontFamily, setFontFamily] = useState<FontFamily>('sans');
  const [fontSize, setFontSize] = useState<FontSize>('base');
  const [lineHeight, setLineHeight] = useState<LineHeight>('relaxed');
  const [isReadabilityHydrated, setIsReadabilityHydrated] = useState(false);
  const [showReadabilityModal, setShowReadabilityModal] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const saved = window.localStorage.getItem(READABILITY_STORAGE_KEY);
    if (!saved) {
      setIsReadabilityHydrated(true);
      return;
    }

    try {
      const parsed = JSON.parse(saved) as Partial<{
        fontFamily: FontFamily;
        fontSize: FontSize;
        lineHeight: LineHeight;
      }>;

      if (isFontFamily(parsed.fontFamily)) setFontFamily(parsed.fontFamily);
      if (isFontSize(parsed.fontSize)) setFontSize(parsed.fontSize);
      if (isLineHeight(parsed.lineHeight)) setLineHeight(parsed.lineHeight);
    } catch {
      window.localStorage.removeItem(READABILITY_STORAGE_KEY);
    } finally {
      setIsReadabilityHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !isReadabilityHydrated) return;

    window.localStorage.setItem(
      READABILITY_STORAGE_KEY,
      JSON.stringify({ fontFamily, fontSize, lineHeight }),
    );
  }, [fontFamily, fontSize, lineHeight, isReadabilityHydrated]);

  const updateReadProgress = useCallback(() => {
    const contentEl = contentRef.current;
    if (!contentEl) return;

    const maxScroll = contentEl.scrollHeight - contentEl.clientHeight;
    const progressEl = progressFillRef.current;
    if (!progressEl) return;

    if (maxScroll <= 0) {
      progressEl.style.transform = 'scaleX(0)';
      return;
    }

    const progress = Math.min(1, Math.max(0, contentEl.scrollTop / maxScroll));
    progressEl.style.transform = `scaleX(${progress})`;
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(updateReadProgress);

    const handleResize = () => updateReadProgress();
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleResize);
    };
  }, [article.id, fontFamily, fontSize, lineHeight, updateReadProgress]);

  const fontFamilyClass = {
    serif: 'font-serif',
    sans: 'font-sans',
    mono: 'font-mono',
  }[fontFamily];
  const fontSizeClass = {
    sm: 'text-sm',
    base: 'text-base',
    lg: 'text-lg',
    xl: 'text-xl',
    '2xl': 'text-2xl',
  }[fontSize];
  const lineHeightClass = {
    normal: 'leading-normal',
    relaxed: 'leading-relaxed',
    loose: 'leading-loose',
  }[lineHeight];

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.touches[0].clientX);
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const diff = touchStart - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) {
      if (diff > 0 && canNavigate.next) onNavigate?.('next');
      else if (diff < 0 && canNavigate.prev) onNavigate?.('prev');
    }
    setTouchStart(null);
  };

  // ─── Markdown-lite renderer ──────────────────────────────────────────────
  const renderInline = (text: string): React.ReactNode[] => {
    // Handle **bold** and *italic*
    const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className='text-white font-semibold'>
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={i}>{part.slice(1, -1)}</em>;
      }
      return part;
    });
  };

  const renderContent = (raw: string): React.ReactNode => {
    // Normalise line endings, then split into blocks on blank lines
    const blocks = raw.replace(/\r\n/g, '\n').split(/\n{2,}/);

    // Track whether we've rendered at least one paragraph yet.
    // Headings are only valid mid-article (after body text), so we gate on this
    // to avoid subtitle/kicker lines at the top being promoted to headings.
    let seenParagraph = false;

    return (
      <div className='space-y-5'>
        {blocks.map((block, idx) => {
          const trimmed = block.trim();
          if (!trimmed) return null;

          if (seenParagraph) {
            // H1
            if (trimmed.startsWith('# ')) {
              return (
                <h2
                  key={idx}
                  className='text-xl font-bold text-white mt-8 mb-2'
                >
                  {renderInline(trimmed.slice(2))}
                </h2>
              );
            }
            // H2
            if (trimmed.startsWith('## ')) {
              return (
                <h3
                  key={idx}
                  className='text-lg font-semibold text-zinc-100 mt-6 mb-1'
                >
                  {renderInline(trimmed.slice(3))}
                </h3>
              );
            }
            // H3
            if (trimmed.startsWith('### ')) {
              return (
                <h4
                  key={idx}
                  className='text-base font-semibold text-zinc-200 mt-5 mb-1'
                >
                  {renderInline(trimmed.slice(4))}
                </h4>
              );
            }
          }

          // Skip leading # headings before any body text - Gemini always
          // repeats the article title as an H1 at the top of the content.
          if (trimmed.startsWith('# ')) return null;

          // Blockquote (allowed anywhere)
          if (trimmed.startsWith('> ')) {
            seenParagraph = true;
            return (
              <blockquote
                key={idx}
                className='border-l-2 border-zinc-600 pl-4 text-zinc-400 italic'
              >
                {renderInline(trimmed.slice(2))}
              </blockquote>
            );
          }

          // Regular paragraph - handle potential lists within the block
          seenParagraph = true;
          const lines = trimmed.split('\n');
          const elements: React.ReactNode[] = [];
          let currentList: string[] = [];
          let currentParagraphLines: string[] = [];

          const flushList = () => {
            if (currentList.length > 0) {
              elements.push(
                <ul
                  key={`list-${idx}-${elements.length}`}
                  className='space-y-1 mt-0 mb-3'
                >
                  {currentList.map((item, i) => (
                    <li key={i} className='flex gap-3 text-zinc-300'>
                      <span className='text-zinc-500 mt-1.5 shrink-0 text-[10px]'>
                        ●
                      </span>
                      <span className='flex-1 leading-relaxed'>
                        {renderInline(item)}
                      </span>
                    </li>
                  ))}
                </ul>,
              );
              currentList = [];
            }
          };

          const flushParagraph = () => {
            if (currentParagraphLines.length > 0) {
              elements.push(
                <p key={`p-${idx}-${elements.length}`}>
                  {currentParagraphLines.map((line, li) => (
                    <React.Fragment key={li}>
                      {li > 0 && <br />}
                      {renderInline(line)}
                    </React.Fragment>
                  ))}
                </p>,
              );
              currentParagraphLines = [];
            }
          };

          lines.forEach((line) => {
            const bulletMatch = line.trim().match(/^[*•-]\s+(.*)/);
            if (bulletMatch) {
              flushParagraph();
              currentList.push(bulletMatch[1]);
            } else {
              flushList();
              currentParagraphLines.push(line);
            }
          });
          flushList();
          flushParagraph();

          return <React.Fragment key={idx}>{elements}</React.Fragment>;
        })}
      </div>
    );
  };
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div
      className='absolute inset-0 bg-black z-50 flex flex-col overflow-hidden overflow-x-hidden'
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className='absolute top-0 left-0 right-0 z-10 pointer-events-none'
        style={{ paddingTop: 'var(--safe-area-inset-top)' }}
      >
        <div className='h-0.5 bg-zinc-900/90'>
          <div
            ref={progressFillRef}
            className='h-full bg-blue-500 origin-left will-change-transform'
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      </div>

      <div
        ref={contentRef}
        onScroll={updateReadProgress}
        className='flex-1 overflow-y-auto overflow-x-hidden w-full'
      >
        <div className='sticky top-0 z-20 px-4 pt-[max(0.75rem,var(--safe-area-inset-top))] pb-3 bg-black/95 backdrop-blur-xl border-b border-zinc-900/70'>
          <div className='flex items-center justify-between gap-3'>
            <button
              onClick={onClose}
              className='p-2 rounded-xl active:bg-zinc-900 transition-colors'
            >
              <ChevronLeft className='w-6 h-6 text-zinc-400' />
            </button>
            <div className='flex-1 min-w-0'>
              <div className='text-xs text-zinc-500 flex items-center gap-1.5'>
                <FeedIcon
                  icon={feed?.icon}
                  title={feed?.title}
                  className='w-4 h-4 shrink-0'
                />
                <span className='truncate'>{feed?.title}</span>
                <span className='shrink-0'>•</span>
                <span className='truncate'>
                  {formatDistanceToNow(new Date(article.publishedAt), {
                    addSuffix: true,
                  })}
                </span>
              </div>
            </div>
            <button
              onClick={() => setShowReadabilityModal(true)}
              className='p-2 rounded-xl active:bg-zinc-900 transition-colors'
            >
              <Type className='w-5 h-5 text-zinc-400' />
            </button>
          </div>
        </div>

        {/* Header */}
        <header className='px-4 pt-4 pb-4'>
          <h1 className='font-bold text-2xl text-white tracking-tight wrap-anywhere'>
            {decodeHtml(article.title)}
          </h1>
          {article.author && (
            <p className='text-sm text-zinc-500 mt-2 wrap-anywhere'>
              By {decodeHtml(article.author)}
            </p>
          )}
        </header>

        {/* Content */}
        <div className='px-5 py-6 w-full max-w-full overflow-x-hidden'>
          <div
            className={`${fontFamilyClass} ${fontSizeClass} ${lineHeightClass} text-zinc-300 wrap-anywhere max-w-full`}
          >
            {renderContent(article.content || article.description || '')}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className='border-t border-zinc-800/50 px-4 pt-4 pb-4 flex gap-3 shrink-0'>
        <button
          onClick={() => onToggleSave(article.id)}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border transition-colors font-medium ${article.saved ? 'bg-blue-500/10 border-blue-500/20 text-blue-500' : 'bg-[#111] border-zinc-800 text-zinc-300 active:bg-zinc-800'}`}
        >
          {article.saved ? (
            <>
              <BookmarkCheck className='w-5 h-5 fill-blue-500' />
              Saved
            </>
          ) : (
            <>
              <Bookmark className='w-5 h-5' />
              Save
            </>
          )}
        </button>
        <a
          href={article.link}
          target='_blank'
          rel='noopener noreferrer'
          className='flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white text-black active:bg-zinc-200 transition-colors font-medium'
        >
          <ExternalLink className='w-5 h-5' />
          Website
        </a>
      </div>

      {/* Readability Modal */}
      {showReadabilityModal && (
        <div
          className='fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4'
          onClick={() => setShowReadabilityModal(false)}
        >
          <div
            className='w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-[#111] border border-zinc-800 rounded-3xl space-y-4 p-5'
            onClick={(e) => e.stopPropagation()}
          >
            <div className='flex items-center justify-between mb-4'>
              <h2 className='text-lg font-semibold text-white'>
                Reading Options
              </h2>
              <button
                onClick={() => setShowReadabilityModal(false)}
                className='p-1 rounded-lg active:bg-zinc-800 transition-colors'
              >
                <X className='w-5 h-5 text-zinc-500' />
              </button>
            </div>
            <div>
              <label className='text-xs font-semibold text-zinc-500 mb-2 block'>
                Font Family
              </label>
              <div className='flex gap-2'>
                {(['serif', 'sans', 'mono'] as FontFamily[]).map((font) => (
                  <button
                    key={font}
                    onClick={() => setFontFamily(font)}
                    className={`flex-1 min-w-0 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${fontFamily === font ? 'bg-blue-500 text-white' : 'bg-[#1a1a1a] border border-zinc-800 text-zinc-300'}`}
                  >
                    {font === 'serif'
                      ? 'Serif'
                      : font === 'sans'
                        ? 'Sans'
                        : 'Mono'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className='text-xs font-semibold text-zinc-500 mb-2 block'>
                Font Size
              </label>
              <div className='flex gap-2'>
                {(['sm', 'base', 'lg', 'xl', '2xl'] as FontSize[]).map(
                  (size) => (
                    <button
                      key={size}
                      onClick={() => setFontSize(size)}
                      className={`flex-1 min-w-0 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${fontSize === size ? 'bg-blue-500 text-white' : 'bg-[#1a1a1a] border border-zinc-800 text-zinc-300'}`}
                    >
                      {size === 'sm'
                        ? 'S'
                        : size === 'base'
                          ? 'M'
                          : size === 'lg'
                            ? 'L'
                            : size === 'xl'
                              ? 'XL'
                              : 'XXL'}
                    </button>
                  ),
                )}
              </div>
            </div>
            <div>
              <label className='text-xs font-semibold text-zinc-500 mb-2 block'>
                Line Height
              </label>
              <div className='flex gap-2'>
                {(['normal', 'relaxed', 'loose'] as const).map((height) => (
                  <button
                    key={height}
                    onClick={() => setLineHeight(height)}
                    className={`flex-1 min-w-0 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors capitalize ${lineHeight === height ? 'bg-blue-500 text-white' : 'bg-[#1a1a1a] border border-zinc-800 text-zinc-300'}`}
                  >
                    {height}
                  </button>
                ))}
              </div>
            </div>
            <button
              onClick={() => setShowReadabilityModal(false)}
              className='w-full px-4 py-3 rounded-2xl bg-blue-500 text-white active:bg-blue-600 transition-colors font-medium mt-2'
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
