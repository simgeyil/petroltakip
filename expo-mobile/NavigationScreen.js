import { useEffect, useMemo, useRef, useState } from "react";
import * as Speech from "expo-speech";
import polyline from "@mapbox/polyline";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { notifyCheapStationAhead } from "./NotificationService";
import useLocation from "./useLocation";
let MapViewCmp = null;
let MarkerCmp = null;
let PolylineCmp = null;
try {
  // eslint-disable-next-line global-require
  const maps = require("react-native-maps");
  MapViewCmp = maps?.default || null;
  MarkerCmp = maps?.Marker || null;
  PolylineCmp = maps?.Polyline || null;
} catch (_e) {}

export default function NavigationScreen({ shared }) {
  const { baseUrl, fuelType, language, theme } = shared;
  const dark = theme !== "light";
  const isEn = language === "en";
  const mapRef = useRef(null);
  const [originText, setOriginText] = useState("");
  const [destText, setDestText] = useState("");
  const [originId, setOriginId] = useState("");
  const [destId, setDestId] = useState("");
  const [originSug, setOriginSug] = useState([]);
  const [destSug, setDestSug] = useState([]);
  const [routeInfo, setRouteInfo] = useState(null);
  const [routeOptions, setRouteOptions] = useState([]);
  const [selectedRouteId, setSelectedRouteId] = useState(0);
  const [routeCoords, setRouteCoords] = useState([]);
  const [originCoord, setOriginCoord] = useState(null);
  const [destCoord, setDestCoord] = useState(null);
  const [stations, setStations] = useState([]);
  const { location: live, error: locationErr } = useLocation({ enabled: true });
  const [err, setErr] = useState("");
  const [provider, setProvider] = useState("");
  const [navActive, setNavActive] = useState(false);
  const [targetStationIdx, setTargetStationIdx] = useState(0);
  const [lastTargetDist, setLastTargetDist] = useState(null);
  const [notifiedStationId, setNotifiedStationId] = useState("");
  const [nextStep, setNextStep] = useState(null);

  const api = useMemo(() => {
    const root = baseUrl.trim().replace(/\/+$/, "");
    return {
      autocomplete: `${root}/api/places/autocomplete`,
      geocode: `${root}/api/places/geocode`,
      directions: `${root}/api/route/directions`,
      nearby: `${root}/api/stations/nearby`,
    };
  }, [baseUrl]);

  const TURKEY_REGION = useMemo(
    () => ({
      latitude: 39.0,
      longitude: 35.0,
      latitudeDelta: 18.0,
      longitudeDelta: 18.0,
    }),
    []
  );

  const adresAra = async (txt, setter) => {
    if (txt.trim().length < 2) return setter([]);
    try {
      const res = await fetch(`${api.autocomplete}?q=${encodeURIComponent(txt)}`);
      const j = await res.json();
      setter(j.tahminler || []);
    } catch (_e) {
      setter([]);
    }
  };

  const onSearchSubmit = async (forceOrigin, forceDest) => {
    try {
      const oText = (forceOrigin || originText).trim();
      const dText = (forceDest || destText).trim();
      if (!oText || !dText) throw new Error("A ve B noktasi zorunlu.");
      const originParam = forceOrigin ? oText : (originId ? `place_id:${originId}` : oText);
      const destParam = forceDest ? dText : (destId ? `place_id:${destId}` : dText);

      const dirRes = await fetch(
        `${api.directions}?origin=${encodeURIComponent(originParam)}&destination=${encodeURIComponent(destParam)}`
      );
      const dir = await dirRes.json();
      if (!dirRes.ok) {
        // Metin arama bazen yetersiz kalırsa koordinat fallback'i dene.
        const [oGeoRes, dGeoRes] = await Promise.all([
          fetch(`${api.geocode}?q=${encodeURIComponent(oText)}`),
          fetch(`${api.geocode}?q=${encodeURIComponent(dText)}`),
        ]);
        const oGeo = oGeoRes.ok ? await oGeoRes.json() : null;
        const dGeo = dGeoRes.ok ? await dGeoRes.json() : null;
        if (oGeo && dGeo) {
          const od = `${oGeo.lat},${oGeo.lng}`;
          const dd = `${dGeo.lat},${dGeo.lng}`;
          const dirRes2 = await fetch(`${api.directions}?origin=${encodeURIComponent(od)}&destination=${encodeURIComponent(dd)}`);
          const dir2 = await dirRes2.json();
          if (!dirRes2.ok) throw new Error(dir2.hata || dir.hata || `HTTP ${dirRes2.status}`);
          setOriginCoord({ latitude: Number(oGeo.lat), longitude: Number(oGeo.lng) });
          setDestCoord({ latitude: Number(dGeo.lat), longitude: Number(dGeo.lng) });
          return onDirectionsLoaded(dir2, decodedFromPolyline(dir2));
        }
        throw new Error(dir.hata || `HTTP ${dirRes.status}`);
      }
      const options = dir.routes || [];
      if (!options.length) throw new Error("Rota bulunamadi");
      setProvider(dir.provider || "");
      setRouteOptions(options);
      const parseNum = (txt) => {
        const m = String(txt || "").match(/[\d.,]+/);
        if (!m) return Number.POSITIVE_INFINITY;
        return Number(String(m[0]).replace(",", "."));
      };
      const best = [...options].sort((a, b) => {
        const sa = parseNum(a.sure);
        const sb = parseNum(b.sure);
        if (sa !== sb) return sa - sb;
        return parseNum(a.mesafe) - parseNum(b.mesafe);
      })[0];
      const decoded = polyline.decode(best.polyline || "").map(([lat, lng]) => ({ latitude: lat, longitude: lng }));
      const [oGeoRes, dGeoRes] = await Promise.all([
        fetch(`${api.geocode}?q=${encodeURIComponent(originParam)}`),
        fetch(`${api.geocode}?q=${encodeURIComponent(destParam)}`),
      ]);
      const oGeo = oGeoRes.ok ? await oGeoRes.json() : null;
      const dGeo = dGeoRes.ok ? await dGeoRes.json() : null;
      setOriginCoord(oGeo && Number.isFinite(Number(oGeo.lat)) ? { latitude: Number(oGeo.lat), longitude: Number(oGeo.lng) } : null);
      setDestCoord(dGeo && Number.isFinite(Number(dGeo.lat)) ? { latitude: Number(dGeo.lat), longitude: Number(dGeo.lng) } : null);

      onDirectionsLoaded({ ...dir, routes: [best] }, decoded);
      setErr("");
    } catch (e) {
      setErr(e.message);
    }
  };

  const decodedFromPolyline = (d) => {
    const route = (d?.routes || [])[0];
    return polyline.decode(route?.polyline || "").map(([lat, lng]) => ({ latitude: lat, longitude: lng }));
  };

  const onDirectionsLoaded = async (dirData, decoded) => {
    const options = dirData.routes || [];
    const best = options[0];
    setProvider(dirData.provider || "");
    setRouteOptions(options);
    setSelectedRouteId(best?.id ?? 0);
    setRouteInfo(best);
    setRouteCoords(decoded);
    setNavActive(false);
    setTargetStationIdx(0);
    setLastTargetDist(null);
    setNotifiedStationId("");
    await rotaIstasyonlariniYukle(decoded, null);
  };

  const rotaIstasyonlariniYukle = async (coords, fallbackPoint) => {
    const points = [];
    if (coords.length > 2) {
      let last = coords[0];
      let accKm = 0;
      for (let i = 1; i < coords.length; i++) {
        const cur = coords[i];
        accKm += kmMesafe(last.latitude, last.longitude, cur.latitude, cur.longitude);
        if (accKm >= 5) {
          points.push(cur);
          accKm = 0;
        }
        last = cur;
        if (points.length >= 10) break;
      }
    }
    if (!points.length && fallbackPoint) {
      points.push({ latitude: fallbackPoint.lat, longitude: fallbackPoint.lng });
    }

    const calls = points.map((p) =>
      fetch(
        `${api.nearby}?lat=${p.latitude}&lng=${p.longitude}&fuel_type=${fuelType}&strict_real=0`
      ).then((r) => r.json())
    );
    const results = await Promise.all(calls);
    const merged = new Map();
    results.forEach((res) => {
      (res.istasyonlar || []).forEach((s) => {
        const key = `${s.marka}-${s.ad}`;
        if (!merged.has(key) || Number(s.fiyat) < Number(merged.get(key).fiyat)) {
          merged.set(key, s);
        }
      });
    });
    const items = Array.from(merged.values())
      .sort((a, b) => Number(a.fiyat) - Number(b.fiyat))
      .slice(0, 10);
    setStations(items);
  };

  useEffect(() => {
    if (!mapRef.current) return;
    if (routeCoords.length > 1) {
      try {
        mapRef.current.fitToCoordinates(routeCoords, {
          edgePadding: { top: 50, right: 50, bottom: 50, left: 50 },
          animated: true,
        });
      } catch (_e) {}
    }
  }, [routeCoords]);

  useEffect(() => {
    if (!navActive || !live) return;
    // Uygun istasyon zinciri: hedef kaçırılırsa sıradakine geç
    if (stations.length > 0 && targetStationIdx < stations.length) {
      const target = stations[targetStationIdx];
      const d = kmMesafe(live.lat, live.lng, Number(target.lat), Number(target.lng));
      if (lastTargetDist !== null && lastTargetDist < 0.6 && d > lastTargetDist + 0.2) {
        const nextIdx = Math.min(targetStationIdx + 1, stations.length - 1);
        if (nextIdx !== targetStationIdx) {
          setTargetStationIdx(nextIdx);
        }
      }
      if (d <= 2.0 && target.id !== notifiedStationId) {
        setNotifiedStationId(target.id);
        notifyCheapStationAhead(target?.fiyat);
        Speech.speak(
          isEn
            ? "There is an economical station within two kilometers. Would you like to stop?"
            : "Yakinlarda ekonomik bir istasyon var, ugramak ister misiniz?",
          { language: isEn ? "en-US" : "tr-TR", rate: 0.95 }
        );
      }
      setLastTargetDist(d);
    }
  }, [navActive, live, stations, targetStationIdx, lastTargetDist, notifiedStationId, isEn]);

  useEffect(() => {
    if (!navActive || !routeInfo?.steps?.length || !live) return;
    const steps = routeInfo.steps;
    let best = null;
    let bestDist = Number.POSITIVE_INFINITY;
    steps.forEach((s) => {
      const c = s?.coordinate;
      if (!c) return;
      const d = kmMesafe(live.lat, live.lng, Number(c.lat), Number(c.lng));
      if (d < bestDist) {
        best = s;
        bestDist = d;
      }
    });
    if (best) setNextStep({ ...best, distanceKm: bestDist });
  }, [navActive, live, routeInfo]);

  useEffect(() => {
    if (!navActive || !live || !mapRef.current) return;
    try {
      mapRef.current.animateCamera(
        {
          center: { latitude: live.lat, longitude: live.lng },
          heading: Number(live.heading || 0),
          pitch: 40,
          zoom: 15,
        },
        { duration: 700 }
      );
    } catch (_e) {}
  }, [navActive, live]);

  const stationPinColor = (s) => {
    if (!stations.length) return "yellow";
    const min = Number(stations[0]?.fiyat || s.fiyat);
    const max = Number(stations[stations.length - 1]?.fiyat || s.fiyat);
    const v = Number(s.fiyat);
    if (v <= min + (max - min) * 0.25) return "green";
    if (v >= min + (max - min) * 0.75) return "red";
    return "yellow";
  };

  const stationCards = useMemo(
    () =>
      stations.map((s, i) => ({
        ...s,
        detourMin: Math.max(1, Math.round(Number(s.mesafe_km || 0) * 1.3)),
        saveTl: Math.max(0, Math.round((Number(stations[stations.length - 1]?.fiyat || s.fiyat) - Number(s.fiyat || 0)) * 40)),
        idx: i,
      })),
    [stations]
  );

  const kmMesafe = (lat1, lng1, lat2, lng2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  return (
    <ScrollView style={[styles.safe, { backgroundColor: dark ? "#0f1117" : "#f4f7fc" }]} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: dark ? "#fff" : "#1b2a45" }]}>Yol Rehberligi</Text>
      <TextInput
        style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
        value={originText}
        onChangeText={(t) => {
          setOriginText(t);
          setOriginId("");
          adresAra(t, setOriginSug);
        }}
        onSubmitEditing={onSearchSubmit}
        placeholder={isEn ? "From where?" : "Nereden"}
        placeholderTextColor="#8a8fa8"
      />
      {originSug.slice(0, 5).map((x) => (
        <Pressable key={x.place_id} style={styles.sug} onPress={() => { setOriginText(x.description); setOriginId(x.place_id); setOriginSug([]); }}>
          <Text style={styles.item}>{x.description}</Text>
        </Pressable>
      ))}

      <TextInput
        style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
        value={destText}
        onChangeText={(t) => {
          setDestText(t);
          setDestId("");
          adresAra(t, setDestSug);
        }}
        onSubmitEditing={onSearchSubmit}
        placeholder={isEn ? "Where to?" : "Nereye"}
        placeholderTextColor="#8a8fa8"
      />
      {destSug.slice(0, 5).map((x) => (
        <Pressable key={x.place_id} style={styles.sug} onPress={() => { setDestText(x.description); setDestId(x.place_id); setDestSug([]); }}>
          <Text style={styles.item}>{x.description}</Text>
        </Pressable>
      ))}

      <Pressable style={styles.btn} onPress={onSearchSubmit}>
        <Text style={styles.btnText}>Git</Text>
      </Pressable>
      {routeInfo ? (
        <Pressable
          style={[styles.btn, { backgroundColor: navActive ? "#2e7d32" : "#1565c0" }]}
          onPress={() => {
            setNavActive(true);
            setTargetStationIdx(0);
            setLastTargetDist(null);
          }}
        >
          <Text style={styles.btnText}>Yolculugu Baslat</Text>
        </Pressable>
      ) : null}

      {routeInfo ? <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>Rota: {routeInfo.mesafe} / {routeInfo.sure}</Text> : null}
      {provider ? <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>Rota Saglayici: {provider.toUpperCase()}</Text> : null}
      {routeOptions.length > 1 ? <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>En uygun rota otomatik secildi.</Text> : null}
      {nextStep ? (
        <View style={[styles.nextCard, dark ? styles.stationCardDark : styles.stationCardLight]}>
          <Text style={styles.stationTitle}>{isEn ? "Next turn" : "Siradaki Donus"}</Text>
          <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>{nextStep.instruction || "-"}</Text>
          <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
            {isEn ? "Remaining" : "Kalan"}: {routeInfo?.mesafe || "-"} / {routeInfo?.sure || "-"} | {nextStep.distanceKm?.toFixed(1)} km
          </Text>
        </View>
      ) : null}
      {locationErr ? <Text style={styles.err}>{locationErr}</Text> : null}
      {err ? <Text style={styles.err}>Hata: {err}</Text> : null}

      {MapViewCmp && MarkerCmp ? <MapViewCmp
        style={styles.map}
        ref={mapRef}
        initialRegion={TURKEY_REGION}
      >
        {navActive && live ? <MarkerCmp coordinate={{ latitude: live.lat, longitude: live.lng }} title="Konumum" pinColor="blue" /> : null}
        {originCoord ? <MarkerCmp coordinate={originCoord} title="Baslangic (A)" pinColor="green" /> : null}
        {destCoord ? <MarkerCmp coordinate={destCoord} title="Hedef (B)" pinColor="red" /> : null}
        {routeCoords.length > 1 && PolylineCmp ? <PolylineCmp coordinates={routeCoords} strokeWidth={4} strokeColor="#f1c40f" /> : null}
        {stations.map((s) => (
          <MarkerCmp
            key={`${s.id}-${s.ad}-${s.lat}-${s.lng}`}
            coordinate={{ latitude: Number(s.lat), longitude: Number(s.lng) }}
            pinColor={stationPinColor(s)}
            title={`${s.marka} - ${s.ad}`}
            description={`Fiyat: ${s.fiyat} | Mesafe: ${s.mesafe_km} km`}
          />
        ))}
      </MapViewCmp> : <View style={[styles.map, styles.stationCard, dark ? styles.stationCardDark : styles.stationCardLight]}><Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>Harita modulu acilamadi.</Text></View>}
      <FlatList
        horizontal
        data={stationCards}
        keyExtractor={(it) => `op-${it.id}-${it.idx}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
        renderItem={({ item }) => (
          <View style={[styles.opCard, dark ? styles.stationCardDark : styles.stationCardLight]}>
            <Text style={[styles.stationTitle, dark ? styles.stationTitleDark : styles.stationTitleLight]} numberOfLines={1}>{item.ad}</Text>
            <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>{item.fiyat} TL</Text>
            <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
              {isEn ? "Detour" : "Yoldan"} {item.detourMin} {isEn ? "min" : "dk"} • {item.saveTl} TL {isEn ? "save" : "tasarruf"}
            </Text>
          </View>
        )}
      />
      {stations.map((s) => (
        <View key={`lst-${s.id}-${s.ad}`} style={[styles.stationCard, dark ? styles.stationCardDark : styles.stationCardLight]}>
          <Text style={[styles.stationTitle, dark ? styles.stationTitleDark : styles.stationTitleLight]}>{s.marka} | {s.ad}</Text>
          <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>Fiyat: {s.fiyat} TL ({fuelType})</Text>
          <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>Mesafe: {s.mesafe_km} km</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0f1117" },
  container: { padding: 14, gap: 8, paddingBottom: 170 },
  title: { color: "#fff", fontSize: 18, fontWeight: "700" },
  input: { borderRadius: 8, padding: 10, borderWidth: 1 },
  inputDark: { backgroundColor: "#1a1d27", color: "#fff", borderColor: "#2a3040" },
  inputLight: { backgroundColor: "#ffffff", color: "#1b2a45", borderColor: "#cfdcf2" },
  sug: { backgroundColor: "#1f2430", borderRadius: 8, padding: 8 },
  item: {},
  itemDark: { color: "#d2d5df" },
  itemLight: { color: "#2d3f5f" },
  btn: { backgroundColor: "#f1c40f", borderRadius: 8, padding: 10 },
  btnText: { color: "#111", textAlign: "center", fontWeight: "700" },
  nextCard: { borderRadius: 10, borderWidth: 1, padding: 10, marginTop: 4 },
  opCard: { width: 220, borderRadius: 10, borderWidth: 1, padding: 10 },
  routeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  routeChip: { backgroundColor: "#1f2430", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  routeChipActive: { backgroundColor: "#f1c40f" },
  routeChipText: { color: "#d2d5df", fontSize: 12, fontWeight: "700" },
  routeChipTextActive: { color: "#111" },
  map: { height: 340, borderRadius: 10, marginTop: 8 },
  stationCard: { borderRadius: 10, borderWidth: 1, padding: 10, marginTop: 8 },
  stationCardDark: { backgroundColor: "#1a1d27", borderColor: "#2a3040" },
  stationCardLight: { backgroundColor: "#ffffff", borderColor: "#d7e2f2" },
  stationTitle: { fontWeight: "700" },
  stationTitleDark: { color: "#fff" },
  stationTitleLight: { color: "#374151" },
  err: { color: "#ff6b6b" },
});
