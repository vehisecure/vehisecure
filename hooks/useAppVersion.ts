
import { useState, useEffect } from 'react';
import Constants from 'expo-constants';

const APP_CONFIG_URL = 'https://vidgdwhshnqwgwuqhhmh.supabase.co/functions/v1/app-config';

interface AppVersionState {
  currentVersion: string;
  requiredVersion: string | null;
  isOutdated: boolean;
  loading: boolean;
}

export function useAppVersion(): AppVersionState {
  const currentVersion = Constants.expoConfig?.version ?? '0.0.0';
  const [requiredVersion, setRequiredVersion] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchRequiredVersion() {
      console.log('[AppVersion] Fetching required version from app-config endpoint');
      try {
        const response = await fetch(APP_CONFIG_URL);
        if (!response.ok) {
          const text = await response.text();
          console.error('[AppVersion] app-config fetch failed:', response.status, text);
          setLoading(false);
          return;
        }
        const data = await response.json();
        console.log('[AppVersion] Required version fetched:', data.required_version);
        setRequiredVersion(data.required_version ?? null);
      } catch (error) {
        console.error('[AppVersion] Exception fetching required version:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchRequiredVersion();
  }, []);

  const isOutdated = requiredVersion !== null && requiredVersion !== currentVersion;

  return { currentVersion, requiredVersion, isOutdated, loading };
}
