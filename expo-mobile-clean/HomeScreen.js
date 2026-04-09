import { useEffect, useMemo, useRef, useState } from "react";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import { ActivityIndicator, Dimensions, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { notifyDiscount, notifyPriceHike } from "./NotificationService";
let MapViewCmp = null;
let MarkerCmp = null;
let CircleCmp = null;
try {
  // eslint-disable-next-line global-require
  const maps = require("react-native-maps");
  MapViewCmp = maps?.default || null;
  MarkerCmp = maps?.Marker || null;
  CircleCmp = maps?.Circle || null;
} catch (_e) {}

function fillNulls(values) {
  const out = [];
  let last = null;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || v === undefined) {
      out[i] = last;
    } else {
      const n = Number(v);
      out[i] = Number.isFinite(n) ? n : last;
      last = out[i];
    }
  }
  const firstValid = out.find((v) => v !== null && v !== undefined);
  return out.map((v) => (v === null || v === undefined ? firstValid : v));
}

function LineChart({ values, color, height = 96, dark = false }) {
  const safeValues = Array.isArray(values) ? fillNulls(values) : [];
  const valid = safeValues.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
  const hasData = valid.length >= 2;

  const width = Math.max(260, Dimensions.get("window").width - 32);
  const padX = 6;
  const padYTop = 10;
  const padYBottom = 18;
  const wInner = width - padX * 2;
  const hInner = height - padYTop - padYBottom;
  const n = safeValues.length;
  const lineWidth = 2;

  if (!hasData) {
    return (
      <View style={{ height, justifyContent: "center" }}>
        <Text style={{ color: dark ? "#9fb4d6" : "#546a8a", fontWeight: "700" }}>Grafik verisi yok</Text>
      </View>
    );
  }

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const denom = max - min;

  const points = safeValues.map((v, i) => {
    const x = padX + (n <= 1 ? 0 : (i * wInner) / (n - 1));
    const t = denom === 0 ? 0.5 : (v - min) / denom;
    const y = padYTop + (1 - t) * hInner;
    return { x, y, v };
  });

  const segments = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

    segments.push(
      <View
        // eslint-disable-next-line react/no-array-index-key
        key={`seg-${i}`}
        style={{
          position: "absolute",
          left: p1.x - dist / 2,
          top: p1.y - lineWidth / 2,
          width: dist,
          height: lineWidth,
          backgroundColor: color,
          transform: [{ rotate: `${angle}deg` }],
          borderRadius: 2,
          opacity: 0.95,
        }}
      />
    );
  }

  const circles = points.map((p, i) => (
    <View
      // eslint-disable-next-line react/no-array-index-key
      key={`pt-${i}`}
      style={{
        position: "absolute",
        left: p.x - 3.2,
        top: p.y - 3.2,
        width: 6.4,
        height: 6.4,
        borderRadius: 3.2,
        backgroundColor: color,
      }}
    />
  ));

  const gridColor = dark ? "rgba(255,255,255,0.06)" : "rgba(20,40,70,0.08)";

  return (
    <View style={{ width, height }}>
      {/* Basit ızgara (okunabilirliği arttırır) */}
      <View style={{ position: "absolute", left: 0, right: 0, top: padYTop, height: 1, backgroundColor: gridColor }} />
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: padYTop + hInner / 2,
          height: 1,
          backgroundColor: gridColor,
        }}
      />
      <View style={{ position: "absolute", left: 0, right: 0, top: padYTop + hInner, height: 1, backgroundColor: gridColor }} />

      {segments}
      {circles}
    </View>
  );
}

function MultiLineChart({ series, height = 120, dark = false }) {
  const width = Math.max(260, Dimensions.get("window").width - 32);
  const padX = 6;
  const padYTop = 10;
  const padYBottom = 18;
  const wInner = width - padX * 2;
  const hInner = height - padYTop - padYBottom;
  const lineWidth = 2;
  const gridColor = dark ? "rgba(255,255,255,0.06)" : "rgba(20,40,70,0.08)";

  const prepared = (series || [])
    .map((s) => ({ ...s, values: fillNulls(Array.isArray(s.values) ? s.values : []) }))
    .filter((s) => s.values.length >= 2);
  if (prepared.length === 0) {
    return (
      <View style={{ height, justifyContent: "center" }}>
        <Text style={{ color: dark ? "#9fb4d6" : "#546a8a", fontWeight: "700" }}>Grafik verisi yok</Text>
      </View>
    );
  }

  const all = prepared.flatMap((s) => s.values).filter((v) => v !== null && v !== undefined && Number.isFinite(v));
  if (all.length < 2) return null;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const denom = max - min;

  return (
    <View style={{ width, height }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: padYTop, height: 1, backgroundColor: gridColor }} />
      <View style={{ position: "absolute", left: 0, right: 0, top: padYTop + hInner / 2, height: 1, backgroundColor: gridColor }} />
      <View style={{ position: "absolute", left: 0, right: 0, top: padYTop + hInner, height: 1, backgroundColor: gridColor }} />
      {prepared.map((s) => {
        const n = s.values.length;
        const points = s.values.map((v, i) => {
          const x = padX + (n <= 1 ? 0 : (i * wInner) / (n - 1));
          const t = denom === 0 ? 0.5 : (v - min) / denom;
          const y = padYTop + (1 - t) * hInner;
          return { x, y };
        });
        return points.slice(0, -1).map((p1, i) => {
          const p2 = points[i + 1];
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          return (
            <View
              key={`${s.key}-seg-${i}`}
              style={{
                position: "absolute",
                left: p1.x - dist / 2,
                top: p1.y - lineWidth / 2,
                width: dist,
                height: lineWidth,
                backgroundColor: s.color,
                transform: [{ rotate: `${angle}deg` }],
                borderRadius: 2,
                opacity: 0.95,
              }}
            />
          );
        });
      })}
    </View>
  );
}

