'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, ExternalLink, Play } from 'lucide-react';
import { extractYouTubeVideoId } from '@/lib/format';

interface YoutubeRecipePreviewProps {
  youtubeUrls?: string[];
  foodName: string;
}

export function YoutubeRecipePreview({ youtubeUrls = [], foodName }: YoutubeRecipePreviewProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const validSlides = youtubeUrls
    .map((url) => ({ url, videoId: extractYouTubeVideoId(url) }))
    .filter((s): s is { url: string; videoId: string } => Boolean(s.videoId));

  useEffect(() => {
    setActiveIndex(0);
  }, [foodName, youtubeUrls.length]);

  if (validSlides.length === 0) {
    return null;
  }

  const safeIndex = activeIndex < validSlides.length ? activeIndex : 0;
  const current = validSlides[safeIndex];
  const total = validSlides.length;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % total);
  };

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 py-1.5 font-medium text-ink transition-colors hover:bg-paper"
        >
          <Play className="h-3 w-3" strokeWidth={1.5} />
          {expanded
            ? total > 1
              ? `Hide recipe videos (${total})`
              : 'Hide recipe video'
            : total > 1
              ? `Watch recipe videos (${total})`
              : 'Watch recipe video'}
          {expanded ? <ChevronUp className="h-3 w-3" strokeWidth={1.5} /> : <ChevronDown className="h-3 w-3" strokeWidth={1.5} />}
        </button>
      </div>

      {expanded && (
        <div className="overflow-hidden rounded-ferio border border-hairline bg-paper">
          <div className="aspect-video w-full bg-surface">
            <iframe
              key={current.videoId}
              src={`https://www.youtube-nocookie.com/embed/${current.videoId}`}
              title={`${foodName} recipe video ${safeIndex + 1}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full"
            />
          </div>

          <div className="flex items-center justify-between border-t border-hairline bg-paper px-3 py-2">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium tabular-nums text-ink">
                {String(safeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>
              <a
                href={current.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-ink-secondary hover:text-ink"
              >
                Open on YouTube
                <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
              </a>
            </div>

            {total > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous recipe video"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-paper text-ink transition-colors hover:bg-surface"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next recipe video"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-paper text-ink transition-colors hover:bg-surface"
                >
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
