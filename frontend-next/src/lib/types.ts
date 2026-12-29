export type TaxonomyType = 'SEGMENT' | 'CATEGORY' | 'MENU';
export type BadgeTone = 'NEUTRAL' | 'EMERALD' | 'AMBER' | 'ROSE';

export interface ItemBadge {
  id: string;
  name: string;
  slug: string;
  tone: BadgeTone;
  sortOrder?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export type ListFamilyShareScope = 'NONE' | 'ALL' | 'SELECTED';

export interface BajarList {
  id: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  isPublic: boolean;
  familyShareScope?: ListFamilyShareScope;
  sharedMemberIds?: string[];
  isOwner?: boolean;
  ownerName?: string | null;
  ownerEmail?: string | null;
  itemCount: number;
  foodCount: number;
  groupCount: number;
}

export interface FamilyMember {
  connectionId: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  connectedAt: string;
  role: 'invited_by_you' | 'invited_you';
}

export interface FamilyInvitation {
  connectionId: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface FamilyOverview {
  members: FamilyMember[];
  incoming: FamilyInvitation[];
  outgoing: FamilyInvitation[];
}

export type InviteEmailStatus =
  | 'invited'
  | 'accepted_mutual'
  | 'already_invited'
  | 'already_connected'
  | 'not_found'
  | 'self';

export interface InviteEmailResult {
  email: string;
  status: InviteEmailStatus;
  name?: string;
  message: string;
}

export interface InviteFamilyResponse {
  results: InviteEmailResult[];
  overview: FamilyOverview;
}

export interface BajarTaxonomy {
  id: string;
  listId?: string | null;
  type: TaxonomyType;
  name: string;
  slug: string;
  isGeneral?: boolean;
}

export interface FoodItem {
  id: string;
  listId?: string | null;
  name: string;
  notes?: string | null;
  youtubeUrls: string[];
  taxonomyId?: string | null;
  isPublic?: boolean;
  exploreCategory?: string | null;
  averageRating?: number | null;
  ratingCount?: number;
  isShared?: boolean;
  shareToken?: string | null;
  ingredientIds: string[];
}

export interface PriceLog {
  id: string;
  price: number;
  unit?: string | null;
  marketNote?: string | null;
  recordedAt: string;
}

export interface IngredientItem {
  id: string;
  listId?: string | null;
  scopedFoodId?: string | null;
  badgeIds: string[];
  badges: ItemBadge[];
  name: string;
  brand?: string | null;
  qualityNote?: string | null;
  additionalNote?: string | null;
  defaultQty?: number | null;
  unit?: string | null;
  askingPrice?: number | null;
  lastPrice?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  priceUnit?: string | null;
  isGeneral: boolean;
  taxonomyIds: string[];
  foodIds: string[];
  priceHistory: PriceLog[];
}

export interface SharedIngredientItem {
  id: string;
  name: string;
  brand?: string | null;
  qualityNote?: string | null;
  additionalNote?: string | null;
  defaultQty?: number | null;
  unit?: string | null;
  askingPrice?: number | null;
  lastPrice?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  priceUnit?: string | null;
  currency?: string;
}

export interface SharedFoodResponse {
  id: string;
  name: string;
  notes?: string | null;
  youtubeUrls: string[];
  shareToken: string;
  ownerName: string;
  taxonomyName?: string | null;
  averageRating?: number | null;
  ratingCount?: number;
  ingredients: SharedIngredientItem[];
}

export interface ExploreFoodItem {
  id: string;
  name: string;
  notes?: string | null;
  youtubeUrls: string[];
  category: string;
  ownerName: string;
  isOwner: boolean;
  isSaved: boolean;
  averageRating: number | null;
  ratingCount: number;
  myRating: number | null;
  ingredients: SharedIngredientItem[];
}

export interface ExploreResponse {
  categories: string[];
  items: ExploreFoodItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ExploreListItemRow {
  id: string;
  name: string;
  brand?: string | null;
  qualityNote?: string | null;
  additionalNote?: string | null;
  defaultQty?: number | null;
  unit?: string | null;
  askingPrice?: number | null;
  lastPrice?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  priceUnit?: string | null;
  isGeneral: boolean;
  taxonomyIds: string[];
}

export interface ExploreListEntry {
  id: string;
  name: string;
  description?: string | null;
  ownerName: string;
  isOwner: boolean;
  isSaved: boolean;
  groupCount: number;
  foodCount: number;
  groups: Array<{ id: string; name: string; type: TaxonomyType }>;
  items: ExploreListItemRow[];
}

export interface ExploreListsResponse {
  items: ExploreListEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface YoutubeRecipeSuggestion {
  videoId: string;
  title: string;
  channel: string;
  duration: string | null;
  url: string;
  thumbnail: string;
}

export interface ImportLibraryGroup {
  id: string;
  type: TaxonomyType;
  name: string;
  slug: string;
  isGeneral: boolean;
  itemCount: number;
}

export interface ImportLibraryFood {
  id: string;
  name: string;
  notes?: string | null;
  exploreCategory?: string | null;
  taxonomyName?: string | null;
  itemCount: number;
}

export interface ImportLibraryItem {
  id: string;
  name: string;
  brand?: string | null;
  qualityNote?: string | null;
  additionalNote?: string | null;
  defaultQty?: number | null;
  unit?: string | null;
  askingPrice?: number | null;
  lastPrice?: number | null;
  priceUnit?: string | null;
  currency?: string;
  isGeneral: boolean;
  groupNames: string[];
  foodNames: string[];
}

export interface ImportLibraryList {
  id: string;
  name: string;
  isDefault: boolean;
  groups: ImportLibraryGroup[];
  foods: ImportLibraryFood[];
  items: ImportLibraryItem[];
}

export interface ImportLibraryResponse {
  lists: ImportLibraryList[];
}

export interface ImportSummaryCounts {
  groups: number;
  foods: number;
  items: number;
}

export interface ImportToListResponse {
  list: BajarList;
  imported: ImportSummaryCounts;
}
