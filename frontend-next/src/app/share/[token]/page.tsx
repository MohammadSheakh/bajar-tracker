'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { StarRatingSummary } from '@/components/star-rating';
import { YoutubeRecipePreview } from '@/components/youtube-recipe-preview';
import { Button } from '@/components/ui/button';
import { api, getStoredToken } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import type { AuthUser, SharedFoodResponse } from '@/lib/types';

export default function SharedFoodPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || '';

  const [food, setFood] = useState<SharedFoodResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFoodId, setSavedFoodId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setError(null);
    api
      .getSharedFood(token)
      .then(setFood)
      .catch((err: any) => setError(err?.message || 'Shared food not found or no longer available.'))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    const jwt = getStoredToken();
    if (!jwt) return;
    api
      .getMe()
      .then(setUser)
      .catch(() => {
        api.logout();
        setUser(null);
      });
  }, []);

  const handleGoogleCredential = async (idToken: string) => {
    setAuthSubmitting(true);
    setError(null);
    try {
      const res = await api.loginWithGoogle(idToken);
      setUser(res.user);
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed. Try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveToMyList = async () => {
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await api.saveSharedFood(token);
      setSavedFoodId(saved.id);
    } catch (err: any) {
      setError(err?.message || 'Could not save this food to your account. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-paper px-4 pb-20">
      <header className="flex items-center justify-between border-b border-hairline py-4">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          বাজার ট্র্যাকার
        </Link>
        <span className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">Shared food</span>
      </header>

      {loading ? (
        <p className="py-16 text-center text-sm text-ink-secondary">Loading shared food...</p>
      ) : error && !food ? (
        <div className="py-16 text-center">
          <p className="text-sm text-ink-secondary">{error}</p>
          <Link href="/" className="mt-4 inline-block">
            <Button variant="secondary">Go to Bajar Tracker</Button>
          </Link>
        </div>
      ) : food ? (
        <>
          <section className="border-b border-hairline py-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
              Shared by {food.ownerName}
              {food.taxonomyName ? ` · ${food.taxonomyName}` : ''}
            </p>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <h1 className="text-xl font-semibold tracking-tight text-ink">{food.name}</h1>
              <div className="flex shrink-0 items-center gap-3">
                {(food.ratingCount ?? 0) > 0 && (
                  <StarRatingSummary averageRating={food.averageRating} ratingCount={food.ratingCount} />
                )}
                <span className="text-xs tabular-nums text-ink-secondary">
                  {food.ingredients.length} {food.ingredients.length === 1 ? 'item' : 'items'}
                </span>
              </div>
            </div>
            {food.notes && <p className="mt-1.5 whitespace-pre-line text-sm text-ink-secondary">{food.notes}</p>}
            <YoutubeRecipePreview youtubeUrls={food.youtubeUrls} foodName={food.name} />

            <div className="mt-5">
              {savedFoodId ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-ferio border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    Saved {food.name} and its items to your list
                  </span>
                  <Link href="/">
                    <Button>Open my list</Button>
                  </Link>
                </div>
              ) : user ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-ink-secondary">
                    Items stay scoped to this food and won&apos;t duplicate your general list.
                  </span>
                  <Button onClick={handleSaveToMyList} disabled={saving}>
                    {saving ? 'Saving...' : 'Save food to my list'}
                  </Button>
                </div>
              ) : (
                <div className="rounded-ferio border border-hairline bg-surface p-4 text-center">
                  <p className="mb-3 text-xs text-ink-secondary">
                    Sign in with Google to save {food.name} to your account. Items stay scoped to this food.
                  </p>
                  <div className="flex justify-center">
                    <GoogleSignInButton onCredential={handleGoogleCredential} disabled={authSubmitting} />
                  </div>
                </div>
              )}

              {error && (
                <p className="mt-3 rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {error}
                </p>
              )}
            </div>
          </section>

          <section className="divide-y divide-hairline">
            {food.ingredients.length === 0 ? (
              <p className="py-12 text-center text-sm text-ink-secondary">No items have been added to this food yet.</p>
            ) : (
              food.ingredients.map((item) => {
                const priceText = formatPrice(item);
                const qtyText = [item.defaultQty, item.unit].filter(Boolean).join(' ');
                return (
                  <div key={item.id} className="flex items-start justify-between gap-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-base font-medium text-ink">{item.name}</p>
                      {(item.qualityNote || item.brand) && (
                        <p className="mt-0.5 text-sm text-ink-secondary">
                          {[item.qualityNote, item.brand].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      {priceText && <p className="text-base font-medium text-ink">{priceText}</p>}
                      {qtyText && <p className="text-sm text-ink-secondary">{qtyText}</p>}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

