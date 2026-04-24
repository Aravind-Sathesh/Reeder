'use client';

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';

type ReadFilter = 'all' | 'unread' | 'read';
type ProcessedFilter = 'all' | 'processed';

interface FilterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readFilter: ReadFilter;
  onReadFilterChange: (filter: ReadFilter) => void;
  processedFilter: ProcessedFilter;
  onProcessedFilterChange: (filter: ProcessedFilter) => void;
}

export function FilterModal({
  open,
  onOpenChange,
  readFilter,
  onReadFilterChange,
  processedFilter,
  onProcessedFilterChange,
}: FilterModalProps) {
  const handleReadChange = (value: string) => {
    if (value === 'all' || value === 'unread' || value === 'read') {
      onReadFilterChange(value);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='bg-[#0a0a0a] border border-zinc-800/50 text-white'>
        <DialogHeader>
          <DialogTitle>Filters</DialogTitle>
        </DialogHeader>
        <div className='space-y-6'>
          <div className='space-y-3'>
            <p className='text-xs font-semibold text-zinc-500 uppercase tracking-wide'>
              Read status
            </p>
            <RadioGroup value={readFilter} onValueChange={handleReadChange}>
              <label className='flex items-center gap-2 text-sm text-zinc-200'>
                <RadioGroupItem value='all' id='read-all' />
                <span>All</span>
              </label>
              <label className='flex items-center gap-2 text-sm text-zinc-200'>
                <RadioGroupItem value='unread' id='read-unread' />
                <span>Unread</span>
              </label>
              <label className='flex items-center gap-2 text-sm text-zinc-200'>
                <RadioGroupItem value='read' id='read-read' />
                <span>Read</span>
              </label>
            </RadioGroup>
          </div>
          <div className='flex items-center justify-between rounded-xl border border-zinc-800/50 bg-[#111] px-4 py-3'>
            <div>
              <p className='text-sm font-medium text-zinc-100'>
                Gemini processed
              </p>
              <p className='text-xs text-zinc-500'>
                Show only Gemini-enriched articles
              </p>
            </div>
            <Checkbox
              id='filter-processed'
              checked={processedFilter === 'processed'}
              onCheckedChange={(checked) =>
                onProcessedFilterChange(checked === true ? 'processed' : 'all')
              }
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <button className='w-full px-4 py-2.5 rounded-xl bg-blue-500 text-white active:bg-blue-600 transition-colors font-medium'>
              Done
            </button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
