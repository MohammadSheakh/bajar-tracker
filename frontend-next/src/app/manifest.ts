import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Bajar Tracker',
    short_name: 'Bajar',
    description: 'Memorise ingredient details, buying notes, and price history.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#111114',
    icons: [],
  };
}
