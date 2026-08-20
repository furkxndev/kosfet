/** Geographic bounding box used for viewport queries. */
export interface BoundingBox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

/** One owned H3 hexagon as returned by GET /territories. */
export interface TerritoryCell {
  h3Index: string;
  ownerId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  ownerColor: string;
  areaM2: number;
  centroidLat: number;
  centroidLng: number;
  capturedAt: string;
  /** How many times this hexagon has changed hands. */
  captureCount: number;
  /** True when the authenticated user owns this cell. */
  isMine: boolean;
  /** True when the owner is an accepted friend of the authenticated user. */
  isFriend: boolean;
}

/** Response of GET /territories. */
export interface TerritoryFeatureCollection {
  /** H3 resolution the server used for these cells. */
  resolution: number;
  cells: TerritoryCell[];
  total: number;
  /** True when the server capped the result set. */
  truncated: boolean;
}

/** Response of GET /territories/me/summary and /territories/users/:id/summary. */
export interface TerritorySummary {
  userId: string;
  username: string;
  color: string;
  ownedCells: number;
  ownedAreaM2: number;
  cellsGained: number;
  cellsStolen: number;
  cellsLost: number;
  areaGainedM2: number;
  areaStolenM2: number;
  areaLostM2: number;
  city?: string | null;
  globalRank?: number | null;
  cityRank?: number | null;
  /** Bounding box covering all owned cells, when the user owns any. */
  bbox?: BoundingBox | null;
}

/** One row of the activity feed: GET /territories/captures/recent. */
export interface TerritoryCapture {
  id: string;
  h3Index: string;
  runId: string;
  fromUserId?: string | null;
  fromUsername?: string | null;
  fromColor?: string | null;
  toUserId: string;
  toUsername: string;
  toColor: string;
  areaM2: number;
  capturedAt: string;
}

/** Query params for GET /territories. */
export interface TerritoryQuery extends BoundingBox {
  ownerId?: string;
  limit?: number;
}
