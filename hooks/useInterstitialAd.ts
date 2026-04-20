
import { useEffect, useRef, useState, useCallback } from 'react';
import { Platform } from 'react-native';

export function useInterstitialAd() {
  const adRef = useRef<any>(null);
  const [adLoaded, setAdLoaded] = useState(false);
  const onCompleteRef = useRef<(() => void) | null>(null);
  const unsubscribersRef = useRef<(() => void)[]>([]);

  const loadAd = useCallback(async () => {
    if (Platform.OS === 'web') return;
    try {
      // Clean up previous listeners
      unsubscribersRef.current.forEach(fn => fn());
      unsubscribersRef.current = [];

      const { InterstitialAd, AdEventType, TestIds } = await import('react-native-google-mobile-ads');
      const adUnitId = __DEV__
        ? TestIds.INTERSTITIAL
        : 'ca-app-pub-9218735350284871/7108973093';

      const ad = InterstitialAd.createForAdRequest(adUnitId, {
        requestNonPersonalizedAdsOnly: false,
      });
      adRef.current = ad;

      const unsubLoaded = ad.addAdEventListener(AdEventType.LOADED, () => {
        setAdLoaded(true);
      });
      const unsubError = ad.addAdEventListener(AdEventType.ERROR, (_error: any) => {
        setAdLoaded(false);
        setTimeout(() => loadAd(), 5000);
      });
      const unsubClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
        setAdLoaded(false);
        const cb = onCompleteRef.current;
        onCompleteRef.current = null;
        if (cb) cb();
        setTimeout(() => loadAd(), 1000);
      });

      unsubscribersRef.current = [unsubLoaded, unsubError, unsubClosed];
      ad.load();
    } catch (e) {
      console.log('AdMob not available:', e);
    }
  }, []);

  useEffect(() => {
    loadAd();
    return () => {
      unsubscribersRef.current.forEach(fn => fn());
    };
  }, [loadAd]);

  const showAdThenAction = useCallback(
    (onComplete: () => void) => {
      if (Platform.OS === 'web') {
        onComplete();
        return;
      }
      if (adLoaded && adRef.current) {
        onCompleteRef.current = onComplete;
        adRef.current.show();
      } else {
        onComplete();
        loadAd();
      }
    },
    [adLoaded, loadAd],
  );

  const showAdIfReady = useCallback(() => {
    if (adLoaded && adRef.current) {
      adRef.current.show();
    }
  }, [adLoaded]);

  return { adLoaded, showAdThenAction, showAdIfReady, loadAd };
}