export default function HomeScreen({ shared, newsMode = false }) {
  const { baseUrl, setBaseUrl, fuelType, setFuelType, selectedFuels, setSelectedFuels, language, theme } = shared;
  const dark = theme !== "light";
  const isEn = language === "en";
  const [baseUrlDraft, setBaseUrlDraft] = useState(baseUrl);
  const [city, setCity] = useState("konum");
  const [cityInput, setCityInput] = useState("");
  const [cityList, setCityList] = useState([]);
  const [cityFiltered, setCityFiltered] = useState([]);
  const [list, setList] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [aiAdvice, setAiAdvice] = useState(null);
  const [marketDash, setMarketDash] = useState(null);
  const [fuelGraph, setFuelGraph] = useState(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [activeNews, setActiveNews] = useState(null);
  const [loading, setLoading] = useState(false);
  const [hata, setHata] = useState("");
  const [mapCenter, setMapCenter] = useState(null);
  const [cityPreviewCenter, setCityPreviewCenter] = useState(null);
  const [mapStations, setMapStations] = useState([]);
  const [mapRegion, setMapRegion] = useState(null);
  const [konumUyari, setKonumUyari] = useState("");
  const [showIntroCircle, setShowIntroCircle] = useState(false);
  const mapRef = useRef(null);
  const lastNotifKeyRef = useRef("");

  const normalizeCityInput = (txt) => {
    const q = (txt || "").trim().toLowerCase();
    if (!q) return "";
    if (cityList.includes(q)) return q;
    const parts = q.split(/[\s,;/-]+/).filter(Boolean);
    for (const p of parts) {
      if (cityList.includes(p)) return p;
    }
    for (const c of cityList) {
      if (q.includes(c)) return c;
    }
    return q;
  };

  const api = useMemo(() => {
    const root = baseUrl.trim().replace(/\/+$/, "");
    return {
      nearby: `${root}/api/stations/nearby`,
      forecast: `${root}/api/forecast?fuel_type=benzin`,
      aiAdvice: `${root}/api/ai/advice?lang=${language}`,
      aiSignals: `${root}/api/ai/signals?lang=${language}`,
      aiMarket: `${root}/api/ai/market-dashboard?lang=${language}`,
      graph: `${root}/api/fuel/change-graph?limit=12`,
      aiChat: `${root}/api/ai/chat`,
      cities: `${root}/api/tr/cities`,
      cityCenter: `${root}/api/tr/city-center`,
    };
  }, [baseUrl, language]);

  useEffect(() => {
    setBaseUrlDraft(baseUrl);
  }, [baseUrl]);

  const yukle = async () => {
    setLoading(true);
    setNewsLoading(!!newsMode);
    try {
      let lat;
      let lng;
      if (city === "konum") {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") throw new Error("Konum izni gerekli");
        const p = await Location.getCurrentPositionAsync({});
        lat = p.coords.latitude;
        lng = p.coords.longitude;
      } else {
        const cRes = await fetch(`${api.cityCenter}?city=${encodeURIComponent(city)}`);
        if (!cRes.ok) throw new Error("Sehir koordinati alinamadi");
        const c = await cRes.json();
        lat = c.lat;
        lng = c.lng;
      }

      const radiusParam = city === "konum" ? "&radius_km=5" : "";
      let nearRes = await fetch(`${api.nearby}?lat=${lat}&lng=${lng}&fuel_type=benzin&city=${encodeURIComponent(city)}&strict_real=1&limit=50${radiusParam}`);
      let n = await nearRes.json();
      let fiyatNotu = "";
      if (!nearRes.ok) {
        // Gerçek kaynak anlık cevap vermezse uygulama tamamen boş kalmasın.
        const nearFallbackRes = await fetch(`${api.nearby}?lat=${lat}&lng=${lng}&fuel_type=benzin&city=${encodeURIComponent(city)}&strict_real=0&limit=50${radiusParam}`);
        const fallbackJson = await nearFallbackRes.json();
        if (!nearFallbackRes.ok) throw new Error(n.hata || fallbackJson.hata || `HTTP ${nearFallbackRes.status}`);
        nearRes = nearFallbackRes;
        n = fallbackJson;
        fiyatNotu = "Gercek fiyat gecici olarak alinamadi; yedek veri gosteriliyor.";
      }
      let listData = n;
      let mapData = n;
      if (city === "konum") {
        const resolvedCity = n.city || "istanbul";
        mapData = n;
        setKonumUyari((n && n.konum_uyari) || "");
        setShowIntroCircle(true);
        const ccRes = await fetch(`${api.cityCenter}?city=${encodeURIComponent(resolvedCity)}`);
        if (ccRes.ok) {
          const cc = await ccRes.json();
          setCityPreviewCenter({ lat: cc.lat, lng: cc.lng });
        } else {
          setCityPreviewCenter(null);
        }
      } else {
        setCityPreviewCenter(null);
        setKonumUyari("");
      }
      const [foreRes, aiRes, sigRes, mdRes] = await Promise.all([fetch(`${api.forecast}&lang=${language}`), fetch(api.aiAdvice), fetch(api.aiSignals), fetch(api.aiMarket)]);
      const f = foreRes.ok ? await foreRes.json() : null;
      const ai = aiRes.ok ? await aiRes.json() : null;
      const sig = sigRes.ok ? await sigRes.json() : null;
      const md = mdRes.ok ? await mdRes.json() : null;
      let g = null;
      if (newsMode) {
        const gRes = await fetch(api.graph);
        g = gRes.ok ? await gRes.json() : null;
      }
      setList((listData.istasyonlar || []));
      setMapStations(city === "konum" ? (mapData.istasyonlar || []) : (listData.istasyonlar || []));
      setMapCenter({ lat, lng });
      setMapRegion({
        latitude: lat,
        longitude: lng,
        latitudeDelta: city === "konum" ? 0.018 : 0.12,
        longitudeDelta: city === "konum" ? 0.018 : 0.12,
      });
      setForecast(f || null);
      setAiAdvice(sig || ai);
      setMarketDash(md);
      setFuelGraph(g);
      setHata(fiyatNotu);
    } catch (e) {
      setHata(e.message);
    } finally {
      setLoading(false);
      setNewsLoading(false);
    }
  };

  useEffect(() => {
    yukle();
  }, [baseUrl, city, newsMode, language]);

  useEffect(() => {
    if (city !== "konum" || !mapRef.current || !mapCenter) return;
    if (cityPreviewCenter) {
      mapRef.current.animateToRegion(
        {
          latitude: cityPreviewCenter.lat,
          longitude: cityPreviewCenter.lng,
          latitudeDelta: 0.45,
          longitudeDelta: 0.45,
        },
        350
      );
      const t = setTimeout(() => {
        mapRef.current?.animateToRegion(
          {
            latitude: mapCenter.lat,
            longitude: mapCenter.lng,
            latitudeDelta: 0.018,
            longitudeDelta: 0.018,
          },
          700
        );
      }, 650);
      return () => clearTimeout(t);
    }
    mapRef.current.animateToRegion(
      {
        latitude: mapCenter.lat,
        longitude: mapCenter.lng,
        latitudeDelta: 0.018,
        longitudeDelta: 0.018,
      },
      500
    );
  }, [city, mapCenter, cityPreviewCenter]);

  useEffect(() => {
    if (city !== "konum" || !showIntroCircle) return;
    const t = setTimeout(() => setShowIntroCircle(false), 1800);
    return () => clearTimeout(t);
  }, [city, showIntroCircle]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(api.cities);
        if (!res.ok) return;
        const j = await res.json();
        setCityList(j.sehirler || []);
        setCityFiltered(j.sehirler || []);
      } catch (_e) {}
    })();
  }, [api.cities]);

  useEffect(() => {
    const q = cityInput.trim().toLowerCase();
    if (!q) {
      setCityFiltered([]);
      return;
    }
    const guessed = normalizeCityInput(q);
    const contains = cityList.filter((x) => x.includes(q));
    if (cityList.includes(guessed) && !contains.includes(guessed)) {
      setCityFiltered([guessed, ...contains]);
      return;
    }
    setCityFiltered(contains);
  }, [cityInput, cityList]);

  const readNewsDetail = (item) => {
    const text = `${item?.title || ""}. ${item?.detail || ""}`.trim();
    if (!text) return;
    setActiveNews(item);
    try {
      Speech.stop();
      Speech.speak(text, { language: isEn ? "en-US" : "tr-TR", rate: 0.95, pitch: 1.0 });
    } catch (_e) {}
  };

  const riskMeta = useMemo(() => {
    const conf = Number(aiAdvice?.confidence || 0);
    if (aiAdvice?.action === "buy" && conf >= 80) return { label: isEn ? "High Risk" : "Yuksek Risk", color: "#e74c3c", bg: "#3a1717" };
    if (conf >= 60) return { label: isEn ? "Medium Risk" : "Orta Risk", color: "#f1c40f", bg: "#3b3212" };
    return { label: isEn ? "Low Risk" : "Dusuk Risk", color: "#2ecc71", bg: "#113325" };
  }, [aiAdvice, isEn]);

  const graphTrendMeta = useMemo(() => {
    if (!fuelGraph) return null;
    const calc = (arr) => {
      if (!Array.isArray(arr) || arr.length < 2) return null;
      const filled = fillNulls(arr);
      const nums = filled.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
      if (nums.length < 2) return null;
      const first = nums[0];
      const last = nums[nums.length - 1];
      if (!Number.isFinite(first) || first === 0) return null;
      return ((last - first) / first) * 100;
    };

    const b = calc(fuelGraph?.benzin_tahmini);
    const m = calc(fuelGraph?.motorin_tahmini);
    const l = calc(fuelGraph?.lpg_tahmini);

    const dir = (pct) => {
      if (pct === null) return { text: "--", tone: "muted" };
      if (pct > 0.5) return { text: `Artis (~${pct.toFixed(1)}%)`, tone: "up" };
      if (pct < -0.5) return { text: `Dususu (~${Math.abs(pct).toFixed(1)}%)`, tone: "down" };
      return { text: `Yakin yatay (~${pct.toFixed(1)}%)`, tone: "flat" };
    };

    return {
      benzin: dir(b),
      motorin: dir(m),
      lpg: dir(l),
    };
  }, [fuelGraph]);

  const graphInsightText = useMemo(() => {
    if (!graphTrendMeta) return null;
    const toneText = (t) => (t === "up" ? "artis egiliminde" : t === "down" ? "dususu egiliminde" : "yakin yatay");
    return `Benzin: ${toneText(graphTrendMeta?.benzin?.tone)} | Motorin: ${toneText(graphTrendMeta?.motorin?.tone)} | LPG: ${toneText(
      graphTrendMeta?.lpg?.tone
    )}`;
  }, [graphTrendMeta]);

  const fuelMeta = useMemo(
    () => ({
      benzin: { short: "B", label: "BENZIN", color: "#8B1E3F" },
      motorin: { short: "M", label: "MOTORIN", color: "#2F343A" },
      lpg: { short: "LPG", label: "LPG", color: "#1F7A8C" },
    }),
    []
  );
  const selectedFuelList = useMemo(() => {
    const cur = Array.isArray(selectedFuels) && selectedFuels.length ? selectedFuels : [fuelType];
    return cur.filter((x) => x === "benzin" || x === "motorin" || x === "lpg").slice(0, 3);
  }, [selectedFuels, fuelType]);

  const visibleStations = useMemo(() => {
    if (city !== "konum") return list;
    if (!Array.isArray(mapStations) || mapStations.length === 0) return [];
    if (!mapRegion) return mapStations;
    const halfLat = Math.abs(Number(mapRegion.latitudeDelta || 0.018)) / 2;
    const halfLng = Math.abs(Number(mapRegion.longitudeDelta || 0.018)) / 2;
    const minLat = Number(mapRegion.latitude) - halfLat;
    const maxLat = Number(mapRegion.latitude) + halfLat;
    const minLng = Number(mapRegion.longitude) - halfLng;
    const maxLng = Number(mapRegion.longitude) + halfLng;
    return mapStations.filter((s) => {
      const lat = Number(s.lat);
      const lng = Number(s.lng);
      return Number.isFinite(lat) && Number.isFinite(lng) && lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
    });
  }, [city, list, mapStations, mapRegion]);

  const stationSortValue = useMemo(
    () => (s) => {
      const fuels = selectedFuelList.length ? selectedFuelList : [fuelType];
      const nums = fuels
        .map((ft) => Number(s?.[ft]))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (!nums.length) return Number.POSITIVE_INFINITY;
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    },
    [selectedFuelList, fuelType]
  );
  const sortedVisibleStations = useMemo(
    () => [...visibleStations].sort((a, b) => stationSortValue(a) - stationSortValue(b)),
    [visibleStations, stationSortValue]
  );
  const sortedMapStations = useMemo(
    () => [...mapStations].sort((a, b) => stationSortValue(a) - stationSortValue(b)),
    [mapStations, stationSortValue]
  );

  useEffect(() => {
    if (!marketDash?.ok) return;
    const selFuel = Array.isArray(selectedFuels) && selectedFuels.length ? selectedFuels[0] : fuelType;
    const fuelLabel = selFuel === "motorin" ? "Motorin" : selFuel === "lpg" ? "LPG" : "Benzin";
    const signal = String(marketDash?.fuel_cards?.[selFuel]?.signal || marketDash?.action || "").toUpperCase();
    const conf = Number(marketDash?.confidence || 0);
    const msg = String(marketDash?.message || "").toLowerCase();
    const key = `${signal}-${conf}-${fuelLabel}-${msg}`;
    if (key === lastNotifKeyRef.current) return;
    if (signal === "AL" && conf >= 80) {
      lastNotifKeyRef.current = key;
      notifyPriceHike(fuelLabel);
      return;
    }
    if ((signal === "BEKLE" || signal === "WAIT") && conf >= 70 && (msg.includes("indirim") || msg.includes("discount"))) {
      lastNotifKeyRef.current = key;
      notifyDiscount();
    }
  }, [marketDash, selectedFuels, fuelType]);

  return (
    <ScrollView
      style={[styles.safe, { backgroundColor: dark ? "#080b13" : "#F5F7FA" }]}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={yukle} />}
    >
      <TextInput
        style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
        value={baseUrlDraft}
        onChangeText={setBaseUrlDraft}
        autoCapitalize="none"
        placeholder="http://192.168.1.x:5000"
        placeholderTextColor="#8a8fa8"
        onSubmitEditing={() => {
          const next = baseUrlDraft.trim();
          if (next && next !== baseUrl) setBaseUrl(next);
        }}
      />
      <Pressable
        style={[styles.applyBtn, dark ? styles.applyBtnDark : styles.applyBtnLight]}
        onPress={() => {
          const next = baseUrlDraft.trim();
          if (next && next !== baseUrl) setBaseUrl(next);
        }}
      >
        <Text style={[styles.applyBtnText, dark ? styles.applyBtnTextDark : styles.applyBtnTextLight]}>API URL Kaydet</Text>
      </Pressable>

      {!newsMode ? (
        <>
      {!newsMode ? (
        <>
          <View style={styles.fuelRow}>
            {["benzin", "motorin", "lpg"].map((t) => {
              const active = Array.isArray(selectedFuels) ? selectedFuels.includes(t) : fuelType === t;
              return (
                <Pressable
                  key={`ft-${t}`}
                  style={[styles.fuelChip, active && styles.fuelChipActive]}
                  onPress={() => {
                    const cur = Array.isArray(selectedFuels) && selectedFuels.length ? [...selectedFuels] : [fuelType];
                    const exists = cur.includes(t);
                    let next = cur;
                    if (exists) {
                      next = cur.filter((x) => x !== t);
                      if (next.length === 0) next = [t];
                    } else {
                      // en fazla 3 secilsin
                      next = cur.length >= 3 ? [cur[1], cur[2], t] : [...cur, t];
                    }
                    setSelectedFuels(next);
                    setFuelType(t);
                  }}
                >
                  <Text style={[styles.fuelChipText, active && styles.fuelChipTextActive]}>{t.toUpperCase()}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
            value={cityInput}
            onChangeText={setCityInput}
            autoCapitalize="none"
            placeholder="Sehir yaz (tum Turkiye)"
            placeholderTextColor="#8a8fa8"
            onSubmitEditing={() => {
              const c = normalizeCityInput(cityInput);
              if (c === "konum" || cityList.includes(c)) setCity(c);
            }}
          />
          <View style={styles.cityRow}>
            <Pressable style={[styles.cityChip, city === "konum" && styles.cityChipActive]} onPress={() => setCity("konum")}>
              <Text style={[styles.cityChipText, city === "konum" && styles.cityChipTextActive]}>KONUM</Text>
            </Pressable>
          </View>
          {cityFiltered.length > 0 ? (
            <View style={[styles.cityDropdown, dark ? styles.cityDropdownDark : styles.cityDropdownLight]}>
              {cityFiltered.slice(0, 15).map((c) => (
                <Pressable
                  key={c}
                  onPress={() => {
                    setCity(c);
                    setCityInput(c);
                    setCityFiltered([]);
                  }}
                  style={styles.cityOption}
                >
                  <Text style={[styles.cityOptionText, dark ? styles.cityOptionTextDark : styles.cityOptionTextLight]}>{c.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
          ) : cityInput.trim().length >= 2 ? (
            <View style={[styles.cityDropdown, dark ? styles.cityDropdownDark : styles.cityDropdownLight]}>
              <View style={styles.cityOption}>
                <Text style={[styles.cityOptionText, dark ? styles.cityOptionTextDark : styles.cityOptionTextLight]}>Sonuc yok</Text>
              </View>
            </View>
          ) : null}
        </>
      ) : null}
        </>
      ) : null}

      {newsMode ? (
        <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
          <Text style={[styles.title, dark ? styles.titleDark : styles.titleLight]}>{isEn ? "News & Forecasts" : "Haberler & Tahminler"}</Text>
          <View style={[styles.riskCard, { backgroundColor: riskMeta.bg, borderColor: riskMeta.color }]}>
            <Text style={[styles.riskTitle, { color: riskMeta.color }]}>{riskMeta.label}</Text>
            <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>{isEn ? "Score" : "Skor"}: %{aiAdvice?.confidence ?? "--"}</Text>
          </View>
          <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
            {isEn ? "Global signal: Brent change" : "Global sinyal: Brent degisimi"} %{forecast?.girdi?.brent_degisim ?? "--"}
          </Text>
          <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
            {isEn ? "FX signal: USD/TRY change" : "Doviz sinyali: USD/TRY degisimi"} %{forecast?.girdi?.kur_degisim ?? "--"}
          </Text>
          <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
            {isEn ? "Regional signal: Mediterranean trend" : "Bolgesel sinyal: Akdeniz trendi"} %{forecast?.bes_gun_trend?.akdeniz_degisim_yuzde ?? "--"}
          </Text>
          {(aiAdvice?.reasons || []).map((r, i) => (
            <Text key={`rs-${i}`} style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>- {r}</Text>
          ))}
          {(aiAdvice?.headlines || []).slice(0, 4).map((h, i) => (
            <Text key={`hd-${i}`} style={styles.headline}>• {h}</Text>
          ))}
          <Text style={styles.warn}>{aiAdvice?.message || forecast?.tavsiye || "--"}</Text>
          <Text style={styles.item}>
            {isEn ? "Decision" : "Karar"}: {(aiAdvice?.action || "--").toUpperCase()} | {isEn ? "Confidence" : "Guven"}: %{aiAdvice?.confidence ?? "--"}
          </Text>

          {/* Grafik: Model tabanli petrol trendi */}
          <View style={styles.chartBlock}>
            <Text style={[styles.sectionTitle, dark ? styles.sectionTitleDark : styles.sectionTitleLight]}>{isEn ? "Fuel Multi-Line Chart" : "Birlesik Yakit Grafigi"}</Text>
            {fuelGraph ? (
              <>
                <View style={styles.chartItem}>
                  <MultiLineChart
                    dark={dark}
                    series={[
                      { key: "benzin", color: "#8B1E3F", values: fuelGraph?.benzin_tahmini },
                      { key: "motorin", color: "#2F343A", values: fuelGraph?.motorin_tahmini },
                      { key: "lpg", color: "#1F7A8C", values: fuelGraph?.lpg_tahmini },
                    ]}
                  />
                  <View style={styles.legendRow}>
                    <Text style={[styles.legendItem, { color: "#8B1E3F" }]}>Benzin</Text>
                    <Text style={[styles.legendItem, { color: "#2F343A" }]}>Motorin</Text>
                    <Text style={[styles.legendItem, { color: "#1F7A8C" }]}>LPG</Text>
                  </View>
                </View>
                <View style={styles.signalGrid}>
                  {["benzin", "motorin", "lpg"].map((k) => (
                    <View key={`fuel-card-${k}`} style={[styles.signalCard, dark ? styles.rowDark : styles.rowLight]}>
                      <Text style={[styles.station, dark ? styles.stationDark : styles.stationLight]}>{k.toUpperCase()}</Text>
                      <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
                        {(marketDash?.fuel_cards?.[k]?.signal || "BEKLE").toUpperCase()} • %{marketDash?.fuel_cards?.[k]?.score ?? "--"}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Basit "petrol artinca ne olur" yorum */}
                <Text style={[styles.chartInsight, dark ? styles.chartInsightDark : styles.chartInsightLight]}>{graphInsightText}</Text>
                <View style={styles.newsListWrap}>
                  <Text style={[styles.sectionTitle, dark ? styles.sectionTitleDark : styles.sectionTitleLight]}>
                    {isEn ? "Latest News (tap to read)" : "Son Haberler (dokununca okunur)"}
                  </Text>
                  {(marketDash?.headline_details || aiAdvice?.headline_details || []).slice(0, 8).map((n, i) => (
                    <Pressable key={`nd-${i}`} style={[styles.newsItem, dark ? styles.rowDark : styles.rowLight]} onPress={() => readNewsDetail(n)}>
                      <Text style={[styles.station, { marginBottom: 4 }]}>{n.title}</Text>
                      <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]} numberOfLines={3}>
                        {n.detail || n.title}
                      </Text>
                      <Text style={[styles.meta, { marginTop: 4 }]}>{isEn ? "Tap to read aloud" : "Detayi sesli oku"}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : (
              <View style={styles.loadingWrap}>
                {newsLoading ? <ActivityIndicator size="small" color={dark ? "#a9c7f3" : "#49618a"} /> : null}
                <Text style={[styles.chartLoading, dark ? styles.chartLoadingDark : styles.chartLoadingLight]}>{newsLoading ? (isEn ? "Loading..." : "Yukleniyor...") : "-"}</Text>
              </View>
            )}
          </View>

        </View>
      ) : (
        <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
          <Text style={[styles.title, dark ? styles.titleDark : styles.titleLight]}>
            {city === "konum" ? "" : "Guncel Akaryakit Fiyatlari - "}{city === "konum" ? "Mevcut Konum" : city.toUpperCase()}
          </Text>
          {mapCenter && MapViewCmp && MarkerCmp ? (
            <MapViewCmp
              ref={mapRef}
              style={styles.map}
              region={{
                latitude: mapRegion?.latitude ?? mapCenter.lat,
                longitude: mapRegion?.longitude ?? mapCenter.lng,
                latitudeDelta: mapRegion?.latitudeDelta ?? (city === "konum" ? 0.018 : 0.12),
                longitudeDelta: mapRegion?.longitudeDelta ?? (city === "konum" ? 0.018 : 0.12),
              }}
              onRegionChangeComplete={(r) => setMapRegion(r)}
            >
              <MarkerCmp coordinate={{ latitude: mapCenter.lat, longitude: mapCenter.lng }} title="Merkez/Konum" pinColor="dodgerblue" />
              {city === "konum" && showIntroCircle && CircleCmp ? (
                <CircleCmp
                  center={{ latitude: mapCenter.lat, longitude: mapCenter.lng }}
                  radius={5000}
                  strokeColor="rgba(30,144,255,0.8)"
                  fillColor="rgba(30,144,255,0.15)"
                />
              ) : null}
              {sortedMapStations.map((s) => (
                <MarkerCmp
                  key={`hm-${s.id}-${s.ad}`}
                  coordinate={{ latitude: Number(s.lat), longitude: Number(s.lng) }}
                  title={s.ad}
                  description={`${s.fiyat} TL • ${s.mesafe_km} km`}
                />
              ))}
            </MapViewCmp>
          ) : (
            <View style={[styles.map, styles.mapLoading]}>
              <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>{mapCenter ? "Harita modulu acilamadi..." : "Konum aliniyor..."}</Text>
            </View>
          )}
          {sortedVisibleStations.map((s) => (
            <View key={s.id} style={[styles.row, dark ? styles.rowDark : styles.rowLight]}>
              <Text style={[styles.station, dark ? styles.stationDark : styles.stationLight]} numberOfLines={1} ellipsizeMode="tail">{s.ad}</Text>
              <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>Mesafe: {s.mesafe_km} km</Text>
              <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
                {(selectedFuelList.length ? selectedFuelList : [fuelType])
                  .map((ft) => `${fuelMeta[ft].label} ${s?.[ft] ?? "--"} TL`)
                  .join(" • ")}
              </Text>
              {s.fiyat_kaynagi ? <Text style={styles.meta}>Kaynak: {s.fiyat_kaynagi}</Text> : null}
            </View>
          ))}
        </View>
      )}
      {hata ? <Text style={[styles.error, dark ? styles.errorDark : styles.errorLight]}>Hata: {hata}</Text> : null}
      <Modal visible={!!activeNews} transparent animationType="slide" onRequestClose={() => setActiveNews(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, dark ? styles.cardDark : styles.cardLight]}>
            <Text style={[styles.title, dark ? styles.titleDark : styles.titleLight]}>{activeNews?.title || "-"}</Text>
            <ScrollView style={{ maxHeight: 340 }}>
              <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>{activeNews?.detail || activeNews?.title}</Text>
            </ScrollView>
            <Pressable style={styles.applyBtn} onPress={() => setActiveNews(null)}>
              <Text style={styles.applyBtnText}>{isEn ? "Close" : "Kapat"}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#080b13" },
  container: { padding: 14, gap: 10, paddingBottom: 170 },
  input: { borderWidth: 1, borderRadius: 12, padding: 12 },
  inputDark: { backgroundColor: "#0f1a2e", color: "#f4f7ff", borderColor: "#24395f" },
  inputLight: { backgroundColor: "#ffffff", color: "#374151", borderColor: "#d8e0ec" },
  applyBtn: { borderRadius: 12, paddingVertical: 10, borderWidth: 1 },
  applyBtnDark: { backgroundColor: "#11233f", borderColor: "#24395f" },
  applyBtnLight: { backgroundColor: "#e8eefc", borderColor: "#1E3A8A" },
  applyBtnText: { textAlign: "center", fontWeight: "900" },
  applyBtnTextDark: { color: "#d9e6ff" },
  applyBtnTextLight: { color: "#374151" },
  fuelRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  fuelChip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, borderColor: "#24395f", backgroundColor: "#0f1a2e" },
  fuelChipActive: { backgroundColor: "#1E3A8A", borderColor: "#1E3A8A" },
  fuelChipText: { fontSize: 12, fontWeight: "900", color: "#d9e6ff" },
  fuelChipTextActive: { color: "#f8fbff" },
  cityRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  cityChip: { backgroundColor: "#13213a", color: "#d9e6ff", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12, borderWidth: 1, borderColor: "#1f3458" },
  cityChipActive: { backgroundColor: "#1E3A8A", color: "#f8fbff", fontWeight: "700", borderColor: "#1E3A8A" },
  searchHint: { fontSize: 12, fontWeight: "700", marginTop: -4 },
  searchHintDark: { color: "#8eb4ff" },
  searchHintLight: { color: "#48648f" },
  cityDropdown: { borderRadius: 10, borderWidth: 1, overflow: "hidden", marginTop: -4 },
  cityDropdownDark: { backgroundColor: "#0f1a2e", borderColor: "#24395f" },
  cityDropdownLight: { backgroundColor: "#ffffff", borderColor: "#d8e0ec" },
  cityOption: { paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#dbe6f7" },
  cityOptionText: { fontSize: 12, fontWeight: "600" },
  cityOptionTextDark: { color: "#d9e6ff" },
  cityOptionTextLight: { color: "#374151" },
  card: { borderRadius: 14, padding: 14, gap: 10, borderWidth: 1 },
  cardDark: { backgroundColor: "#0d1628", borderColor: "#1c3157" },
  cardLight: { backgroundColor: "#ffffff", borderColor: "#d8e0ec" },
  sectionTitle: { fontSize: 13, fontWeight: "900", marginTop: 2 },
  sectionTitleDark: { color: "#cfe3ff" },
  sectionTitleLight: { color: "#374151" },
  chartBlock: { gap: 10, marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(215,226,242,0.18)" },
  chartItem: { gap: 6, padding: 10, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: "rgba(215,226,242,0.14)" },
  chartLabel: { fontSize: 12, fontWeight: "800" },
  chartLabelDark: { color: "#eaf3ff" },
  chartLabelLight: { color: "#374151" },
  chartSummary: { fontSize: 12, fontWeight: "800", marginTop: -2 },
  chartSummaryDark: { color: "#d9e6ff" },
  chartSummaryLight: { color: "#4b5563" },
  chartNote: { fontSize: 11, color: "#6d7f9a", fontWeight: "700" },
  chartNoteDark: { color: "#8da7c8" },
  chartNoteLight: { color: "#5a73a0" },
  chartInsight: { fontSize: 12, fontWeight: "800", lineHeight: 18 },
  chartInsightDark: { color: "#bcd8ff" },
  chartInsightLight: { color: "#374151" },
  chartLoading: { fontSize: 12, fontWeight: "900" },
  chartLoadingDark: { color: "#a9c7f3" },
  chartLoadingLight: { color: "#1E3A8A" },
  loadingWrap: { gap: 8, alignItems: "center", justifyContent: "center", paddingVertical: 8 },
  legendRow: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  legendItem: { fontSize: 12, fontWeight: "800" },
  signalGrid: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  signalCard: { borderWidth: 1, borderRadius: 10, padding: 8, minWidth: 96 },
  newsListWrap: { gap: 8, marginTop: 2 },
  newsItem: { borderWidth: 1, borderRadius: 10, padding: 10 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 16 },
  modalCard: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 10 },
  graphSelectRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  graphChip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderColor: "rgba(215,226,242,0.25)",
  },
  graphChipDark: { backgroundColor: "rgba(255,255,255,0.02)" },
  graphChipActive: { backgroundColor: "#1E3A8A", borderColor: "#1E3A8A" },
  graphChipText: { fontSize: 12, fontWeight: "900", color: "#cfe3ff" },
  graphChipTextActive: { color: "#f8fbff" },
  title: { fontSize: 16, fontWeight: "800" },
  titleDark: { color: "#f3f7ff" },
  titleLight: { color: "#374151" },
  row: { borderRadius: 12, padding: 10, gap: 4, borderWidth: 1 },
  rowDark: { backgroundColor: "#101f36", borderColor: "#1b335a" },
  rowLight: { backgroundColor: "#ffffff", borderColor: "#d8e0ec" },
  map: { height: 185, borderRadius: 12 },
  mapLoading: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#d8e0ec", backgroundColor: "#F5F7FA" },
  warnBox: { borderRadius: 12, padding: 10, borderWidth: 1 },
  warnBoxDark: { backgroundColor: "#2a1b1b", borderColor: "#7a2d2d" },
  warnBoxLight: { backgroundColor: "#fff4f4", borderColor: "#f0b4b4" },
  warnBoxText: { fontSize: 12, fontWeight: "800", lineHeight: 16 },
  warnBoxTextDark: { color: "#ffd2d2" },
  warnBoxTextLight: { color: "#7a1f1f" },
  selectedPriceRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 2 },
  selectedPrice: { fontWeight: "900" },
  station: { fontWeight: "800" },
  stationDark: { color: "#f7f9ff" },
  stationLight: { color: "#374151" },
  item: {},
  itemDark: { color: "#c9d8f7" },
  itemLight: { color: "#374151" },
  focus: { color: "#f2cf66", fontWeight: "800" },
  meta: { color: "#8eb4ff", fontSize: 12 },
  headline: { color: "#a9cbff", fontSize: 12 },
  warn: { color: "#ffd777", fontWeight: "800" },
  riskCard: { borderWidth: 1, borderRadius: 8, padding: 10, gap: 4 },
  riskTitle: { fontWeight: "700", fontSize: 15 },
  error: { fontWeight: "700" },
  errorDark: { color: "#ff8f9b" },
  errorLight: { color: "#b42336" },
});
