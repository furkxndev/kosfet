/**
 * The single palette used to paint a player's territory on the map.
 *
 * A player's colour is assigned once at registration and never changes, so the
 * hexagons they own are recognisable at a glance on a crowded city map. The
 * twelve entries are deliberately far apart in hue and similar in luminance so
 * that neighbouring territories stay distinguishable over the dark map style.
 *
 * This lives in `common/` rather than next to `AuthService` or `UsersService`
 * because both need it: auth decides the colour at registration, users persists
 * it. Importing one service from the other would close a dependency cycle.
 */
export const TERRITORY_COLOR_PALETTE: readonly string[] = [
  '#22D3A8', // Koşfet nane
  '#FF7A45', // fetih turuncusu
  '#4CC3FF', // gök mavisi
  '#FFD166', // altın
  '#FF5A5F', // mercan
  '#A78BFA', // menekşe
  '#34D399', // zümrüt
  '#F472B6', // fuşya
  '#60A5FA', // kobalt
  '#FB923C', // kehribar
  '#2DD4BF', // turkuaz
  '#C084FC', // orkide
];

/**
 * Picks a stable palette entry for a seed (the username).
 *
 * FNV-1a is used because it spreads short, similar strings — "ayse", "ayse1",
 * "ayse2" — across different buckets far better than a naive `hash * 31 + c`,
 * which tends to hand near-identical usernames the same colour.
 */
export function pickTerritoryColor(seed: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return TERRITORY_COLOR_PALETTE[hash % TERRITORY_COLOR_PALETTE.length];
}
