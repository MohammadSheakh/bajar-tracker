'use client';

import { useState } from 'react';
import { Check, ExternalLink, Play, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { extractYouTubeVideoId } from '@/lib/format';
import type { YoutubeRecipeSuggestion } from '@/lib/types';

interface YoutubeRecipeFieldProps {
  foodName: string;
  values: string[];
  onChange: (urls: string[]) => void;
}

export function YoutubeRecipeField({ foodName, values, onChange }: YoutubeRecipeFieldProps) {
  const [draftUrl, setDraftUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<YoutubeRecipeSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchedFor, setSearchedFor] = useState('');

  const addUrl = (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    if (!extractYouTubeVideoId(trimmed)) {
      setUrlError('Enter a valid YouTube link (youtube.com or youtu.be).');
      return;
    }
    setUrlError(null);
    if (!values.includes(trimmed)) {
      onChange([...values, trimmed]);
    }
    setDraftUrl('');
  };

  const toggleUrl = (url: string) => {
    if (values.includes(url)) {
      onChange(values.filter((u) => u !== url));
    } else {
      onChange([...values, url]);
    }
  };

  const handleSuggest = async () => {
    const q = foodName.trim();
    if (!q) return;
    setLoading(true);
    setSearchedFor(q);
    try {
      const results = await api.suggestYoutube(q);
      setSuggestions(results);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  };

  const searchHref = foodName.trim()
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${foodName.trim()} recipe`)}`
    : null;

  return (
    <div className="space-y-2 border-t border-hairline pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
          Recipe videos {values.length > 0 ? `(${values.length})` : ''}
        </p>
        <div className="flex items-center gap-2">
          {searchHref && (
            <a
              href={searchHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-ink-secondary hover:text-ink"
            >
              Search YouTube
              <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
            </a>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={!foodName.trim() || loading}
            onClick={handleSuggest}
          >
            <Play className="h-3 w-3" strokeWidth={1.5} />
            {loading ? 'Finding...' : 'Suggest videos'}
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        <Input
          type="url"
          value={draftUrl}
          onChange={(e) => {
            setDraftUrl(e.target.value);
            if (urlError) setUrlError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addUrl(draftUrl);
            }
          }}
          placeholder="Paste YouTube recipe URL and add..."
        />
        <Button type="button" variant="secondary" onClick={() => addUrl(draftUrl)} disabled={!draftUrl.trim()}>
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          Add
        </Button>
      </div>

      {urlError && <p className="text-[11px] text-rose-700">{urlError}</p>}

      {values.length > 0 && (
        <div className="divide-y divide-hairline rounded-ferio border border-hairline bg-paper">
          {values.map((url, idx) => {
            const vid = extractYouTubeVideoId(url);
            return (
              <div key={url} className="flex items-center gap-2.5 p-2">
                {vid && (
                  <img
                    src={`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`}
                    alt={`Recipe video ${idx + 1}`}
                    className="h-9 w-14 shrink-0 rounded-[6px] border border-hairline object-cover"
                  />
                )}
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1 truncate text-xs text-ink hover:underline"
                >
                  {url}
                </a>
                <button
                  type="button"
                  onClick={() => onChange(values.filter((u) => u !== url))}
                  className="shrink-0 text-ink-secondary hover:text-ink"
                  aria-label="Remove video"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="divide-y divide-hairline rounded-ferio border border-hairline bg-paper">
          {suggestions.map((video) => {
            const selected = values.includes(video.url);
            return (
              <div key={video.videoId} className="flex items-center gap-2.5 p-2">
                <a href={video.url} target="_blank" rel="noreferrer" className="shrink-0">
                  <img
                    src={video.thumbnail}
                    alt={video.title}
                    className="h-10 w-16 rounded-[6px] border border-hairline object-cover"
                  />
                </a>
                <div className="min-w-0 flex-1">
                  <a
                    href={video.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-xs font-medium text-ink hover:underline"
                  >
                    {video.title}
                  </a>
                  <p className="truncate text-[11px] tabular-nums text-ink-secondary">
                    {video.channel}
                    {video.duration ? ` · ${video.duration}` : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  variant={selected ? 'primary' : 'secondary'}
                  onClick={() => toggleUrl(video.url)}
                >
                  {selected ? <Check className="h-3 w-3" strokeWidth={2} /> : <Plus className="h-3 w-3" strokeWidth={1.5} />}
                  {selected ? 'Added' : 'Add'}
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {!loading && searchedFor && suggestions.length === 0 && (
        <p className="text-[11px] text-ink-secondary">
          No video suggestions loaded for &ldquo;{searchedFor}&rdquo;. Paste a YouTube link or use Search YouTube above.
        </p>
      )}
    </div>
  );
}
