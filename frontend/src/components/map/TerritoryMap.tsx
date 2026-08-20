import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Polygon, Polyline, PROVIDER_GOOGLE, type Region } from 'react-native-maps';

import { darkMapStyle } from '@/src/components/map/darkMapStyle';
import { CONFIG } from '@/src/constants/config';
import { colors, withAlpha } from '@/src/theme';
import type { TerritoryCell } from '@/src/types/territory';
import { colorForUser } from '@/src/utils/color';
import type { LatLng, MapRegion } from '@/src/utils/geo';
import { cellPolygon } from '@/src/utils/h3';

/** Draw order: my hexes sit above friends', friends' above everyone else's. */
const Z_INDEX = { other: 1, friend: 2, mine: 3 } as const;

const FILL_ALPHA_MINE = 0.38;
const FILL_ALPHA_OTHER = 0.26;
const STROKE_ALPHA = 0.95;
const STROKE_WIDTH_MINE = 1.5;
const STROKE_WIDTH_OTHER = 1;
const FRIEND_DASH: number[] = [6, 4];

const ROUTE_WIDTH = 5;
const DEFAULT_EDGE_PADDING = { top: 96, right: 64, bottom: 220, left: 64 } as const;
const DEFAULT_ANIMATION_MS = 450;

export interface FitToCoordinatesOptions {
  edgePadding?: { top: number; right: number; bottom: number; left: number };
  animated?: boolean;
}

/** Imperative camera control exposed to screens through a ref. */
export interface TerritoryMapHandle {
  animateToRegion: (region: MapRegion, duration?: number) => void;
  fitToCoordinates: (coords: readonly LatLng[], options?: FitToCoordinatesOptions) => void;
}

