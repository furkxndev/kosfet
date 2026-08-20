import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

export interface LocationPermissionState {
  /** `while in use` permission — required to record a run at all. */
  foreground: boolean;
  /** `always` permission — required for screen-off / background tracking. */
  background: boolean;
}

export interface UseLocationPermissionResult extends LocationPermissionState {
  loading: boolean;
  /** True once the initial status probe has completed. */
  checked: boolean;
  error: string | null;
  request: (options?: { includeBackground?: boolean }) => Promise<LocationPermissionState>;
  /** Re-read the current status without prompting. */
  refresh: () => Promise<LocationPermissionState>;
  openSettings: () => void;
}

export function useLocationPermission(): UseLocationPermissionResult {
  const [foreground, setForeground] = useState(false);
  const [background, setBackground] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const apply = useCallback((next: LocationPermissionState): LocationPermissionState => {
    if (mountedRef.current) {
      setForeground(next.foreground);
      setBackground(next.background);
      setChecked(true);
    }
    return next;
  }, []);

  const refresh = useCallback(async (): Promise<LocationPermissionState> => {
    try {
      const fg = await Location.getForegroundPermissionsAsync();
      let bgGranted = false;
      if (fg.granted) {
        const bg = await Location.getBackgroundPermissionsAsync();
        bgGranted = bg.granted;
      }
      return apply({ foreground: fg.granted, background: bgGranted });
    } catch {
      return apply({ foreground: false, background: false });
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const request = useCallback(
    async (options?: { includeBackground?: boolean }): Promise<LocationPermissionState> => {
      const includeBackground = options?.includeBackground ?? true;
      if (mountedRef.current) {
        setLoading(true);
        setError(null);
      }
      try {
        const fg = await Location.requestForegroundPermissionsAsync();
        if (!fg.granted) {
          if (mountedRef.current) {
            setError('Koşuyu kaydetmek için konum izni gerekli. Ayarlardan izin verebilirsiniz.');
          }
          return apply({ foreground: false, background: false });
        }

        let bgGranted = false;
        if (includeBackground) {
          try {
            const bg = await Location.requestBackgroundPermissionsAsync();
            bgGranted = bg.granted;
            if (!bgGranted && mountedRef.current) {
              setError(
                'Arka plan konum izni verilmedi. Ekran kapalıyken koşun kaydedilmeyebilir.',
              );
            }
          } catch {
            bgGranted = false;
          }
        }
        return apply({ foreground: true, background: bgGranted });
      } catch {
        if (mountedRef.current) setError('Konum izni alınamadı.');
        return apply({ foreground: false, background: false });
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [apply],
  );

  const openSettings = useCallback(() => {
    void Linking.openSettings();
  }, []);

  return { foreground, background, loading, checked, error, request, refresh, openSettings };
}

export default useLocationPermission;
