import { useEffect, useState } from "react";
import * as Location from "expo-location";

export default function useLocation({ enabled = true } = {}) {
  const [location, setLocation] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return undefined;
    let sub;
    (async () => {
      try {
        const fg = await Location.requestForegroundPermissionsAsync();
        if (fg.status !== "granted") {
          setError("Konum izni gerekli.");
          return;
        }
        // Arka plan takibi için izin talebi (desteklenen cihaz/izin durumunda aktif olur).
        try {
          await Location.requestBackgroundPermissionsAsync();
        } catch (_e) {}
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 3000 },
          (p) => setLocation({ lat: p.coords.latitude, lng: p.coords.longitude, heading: p.coords.heading || 0 })
        );
      } catch (e) {
        setError(e?.message || "Konum alinamadi");
      }
    })();
    return () => {
      if (sub) sub.remove();
    };
  }, [enabled]);

  return { location, error };
}
