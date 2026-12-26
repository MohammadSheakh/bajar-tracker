export function extractYouTubeVideoId(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      return parsed.pathname.slice(1).split('/')[0] || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'shorts' || parts[0] === 'embed') return parts[1] || null;
    }
  } catch {
    return null;
  }
  return null;
}

export function formatPrice(item: {
  lastPrice?: number | null;
  priceUnit?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
}): string | null {
  const parts: string[] = [];
  if (item.lastPrice != null) {
    parts.push(`৳${item.lastPrice}${item.priceUnit ? `/${item.priceUnit}` : ''}`);
  }
  if (item.minPrice != null && item.maxPrice != null) {
    parts.push(`৳${item.minPrice}–${item.maxPrice}`);
  }
  return parts.length ? parts.join(' · ') : null;
}

