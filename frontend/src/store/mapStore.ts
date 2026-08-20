import { create } from 'zustand';

import type { MapRegion } from '@/src/utils/geo';

export interface MapState {
  /** Last viewport reported by the MapView. */
  region: MapRegion | null;
  /** Whether the camera should recentre on the user's position. */
  followUser: boolean;
  /** H3 index of the cell tapped on the map, if any. */
  selectedCell: string | null;
  /** Filter: render only the viewer's own territory. */
  showOnlyMine: boolean;
  /** Filter: render friends' territory. */
  showFriends: boolean;

  setRegion: (region: MapRegion | null) => void;
  setFollowUser: (followUser: boolean) => void;
  toggleFollowUser: () => void;
  setSelectedCell: (selectedCell: string | null) => void;
  setShowOnlyMine: (showOnlyMine: boolean) => void;
  setShowFriends: (showFriends: boolean) => void;
  reset: () => void;
}

type MapSnapshot = Pick<
  MapState,
  'region' | 'followUser' | 'selectedCell' | 'showOnlyMine' | 'showFriends'
>;

const initialState: MapSnapshot = {
  region: null,
  followUser: true,
  selectedCell: null,
  showOnlyMine: false,
  showFriends: true,
};

export const useMapStore = create<MapState>((set, get) => ({
  ...initialState,

  setRegion: (region: MapRegion | null) => {
    set({ region });
  },

  setFollowUser: (followUser: boolean) => {
    set({ followUser });
  },

  toggleFollowUser: () => {
    set({ followUser: !get().followUser });
  },

  setSelectedCell: (selectedCell: string | null) => {
    set({ selectedCell });
  },

  setShowOnlyMine: (showOnlyMine: boolean) => {
    set({ showOnlyMine });
  },

  setShowFriends: (showFriends: boolean) => {
    set({ showFriends });
  },

  reset: () => {
    set({ ...initialState });
  },
}));

export default useMapStore;