export interface TerritoryMapProps {
  cells: readonly TerritoryCell[];
  /** Optional recorded/live track drawn on top of the hexagons. */
  route?: readonly LatLng[];
  initialRegion?: MapRegion;
  followUser?: boolean;
  onRegionChangeComplete?: (region: MapRegion) => void;
  onCellPress?: (cell: TerritoryCell) => void;
  showsUserLocation?: boolean;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface PolygonSpec {
  key: string;
  cell: TerritoryCell;
  coordinates: LatLng[];
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  dashed: boolean;
  zIndex: number;
}

interface PolygonLayers {
  mine: PolygonSpec[];
  friends: PolygonSpec[];
  others: PolygonSpec[];
}

const EMPTY_LAYERS: PolygonLayers = { mine: [], friends: [], others: [] };

function ownerColorOf(cell: TerritoryCell): string {
  return colorForUser(cell.ownerId, cell.ownerColor ?? (cell.isMine ? colors.primary : null));
}

function toSpec(cell: TerritoryCell): PolygonSpec | null {
  const coordinates = cellPolygon(cell.h3Index);
  if (coordinates.length < 3) return null;

  const base = ownerColorOf(cell);
  const kind = cell.isMine ? 'mine' : cell.isFriend ? 'friend' : 'other';

  return {
    key: cell.h3Index,
    cell,
    coordinates,
    fillColor: withAlpha(base, cell.isMine ? FILL_ALPHA_MINE : FILL_ALPHA_OTHER),
    strokeColor: withAlpha(base, STROKE_ALPHA),
    strokeWidth: cell.isMine ? STROKE_WIDTH_MINE : STROKE_WIDTH_OTHER,
    dashed: kind === 'friend',
    zIndex: Z_INDEX[kind],
  };
}

/**
 * Split the cells into the three render layers, capping the total at
 * `CONFIG.MAX_RENDERED_POLYGONS`. When trimming is needed my own hexes are kept
 * first, then friends', then everyone else's.
 */
function buildLayers(cells: readonly TerritoryCell[]): PolygonLayers {
  if (cells.length === 0) return EMPTY_LAYERS;

  const mineCells: TerritoryCell[] = [];
  const friendCells: TerritoryCell[] = [];
  const otherCells: TerritoryCell[] = [];

  for (const cell of cells) {
    if (cell.isMine) mineCells.push(cell);
    else if (cell.isFriend) friendCells.push(cell);
    else otherCells.push(cell);
  }

  let budget = CONFIG.MAX_RENDERED_POLYGONS;
  const take = (source: TerritoryCell[]): PolygonSpec[] => {
    if (budget <= 0) return [];
    const slice = source.length > budget ? source.slice(0, budget) : source;
    const specs: PolygonSpec[] = [];
    for (const cell of slice) {
      const spec = toSpec(cell);
      if (spec) specs.push(spec);
    }
    budget -= slice.length;
    return specs;
  };

  const mine = take(mineCells);
  const friends = take(friendCells);
  const others = take(otherCells);
  return { mine, friends, others };
}

interface PolygonLayerProps {
  specs: PolygonSpec[];
  onCellPress: (cell: TerritoryCell) => void;
}

/**
 * Memoised so panning the map (which re-renders the screen many times a second)
 * never re-renders the hundreds of `<Polygon>` children.
 */
const PolygonLayer = memo(function PolygonLayer({ specs, onCellPress }: PolygonLayerProps) {
  return (
    <>
      {specs.map((spec) => (
        <Polygon
          key={spec.key}
          coordinates={spec.coordinates}
          fillColor={spec.fillColor}
          strokeColor={spec.strokeColor}
          strokeWidth={spec.strokeWidth}
          lineDashPattern={spec.dashed ? FRIEND_DASH : undefined}
          tappable
          zIndex={spec.zIndex}
          onPress={() => onCellPress(spec.cell)}
        />
      ))}
    </>
  );
});

/** The shared dark map surface: territory hexagons, an optional route, free children. */
export const TerritoryMap = forwardRef<TerritoryMapHandle, TerritoryMapProps>(
  function TerritoryMap(
    {
      cells,
      route,
      initialRegion,
      followUser = false,
      onRegionChangeComplete,
      onCellPress,
      showsUserLocation = true,
      children,
      style,
      testID,
    }: TerritoryMapProps,
    ref,
  ) {
    const mapRef = useRef<MapView | null>(null);

    const cellPressRef = useRef<TerritoryMapProps['onCellPress']>(onCellPress);
    useEffect(() => {
      cellPressRef.current = onCellPress;
    }, [onCellPress]);

    const regionRef = useRef<TerritoryMapProps['onRegionChangeComplete']>(onRegionChangeComplete);
    useEffect(() => {
      regionRef.current = onRegionChangeComplete;
    }, [onRegionChangeComplete]);

    useImperativeHandle(
      ref,
      (): TerritoryMapHandle => ({
        animateToRegion: (region: MapRegion, duration = DEFAULT_ANIMATION_MS) => {
          mapRef.current?.animateToRegion(region as Region, duration);
        },
        fitToCoordinates: (coords: readonly LatLng[], options?: FitToCoordinatesOptions) => {
          if (!coords || coords.length === 0) return;
          mapRef.current?.fitToCoordinates([...coords], {
            edgePadding: options?.edgePadding ?? { ...DEFAULT_EDGE_PADDING },
            animated: options?.animated ?? true,
          });
        },
      }),
      [],
    );

    // Keyed on the cell ids: identical viewports reuse the computed polygons.
    const signature = useMemo(
      () => `${cells.length}:${cells.map((cell) => cell.h3Index).join(',')}`,
      [cells],
    );

    const layers = useMemo(
      () => buildLayers(cells),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [signature],
    );

    const handleCellPress = useCallback((cell: TerritoryCell) => {
      cellPressRef.current?.(cell);
    }, []);

    const handleRegionChangeComplete = useCallback((region: Region) => {
      regionRef.current?.(region);
    }, []);

    const routeCoordinates = useMemo(() => (route ? [...route] : []), [route]);

    return (
      <MapView
        ref={mapRef}
        testID={testID}
        style={[styles.map, style]}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        customMapStyle={darkMapStyle}
        initialRegion={initialRegion as Region | undefined}
        onRegionChangeComplete={handleRegionChangeComplete}
        showsUserLocation={showsUserLocation}
        followsUserLocation={followUser}
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        showsPointsOfInterest={false}
        showsBuildings={false}
        loadingEnabled
        loadingBackgroundColor={colors.background}
        loadingIndicatorColor={colors.primary}
      >
        <PolygonLayer specs={layers.others} onCellPress={handleCellPress} />
        <PolygonLayer specs={layers.friends} onCellPress={handleCellPress} />
        <PolygonLayer specs={layers.mine} onCellPress={handleCellPress} />

        {routeCoordinates.length > 1 ? (
          <Polyline
            coordinates={routeCoordinates}
            strokeColor={colors.primary}
            strokeWidth={ROUTE_WIDTH}
            lineCap="round"
            lineJoin="round"
            zIndex={Z_INDEX.mine + 1}
          />
        ) : null}

        {children}
      </MapView>
    );
  },
);

const styles = StyleSheet.create({
  map: {
    flex: 1,
  },
});

export default TerritoryMap;
