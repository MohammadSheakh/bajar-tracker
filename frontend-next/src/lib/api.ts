import type {
  AuthResponse,
  AuthUser,
  BajarList,
  BajarTaxonomy,
  BadgeTone,
  ExploreListsResponse,
  ExploreResponse,
  FamilyOverview,
  FoodItem,
  ImportLibraryResponse,
  ImportSummaryCounts,
  ImportToListResponse,
  IngredientItem,
  InviteFamilyResponse,
  ItemBadge,
  ListFamilyShareScope,
  SharedFoodResponse,
  SharedIngredientItem,
  TaxonomyType,
  YoutubeRecipeSuggestion,
} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
const TOKEN_KEY = 'bajar_access_token';
const USER_KEY = 'bajar_auth_user_v1';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isOfflineOrServerDown(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  if (err instanceof TypeError) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: AuthUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore quota errors
  }
}

export function clearStoredToken(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('Server unreachable or offline.', 0);
  }

  const json = await res.json().catch(() => ({}));
  if (res.status === 401) {
    clearStoredToken();
  }
  if (!res.ok || json.success === false) {
    const rawMsg = json.message || json.error?.message || json.error || 'API request failed';
    const message = Array.isArray(rawMsg) ? rawMsg.join(', ') : String(rawMsg);
    throw new ApiError(message, res.status);
  }
  return json.data as T;
}

function normalizePublicIngredient(ing: any): SharedIngredientItem {
  return {
    ...ing,
    additionalNote: ing.additionalNote ?? null,
    defaultQty: ing.defaultQty != null ? Number(ing.defaultQty) : null,
    askingPrice: ing.askingPrice != null ? Number(ing.askingPrice) : null,
    lastPrice: ing.lastPrice != null ? Number(ing.lastPrice) : null,
    minPrice: ing.minPrice != null ? Number(ing.minPrice) : null,
    maxPrice: ing.maxPrice != null ? Number(ing.maxPrice) : null,
  };
}

function normalizeFood(raw: any): FoodItem {
  return {
    id: raw.id,
    name: raw.name,
    notes: raw.notes ?? null,
    youtubeUrls: Array.isArray(raw.youtubeUrls) ? raw.youtubeUrls : [],
    taxonomyId: raw.taxonomyId ?? null,
    isPublic: Boolean(raw.isPublic),
    exploreCategory: raw.exploreCategory ?? null,
    averageRating: raw.averageRating ?? null,
    ratingCount: raw.ratingCount ?? 0,
    isShared: Boolean(raw.isShared),
    shareToken: raw.shareToken ?? null,
    ingredientIds: (raw.ingredients || []).map((i: any) => i.ingredientId || i.ingredient?.id).filter(Boolean),
  };
}

function normalizeIngredient(raw: any): IngredientItem {
  const badges: ItemBadge[] = (raw.badges || [])
    .map((entry: any) => entry.badge || entry)
    .filter((b: any) => b && b.id && b.name)
    .map((b: any) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      tone: b.tone,
      sortOrder: b.sortOrder,
    }));

  return {
    id: raw.id,
    scopedFoodId: raw.scopedFoodId ?? null,
    badgeIds: (raw.badges || []).map((b: any) => b.badgeId || b.badge?.id || b.id).filter(Boolean),
    badges,
    name: raw.name,
    brand: raw.brand,
    qualityNote: raw.qualityNote,
    additionalNote: raw.additionalNote ?? null,
    defaultQty: raw.defaultQty != null ? Number(raw.defaultQty) : null,
    unit: raw.unit,
    askingPrice: raw.askingPrice != null ? Number(raw.askingPrice) : null,
    lastPrice: raw.lastPrice != null ? Number(raw.lastPrice) : null,
    minPrice: raw.minPrice != null ? Number(raw.minPrice) : null,
    maxPrice: raw.maxPrice != null ? Number(raw.maxPrice) : null,
    priceUnit: raw.priceUnit,
    isGeneral: Boolean(raw.isGeneral),
    taxonomyIds: (raw.taxonomies || []).map((t: any) => t.taxonomyId || t.taxonomy?.id).filter(Boolean),
    foodIds: (raw.foods || []).map((f: any) => f.foodId || f.food?.id).filter(Boolean),
    priceHistory: (raw.priceHistory || []).map((p: any) => ({
      id: p.id,
      price: Number(p.price),
      unit: p.unit,
      marketNote: p.marketNote,
      recordedAt: String(p.recordedAt).slice(0, 10),
    })),
  };
}

