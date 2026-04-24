'use client';

import { Feed } from '@/lib/mock-data';
import { Plus, Trash2, ExternalLink, Download, X } from 'lucide-react';
import { useState } from 'react';
import { FeedIcon } from '@/components/feed-icon';

interface ManageFeedsProps {
  feeds: Feed[];
  onAddFeed?: (feed: Omit<Feed, 'id'>) => void;
  onRemoveFeed?: (feedId: string) => void;
}

export function ManageFeeds({
  feeds,
  onAddFeed,
  onRemoveFeed,
}: ManageFeedsProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFeed, setNewFeed] = useState({
    title: '',
    description: '',
    url: '',
    icon: '',
  });

  const handleAddFeed = (e: React.FormEvent) => {
    e.preventDefault();
    if (newFeed.title && newFeed.url) {
      onAddFeed?.(newFeed);
      setNewFeed({ title: '', description: '', url: '', icon: '' });
      setShowAddForm(false);
    }
  };

  const handleExportFeeds = () => {
    const opmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>RSS Reader Feeds</title>
    <dateCreated>${new Date().toISOString()}</dateCreated>
  </head>
  <body>
    ${feeds.map((f) => `<outline type="rss" text="${f.title}" xmlUrl="${f.url}" />`).join('\n    ')}
  </body>
</opml>`;
    const el = document.createElement('a');
    el.setAttribute(
      'href',
      `data:text/plain;charset=utf-8,${encodeURIComponent(opmlContent)}`,
    );
    el.setAttribute('download', 'feeds.opml');
    el.style.display = 'none';
    document.body.appendChild(el);
    el.click();
    document.body.removeChild(el);
  };

  return (
    <div
      className='flex flex-col h-full'
      style={{ paddingTop: 'var(--safe-area-inset-top)' }}
    >
      {/* Controls and Header */}
      <div className='px-5 pt-4 pb-3 shrink-0'>
        <div className='flex items-start justify-between gap-2 mb-3'>
          <div>
            <h1 className='text-3xl font-bold tracking-tight'>Settings</h1>
            <p className='text-sm text-zinc-500 mt-1'>
              Manage {feeds.length} feed{feeds.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className='flex items-center gap-2 mt-1'>
            <button
              onClick={handleExportFeeds}
              className='p-2.5 rounded-xl bg-[#111] border border-zinc-800 text-zinc-400 active:bg-zinc-800 transition-colors'
              title='Export feeds as OPML'
            >
              <Download className='w-5 h-5' />
            </button>
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className='p-2.5 rounded-xl bg-blue-500 text-white active:bg-blue-600 transition-colors'
              title='Add new feed'
            >
              <Plus className='w-5 h-5' />
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddFeed}
            className='space-y-3 p-4 rounded-2xl bg-[#0a0a0a] border border-zinc-800/50'
          >
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Feed Title
              </label>
              <input
                type='text'
                placeholder='e.g., Tech News'
                value={newFeed.title}
                onChange={(e) =>
                  setNewFeed({ ...newFeed, title: e.target.value })
                }
                className='w-full px-3 py-2.5 rounded-xl bg-[#111] border border-zinc-800 text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-600'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Feed URL
              </label>
              <input
                type='url'
                placeholder='https://example.com/feed.xml'
                value={newFeed.url}
                onChange={(e) =>
                  setNewFeed({ ...newFeed, url: e.target.value })
                }
                className='w-full px-3 py-2.5 rounded-xl bg-[#111] border border-zinc-800 text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-600'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Icon URL (optional)
              </label>
              <input
                type='url'
                placeholder='https://example.com/favicon.ico'
                value={newFeed.icon}
                onChange={(e) =>
                  setNewFeed({ ...newFeed, icon: e.target.value })
                }
                className='w-full px-3 py-2.5 rounded-xl bg-[#111] border border-zinc-800 text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-600'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Description (optional)
              </label>
              <input
                type='text'
                placeholder='Brief description'
                value={newFeed.description}
                onChange={(e) =>
                  setNewFeed({ ...newFeed, description: e.target.value })
                }
                className='w-full px-3 py-2.5 rounded-xl bg-[#111] border border-zinc-800 text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-600'
              />
            </div>
            <div className='flex gap-2 pt-1'>
              <button
                type='submit'
                className='flex-1 px-4 py-2.5 rounded-xl bg-blue-500 text-white active:bg-blue-600 transition-colors font-medium text-sm'
              >
                Add Feed
              </button>
              <button
                type='button'
                onClick={() => setShowAddForm(false)}
                className='flex-1 px-4 py-2.5 rounded-xl bg-[#111] border border-zinc-800 text-zinc-300 active:bg-zinc-800 transition-colors font-medium text-sm'
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Content */}
      <div
        data-pull-refresh-scroll='true'
        className='flex-1 overflow-y-auto px-4 py-2 pb-32'
      >
        {feeds.length === 0 ? (
          <div className='flex flex-col items-center justify-center h-full text-zinc-500'>
            <p className='font-medium mb-1'>No feeds yet</p>
            <p className='text-sm'>Click the + button to add your first feed</p>
          </div>
        ) : (
          <div className='space-y-2 pb-4'>
            {feeds.map((feed) => (
              <div
                key={feed.id}
                className='p-4 rounded-2xl bg-[#0a0a0a] border border-zinc-800/50 transition-colors'
              >
                <div className='flex items-start justify-between gap-3'>
                  <div className='flex-1 min-w-0'>
                    <div className='flex items-center gap-3 mb-1'>
                      <FeedIcon
                        icon={feed.icon}
                        title={feed.title}
                        className='w-6 h-6'
                      />
                      <h3 className='font-semibold text-zinc-100'>
                        {feed.title}
                      </h3>
                    </div>
                    {feed.description && (
                      <p className='text-sm text-zinc-500 line-clamp-1 mb-2'>
                        {feed.description}
                      </p>
                    )}
                    <a
                      href={feed.url}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='inline-flex items-center gap-1 text-xs text-zinc-400 active:text-white transition-colors'
                    >
                      View Feed <ExternalLink className='w-3 h-3' />
                    </a>
                  </div>
                  {onRemoveFeed && (
                    <button
                      onClick={() => onRemoveFeed(feed.id)}
                      className='shrink-0 p-2 rounded-xl active:bg-red-500/10 transition-colors'
                      title='Remove feed'
                    >
                      <Trash2 className='w-5 h-5 text-red-400' />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