export const api = {
  loginWithGoogle: async (idToken: string) => {
    const data = await request<AuthResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setStoredToken(data.accessToken);
    setStoredUser(data.user);
    return data;
  },
  getMe: async () => {
    const me = await request<AuthUser>('/auth/me');
    setStoredUser(me);
    return me;
  },
  logout: () => clearStoredToken(),

  getBadges: () => request<ItemBadge[]>('/badges'),
  createBadge: (body: { name: string; tone?: BadgeTone }) =>
    request<ItemBadge>('/badges', { method: 'POST', body: JSON.stringify(body) }),
  deleteBadge: (id: string) => request<{ id: string; deleted: boolean }>(`/badges/${id}`, { method: 'DELETE' }),

  getFamily: () => request<FamilyOverview>('/family'),
  inviteFamily: (emails: string[]) =>
    request<InviteFamilyResponse>('/family/invitations', {
      method: 'POST',
      body: JSON.stringify({ emails }),
    }),
  acceptFamilyInvitation: (id: string) =>
    request<{ accepted: boolean; overview: FamilyOverview }>(`/family/invitations/${id}/accept`, {
      method: 'POST',
    }),
  declineFamilyInvitation: (id: string) =>
    request<{ declined: boolean; overview: FamilyOverview }>(`/family/invitations/${id}/decline`, {
      method: 'POST',
    }),
  cancelFamilyInvitation: (id: string) =>
    request<{ cancelled: boolean; overview: FamilyOverview }>(`/family/invitations/${id}`, {
      method: 'DELETE',
    }),
  removeFamilyMember: (id: string) =>
    request<{ removed: boolean; overview: FamilyOverview }>(`/family/members/${id}`, {
      method: 'DELETE',
    }),

  getLists: () => request<BajarList[]>('/lists'),
  getImportLibrary: (excludeListId?: string) =>
    request<ImportLibraryResponse>(
      `/lists/library${excludeListId ? `?excludeListId=${encodeURIComponent(excludeListId)}` : ''}`,
    ),
  createList: (body: {
    name: string;
    description?: string;
    isPublic?: boolean;
    familyShareScope?: ListFamilyShareScope;
    sharedMemberIds?: string[];
    importGroupIds?: string[];
    importFoodIds?: string[];
    importIngredientIds?: string[];
  }) => request<BajarList & { imported?: ImportSummaryCounts }>('/lists', { method: 'POST', body: JSON.stringify(body) }),
  importToList: (
    id: string,
    body: { groupIds?: string[]; foodIds?: string[]; ingredientIds?: string[] },
  ) => request<ImportToListResponse>(`/lists/${id}/import`, { method: 'POST', body: JSON.stringify(body) }),
  updateList: (
    id: string,
    body: {
      name?: string;
      description?: string;
      isPublic?: boolean;
      familyShareScope?: ListFamilyShareScope;
      sharedMemberIds?: string[];
    },
  ) =>
    request<BajarList>(`/lists/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteList: (id: string) => request<{ deleted: boolean }>(`/lists/${id}`, { method: 'DELETE' }),
  getExploreLists: async (options?: { q?: string; page?: number; limit?: number }): Promise<ExploreListsResponse> => {
    const params = new URLSearchParams();
    if (options?.q?.trim()) params.set('q', options.q.trim());
    if (options?.page) params.set('page', String(options.page));
    if (options?.limit) params.set('limit', String(options.limit));
    const qs = params.toString();
    const raw = await request<any>(`/lists/explore${qs ? `?${qs}` : ''}`);
    return {
      items: (raw.items || []).map((l: any) => ({
        ...l,
        items: (l.items || []).map(normalizePublicIngredient),
      })),
      total: Number(raw.total ?? 0),
      page: Number(raw.page ?? 1),
      limit: Number(raw.limit ?? 12),
      totalPages: Number(raw.totalPages ?? 1),
    };
  },
  saveExploreList: (id: string) => request<BajarList>(`/lists/explore/${id}/save`, { method: 'POST' }),

  getTaxonomies: (listId?: string) =>
    request<BajarTaxonomy[]>(`/taxonomy${listId ? `?listId=${encodeURIComponent(listId)}` : ''}`),
  createTaxonomy: (body: { type: TaxonomyType; name: string; isGeneral?: boolean; listId?: string }) =>
    request<BajarTaxonomy>('/taxonomy', { method: 'POST', body: JSON.stringify(body) }),
  deleteTaxonomy: (id: string) => request<{ deleted: boolean }>(`/taxonomy/${id}`, { method: 'DELETE' }),

  getFoods: async (listId?: string) => {
    const data = await request<any[]>(`/foods${listId ? `?listId=${encodeURIComponent(listId)}` : ''}`);
    return data.map(normalizeFood);
  },
  createFood: async (body: {
    name: string;
    notes?: string;
    youtubeUrls?: string[];
    taxonomyId?: string;
    isPublic?: boolean;
    exploreCategory?: string;
    ingredientIds?: string[];
    listId?: string;
  }) => normalizeFood(await request<any>('/foods', { method: 'POST', body: JSON.stringify(body) })),
  updateFood: async (
    id: string,
    body: {
      name?: string;
      notes?: string;
      youtubeUrls?: string[];
      taxonomyId?: string | null;
      isPublic?: boolean;
      exploreCategory?: string | null;
      ingredientIds?: string[];
    },
  ) => normalizeFood(await request<any>(`/foods/${id}`, { method: 'PATCH', body: JSON.stringify(body) })),
  getExploreFoods: async (options?: {
    category?: string;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<ExploreResponse> => {
    const params = new URLSearchParams();
    if (options?.category && options.category !== 'ALL') params.set('category', options.category);
    if (options?.q?.trim()) params.set('q', options.q.trim());
    if (options?.page) params.set('page', String(options.page));
    if (options?.limit) params.set('limit', String(options.limit));
    const qs = params.toString();
    const raw = await request<any>(`/foods/explore${qs ? `?${qs}` : ''}`);
    return {
      categories: raw.categories || [],
      items: (raw.items || []).map((item: any) => ({
        ...item,
        youtubeUrls: Array.isArray(item.youtubeUrls) ? item.youtubeUrls : [],
        ingredients: (item.ingredients || []).map(normalizePublicIngredient),
      })),
      total: Number(raw.total ?? raw.items?.length ?? 0),
      page: Number(raw.page ?? 1),
      limit: Number(raw.limit ?? 12),
      totalPages: Number(raw.totalPages ?? 1),
    };
  },
  rateExploreFood: (id: string, rating: number) =>
    request<{ foodId: string; averageRating: number | null; ratingCount: number; myRating: number | null }>(
      `/foods/explore/${id}/rate`,
      { method: 'POST', body: JSON.stringify({ rating }) },
    ),
  saveExploreFood: async (id: string, listId?: string) =>
    normalizeFood(
      await request<any>(`/foods/explore/${id}/save${listId ? `?listId=${encodeURIComponent(listId)}` : ''}`, {
        method: 'POST',
      }),
    ),
  suggestYoutube: (query: string) =>
    request<YoutubeRecipeSuggestion[]>(`/foods/youtube-suggest?q=${encodeURIComponent(query)}`),
  shareFood: async (id: string) => normalizeFood(await request<any>(`/foods/${id}/share`, { method: 'POST' })),
  unshareFood: async (id: string) => normalizeFood(await request<any>(`/foods/${id}/share`, { method: 'DELETE' })),
  getSharedFood: async (token: string): Promise<SharedFoodResponse> => {
    const raw = await request<any>(`/foods/shared/${token}`);
    return {
      ...raw,
      youtubeUrls: Array.isArray(raw.youtubeUrls) ? raw.youtubeUrls : [],
      ingredients: (raw.ingredients || []).map(normalizePublicIngredient),
    };
  },
  saveSharedFood: async (token: string) =>
    normalizeFood(await request<any>(`/foods/shared/${token}/save`, { method: 'POST' })),
  deleteFood: (id: string) => request<{ deleted: boolean }>(`/foods/${id}`, { method: 'DELETE' }),

  getIngredients: async (listId?: string) => {
    const params = new URLSearchParams({ includeScoped: 'true' });
    if (listId) params.set('listId', listId);
    const data = await request<any[]>(`/ingredients?${params.toString()}`);
    return data.map(normalizeIngredient);
  },
  createIngredient: async (body: {
    name: string;
    brand?: string;
    qualityNote?: string;
    additionalNote?: string;
    defaultQty?: number;
    unit?: string;
    askingPrice?: number;
    lastPrice?: number;
    isGeneral: boolean;
    taxonomyIds: string[];
    foodIds: string[];
    listId?: string;
    badgeIds?: string[];
  }) => normalizeIngredient(await request<any>('/ingredients', { method: 'POST', body: JSON.stringify(body) })),
  updateIngredient: async (
    id: string,
    body: {
      name?: string;
      brand?: string | null;
      qualityNote?: string | null;
      additionalNote?: string | null;
      defaultQty?: number | null;
      unit?: string | null;
      askingPrice?: number | null;
      lastPrice?: number | null;
      isGeneral?: boolean;
      taxonomyIds?: string[];
      foodIds?: string[];
      badgeIds?: string[];
    },
  ) => normalizeIngredient(await request<any>(`/ingredients/${id}`, { method: 'PATCH', body: JSON.stringify(body) })),
  updatePrice: async (id: string, body: { price: number; unit?: string; marketNote?: string }) =>
    normalizeIngredient(await request<any>(`/ingredients/${id}/price`, { method: 'PATCH', body: JSON.stringify(body) })),
  deletePriceLog: async (ingredientId: string, logId: string) =>
    normalizeIngredient(
      await request<any>(`/ingredients/${ingredientId}/price-history/${logId}`, { method: 'DELETE' }),
    ),
  deleteIngredient: (id: string) => request<{ deleted: boolean }>(`/ingredients/${id}`, { method: 'DELETE' }),
};
