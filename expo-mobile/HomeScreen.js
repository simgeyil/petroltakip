import { useEffect, useMemo, useRef, useState } from "react";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import { ActivityIndicator, Dimensions, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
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

function toDisplayText(value, fallback = "--") {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    const t = value.trim();
    return t || fallback;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const t = value
      .map((v) => toDisplayText(v, ""))
      .filter(Boolean)
      .join(" ");
    return t || fallback;
  }
  if (typeof value === "object") {
    const preferred = value?.title ?? value?.detail ?? value?.text ?? value?.message;
    if (preferred !== undefined) return toDisplayText(preferred, fallback);
    try {
      return JSON.stringify(value);
    } catch (_e) {
      return fallback;
    }
  }
  return fallback;
}

function normalizeHeadlineKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9ığüşöçıİĞÜŞÖÇ\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function looksLikeRealHeadline(title, detail = "") {
  const t = toDisplayText(title, "").trim();
  const d = toDisplayText(detail, "").trim();
  const merged = `${t} ${d}`.trim();
  if (!merged) return false;
  if (merged.length < 20) return false;
  if (!/[a-zA-ZığüşöçıİĞÜŞÖÇ]/.test(merged)) return false;

  const badPatterns = [
    /^\W+$/,
    /^(lorem|ipsum)/i,
    /(undefined|null|nan)/i,
    /(clickbait|reklam|sponsorlu|sponsored)/i,
    /(http:\/\/|https:\/\/)/i,
    /(mahkeme|agir ceza|savcilik|duruşma|dava|hakim|adliye|cinayet|asayis)/i,
    /(what'?s\s+wrong\s+you|wtf|omg|viral|magazin|dedikodu)/i,
  ];
  if (badPatterns.some((p) => p.test(merged))) return false;

  const tokens = normalizeHeadlineKey(merged).split(" ").filter(Boolean);
  const uniqueTokenCount = new Set(tokens).size;
  if (tokens.length >= 6 && uniqueTokenCount <= 2) return false; // tekrar eden anlamsiz metinleri ele
  const energyKeywords = [
    "petrol",
    "akaryakit",
    "benzin",
    "motorin",
    "lpg",
    "brent",
    "oil",
    "energy",
    "enerji",
    "usd",
    "dolar",
    "kur",
    "opet",
    "shell",
    "rafineri",
    "epdk",
    "fuel",
    "diesel",
    "gasoline",
  ];
  const lower = merged.toLowerCase();
  if (!energyKeywords.some((k) => lower.includes(k))) return false;
  return true;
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
      <View style={{ position: "absolute", left: 0, right: 0, top: padYTop, height: 1, backgroundColor: gridColor }} />
      <View style={{ position: "absolute", left: 0, right: 0, top: padYTop + hInner / 2, height: 1, backgroundColor: gridColor }} />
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
  const [epdkAnalysis, setEpdkAnalysis] = useState(null);
  const [aiAnalizRaporu, setAiAnalizRaporu] = useState(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [activeNewsItems, setActiveNewsItems] = useState([]);
  const [activeNewsIndex, setActiveNewsIndex] = useState(-1);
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
      aiAnaliz: `${root}/api/ai-analiz?lang=${language}`,
      epdkAnalysis: `${root}/api/analysis/epdk`,
      graph: `${root}/api/fuel/change-graph?limit=12`,
      aiChat: `${root}/api/ai/chat`,
      cities: `${root}/api/tr/cities`,
      cityCenter: `${root}/api/tr/city-center`,
    };
  }, [baseUrl, language]);
  const analysisStorageKey = useMemo(() => `petrol_epdk_analysis_cache_v1:${baseUrl}`, [baseUrl]);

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
      const [foreRes, aiRes, sigRes, mdRes, epdkRes, aiAnalizRes] = await Promise.all([
        fetch(`${api.forecast}&lang=${language}`),
        fetch(api.aiAdvice),
        fetch(api.aiSignals),
        fetch(api.aiMarket),
        fetch(api.epdkAnalysis),
        fetch(api.aiAnaliz),
      ]);
      const f = foreRes.ok ? await foreRes.json() : null;
      const ai = aiRes.ok ? await aiRes.json() : null;
      const sig = sigRes.ok ? await sigRes.json() : null;
      const md = mdRes.ok ? await mdRes.json() : null;
      const epdk = epdkRes.ok ? await epdkRes.json() : null;
      const aiar = aiAnalizRes.ok ? await aiAnalizRes.json() : null;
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
      setEpdkAnalysis(epdk?.ok ? epdk : null);
      setAiAnalizRaporu(aiar?.analiz || null);
      if (epdk?.ok) {
        AsyncStorage.setItem(analysisStorageKey, JSON.stringify(epdk)).catch(() => {});
      }
      setHata(fiyatNotu);
    } catch (e) {
      const raw = String(e?.message || "");
      if (/network\s*request\s*failed/i.test(raw)) {
        setHata("API baglantisi kurulamadı. Ayarlar'dan API URL'yi http://192.168.1.110:5000 yap ve telefon/PC ayni Wi-Fi'de olsun.");
      } else {
        setHata(raw || "Bilinmeyen bir hata olustu");
      }
    } finally {
      setLoading(false);
      setNewsLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      if (!newsMode) return;
      try {
        const cached = await AsyncStorage.getItem(analysisStorageKey);
        if (!cached) return;
        const parsed = JSON.parse(cached);
        if (parsed?.ok) setEpdkAnalysis(parsed);
      } catch (_e) {}
    })();
  }, [analysisStorageKey, newsMode]);

  useEffect(() => {
    yukle();
  }, [baseUrl, city, newsMode, language]);

  useEffect(() => {
    if (!newsMode) return;
    const id = setInterval(() => {
      yukle();
    }, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [newsMode, baseUrl, city, language]);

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

  const openNewsCarousel = (items, index) => {
    if (!Array.isArray(items) || !items.length) return;
    setActiveNewsItems(items);
    setActiveNewsIndex(index);
  };

  const readNewsDetail = (item, items, index) => {
    const text = `${item?.title || ""}. ${item?.detail || ""}`.trim();
    if (!text) return;
    openNewsCarousel(items, index);
    try {
      Speech.stop();
      Speech.speak(text, { language: isEn ? "en-US" : "tr-TR", rate: 0.95, pitch: 1.0 });
    } catch (_e) {}
  };

  const fuelTrendCards = useMemo(() => {
    if (!fuelGraph) return [];
    const build = (key, title, color) => {
      const raw = fillNulls(Array.isArray(fuelGraph?.[key]) ? fuelGraph[key] : []);
      const nums = raw.filter((v) => Number.isFinite(v));
      if (nums.length < 2) return null;
      const first = nums[0];
      const last = nums[nums.length - 1];
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const pct = first === 0 ? null : ((last - first) / first) * 100;
      const delta = last - first;
      return {
        key,
        title,
        color,
        first,
        last,
        min,
        max,
        delta,
        pct,
      };
    };

    return [
      build("benzin_tahmini", "Benzin", "#8B1E3F"),
      build("motorin_tahmini", "Motorin", "#2F343A"),
      build("lpg_tahmini", "LPG", "#1F7A8C"),
    ].filter(Boolean);
  }, [fuelGraph]);

  const modelSummaryText = useMemo(() => {
    if (!epdkAnalysis?.ok) return "--";
    const st = toDisplayText(epdkAnalysis?.result?.status, "--");
    const p = epdkAnalysis?.result?.probability ?? "--";
    const ch = Number(epdkAnalysis?.result?.estimated_tl_change || 0).toFixed(2);
    return `${st} | %${p} | ${ch} TL`;
  }, [epdkAnalysis]);
  const safeHeadlineDetails = useMemo(() => {
    const source = marketDash?.headline_details || aiAdvice?.headline_details || [];
    const normalized = source
      .map((n) => (typeof n === "object" && n !== null ? n : { title: toDisplayText(n), detail: toDisplayText(n) }))
      .map((n) => ({
        ...n,
        title: toDisplayText(n?.title, "").trim(),
        detail: toDisplayText(n?.detail || n?.title, "").trim(),
      }))
      .filter((n) => looksLikeRealHeadline(n.title, n.detail));

    const seen = new Set();
    const deduped = [];
    for (const item of normalized) {
      const key = normalizeHeadlineKey(`${item.title} ${item.detail}`);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
      if (deduped.length >= 8) break;
    }
    return deduped;
  }, [marketDash?.headline_details, aiAdvice?.headline_details]);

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
    // max 2 kuralı UI'da ama güvenli olsun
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

      {newsMode ? (
        <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
          <Text style={[styles.title, dark ? styles.titleDark : styles.titleLight]}>{isEn ? "News & Forecasts" : "Haberler & Tahminler"}</Text>
          
          {/* AI ANALIZ RAPORU (Groq) */}
          {aiAnalizRaporu ? (
            <View style={[styles.aiAnalizCard, dark ? styles.aiAnalizCardDark : styles.aiAnalizCardLight]}>
              <View style={styles.aiHeaderRow}>
                <Text style={styles.aiLabel}>AI ANALİZ RAPORU</Text>
                <View style={[styles.aiBadge, aiAnalizRaporu.aksiyon === "AL" ? styles.aiBadgeBuy : aiAnalizRaporu.aksiyon === "BEKLE" ? styles.aiBadgeWait : styles.aiBadgeDelay]}>
                  <Text style={styles.aiBadgeText}>{aiAnalizRaporu.aksiyon}</Text>
                </View>
              </View>
              <Text style={[styles.aiTahmin, dark ? styles.aiTextDark : styles.aiTextLight]}>{aiAnalizRaporu.tahmin_metni}</Text>
              <View style={styles.aiFooter}>
                <Text style={styles.aiConfidence}>Güven Skoru: %{aiAnalizRaporu.guven_skoru}</Text>
              </View>
            </View>
          ) : null}

          {epdkAnalysis?.ok ? (
            <View style={[styles.analysisCard, dark ? styles.rowDark : styles.rowLight]}>
              <Text style={[styles.sectionTitle, dark ? styles.sectionTitleDark : styles.sectionTitleLight]}>
                {isEn ? "Analysis Card" : "Analiz Karti"}
              </Text>
              <Text style={[styles.station, dark ? styles.stationDark : styles.stationLight]}>{isEn ? "Giris" : "Giris"}</Text>
              <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
                Brent: ${Number(epdkAnalysis?.latest?.brent_usd || 0).toFixed(2)} | USD/TRY: {Number(epdkAnalysis?.latest?.usd_try || 0).toFixed(4)}
              </Text>
              <Text style={[styles.station, dark ? styles.stationDark : styles.stationLight]}>{isEn ? "Gelisme" : "Gelisme"}</Text>
              <View style={styles.evidenceRow}>
                <Text style={[styles.meta, dark ? styles.itemDark : styles.itemLight]}>
                  Brent: %{Number(epdkAnalysis?.result?.brent_pct_change || 0).toFixed(2)}
                </Text>
                <Text style={[styles.meta, dark ? styles.itemDark : styles.itemLight]}>
                  USD/TRY: %{Number(epdkAnalysis?.result?.usdtry_pct_change || 0).toFixed(2)}
                </Text>
              </View>
              <Text style={[styles.station, dark ? styles.stationDark : styles.stationLight]}>{isEn ? "Sonuc" : "Sonuc"}</Text>
              <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
                {modelSummaryText}
              </Text>
              <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
                {isEn ? "Recommendation" : "Tavsiye"}: {toDisplayText(epdkAnalysis?.result?.recommendation)}
              </Text>
              <Text style={[styles.disclaimerText, dark ? styles.itemDark : styles.itemLight]}>
                {toDisplayText(epdkAnalysis?.result?.disclaimer)}
              </Text>
            </View>
          ) : null}

          {/* Daha net teknik: kart bazli trend ozeti */}
          <View style={styles.chartBlock}>
            <Text style={[styles.sectionTitle, dark ? styles.sectionTitleDark : styles.sectionTitleLight]}>
              {isEn ? "Fuel Trend Summary" : "Yakit Trend Ozeti"}
            </Text>
            {fuelGraph ? (
              <>
                <View style={styles.trendList}>
                  {fuelTrendCards.map((f) => {
                    const isUp = Number(f.pct) > 0.5;
                    const isDown = Number(f.pct) < -0.5;
                    const pctText = Number.isFinite(f.pct) ? `${f.pct > 0 ? "+" : ""}${f.pct.toFixed(2)}%` : "--";
                    const deltaText = Number.isFinite(f.delta) ? `${f.delta > 0 ? "+" : ""}${f.delta.toFixed(2)} TL` : "--";
                    return (
                      <View key={`trend-${f.key}`} style={[styles.trendCard, dark ? styles.rowDark : styles.rowLight]}>
                        <View style={styles.trendTopRow}>
                          <Text style={[styles.station, dark ? styles.stationDark : styles.stationLight]}>{f.title}</Text>
                          <Text style={[styles.trendBadge, isUp ? styles.trendUp : isDown ? styles.trendDown : styles.trendFlat]}>{pctText}</Text>
                        </View>
                        <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
                          {isEn ? "Start to End" : "Baslangic ve Son"}: {f.first.toFixed(2)} TL - {f.last.toFixed(2)} TL
                        </Text>
                        <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>
                          {isEn ? "Net change" : "Net degisim"}: {deltaText}
                        </Text>
                        <Text style={[styles.meta, { color: f.color }]}>
                          {isEn ? "Range" : "Aralik"}: {f.min.toFixed(2)} - {f.max.toFixed(2)} TL
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <View style={styles.newsListWrap}>
                  <Text style={[styles.sectionTitle, dark ? styles.sectionTitleDark : styles.sectionTitleLight]}>
                    {isEn ? "Latest News" : "Son Haberler"}
                  </Text>
                  {safeHeadlineDetails.length ? safeHeadlineDetails.map((n, i) => (
                    <Pressable key={`nd-${i}`} style={[styles.newsItem, dark ? styles.rowDark : styles.rowLight]} onPress={() => readNewsDetail(n, safeHeadlineDetails, i)}>
                      <Text style={[styles.station, { marginBottom: 4 }]}>{toDisplayText(n?.title)}</Text>
                      <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]} numberOfLines={3}>
                        {toDisplayText(n?.detail || n?.title)}
                      </Text>
                    </Pressable>
                  )) : <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>{isEn ? "No high-quality news found." : "Kaliteli haber bulunamadi."}</Text>}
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
          <Text style={[styles.title, dark ? styles.titleDark : styles.titleLight]}>{city === "konum" ? "" : "Guncel Akaryakit Fiyatlari - "}{city === "konum" ? "Mevcut Konum" : city.toUpperCase()}</Text>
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
      <Modal visible={activeNewsIndex >= 0} transparent animationType="slide" onRequestClose={() => setActiveNewsIndex(-1)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardFull, dark ? styles.cardDark : styles.cardLight]}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              contentOffset={{ x: Math.max(0, activeNewsIndex) * (Dimensions.get("window").width - 12), y: 0 }}
              onMomentumScrollEnd={(e) => {
                const w = Dimensions.get("window").width - 12;
                const idx = Math.round((e.nativeEvent.contentOffset.x || 0) / w);
                setActiveNewsIndex(idx);
              }}
            >
              {activeNewsItems.map((n, i) => {
                const sourceLink = String(n?.url || n?.link || n?.source_url || "").trim();
                return (
                  <View key={`modal-news-${i}`} style={styles.modalPage}>
                    <Text style={[styles.title, dark ? styles.titleDark : styles.titleLight]}>{n?.title || "-"}</Text>
                    <ScrollView style={styles.modalTextWrap}>
                      <Text style={[styles.item, dark ? styles.itemDark : styles.itemLight]}>{n?.detail || n?.title}</Text>
                    </ScrollView>
                    {sourceLink ? (
                      <Pressable style={[styles.applyBtn, dark ? styles.applyBtnDark : styles.applyBtnLight]} onPress={() => Linking.openURL(sourceLink).catch(() => {})}>
                        <Text style={[styles.applyBtnText, dark ? styles.applyBtnTextDark : styles.applyBtnTextLight]}>{isEn ? "Go to news" : "Habere Git"}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
            <View style={styles.modalBottomRow}>
              <Text style={[styles.meta, { flex: 1 }]}>{activeNewsIndex + 1}/{Math.max(1, activeNewsItems.length)}</Text>
              <Pressable style={styles.applyBtn} onPress={() => setActiveNewsIndex(-1)}>
                <Text style={styles.applyBtnText}>{isEn ? "Close" : "Kapat"}</Text>
              </Pressable>
            </View>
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
  cityChip: { backgroundColor: "#13213a", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: "#1f3458" },
  cityChipActive: { backgroundColor: "#1E3A8A", borderColor: "#1E3A8A" },
  cityChipText: { color: "#d9e6ff", fontSize: 12 },
  cityChipTextActive: { color: "#f8fbff", fontWeight: "700" },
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
  title: { fontSize: 16, fontWeight: "800" },
  titleDark: { color: "#f3f7ff" },
  titleLight: { color: "#374151" },

  sectionTitle: { fontSize: 13, fontWeight: "900", marginTop: 2 },
  sectionTitleDark: { color: "#cfe3ff" },
  sectionTitleLight: { color: "#374151" },
  chartBlock: { gap: 10, marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(215,226,242,0.18)" },
  chartItem: {
    gap: 6,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(215,226,242,0.14)",
  },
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
  trendList: { gap: 8 },
  trendCard: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  trendTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  trendBadge: { fontSize: 12, fontWeight: "900", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  trendUp: { color: "#0f5132", backgroundColor: "#b7f7d8" },
  trendDown: { color: "#7f1d1d", backgroundColor: "#ffd6d6" },
  trendFlat: { color: "#374151", backgroundColor: "#e5e7eb" },
  legendRow: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  legendItem: { fontSize: 12, fontWeight: "800" },
  signalGrid: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  signalCard: { borderWidth: 1, borderRadius: 10, padding: 8, minWidth: 96 },
  analysisCard: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 6 },
  evidenceRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  disclaimerText: { fontSize: 11, lineHeight: 16, fontWeight: "700" },
  newsListWrap: { gap: 8, marginTop: 2 },
  newsItem: { borderWidth: 1, borderRadius: 10, padding: 10 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 16 },
  modalCard: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 10 },
  modalCardFull: { borderRadius: 14, padding: 6, borderWidth: 1, gap: 8, width: "100%", height: "92%" },
  modalPage: { width: Dimensions.get("window").width - 12, padding: 12, gap: 10 },
  modalTextWrap: { flex: 1 },
  modalBottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 8, paddingBottom: 6 },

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
  riskCard: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  riskTitle: {
    fontWeight: "700",
    fontSize: 15,
  },
  error: { fontWeight: "700" },
  errorDark: { color: "#ff8f9b" },
  errorLight: { color: "#b42336" },
  
  aiAnalizCard: { borderRadius: 12, padding: 14, gap: 8, borderWidth: 1, marginVertical: 8 },
  aiAnalizCardDark: { backgroundColor: "#1a2742", borderColor: "#24395f" },
  aiAnalizCardLight: { backgroundColor: "#eef4ff", borderColor: "#d7e2f2" },
  aiHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  aiLabel: { fontSize: 12, fontWeight: "900", color: "#d4af37" },
  aiBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  aiBadgeBuy: { backgroundColor: "#0f5132" },
  aiBadgeWait: { backgroundColor: "#664d03" },
  aiBadgeDelay: { backgroundColor: "#842029" },
  aiBadgeText: { color: "#ffffff", fontSize: 11, fontWeight: "900" },
  aiTahmin: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  aiTextDark: { color: "#eef4ff" },
  aiTextLight: { color: "#1b2a45" },
  aiFooter: { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)", paddingTop: 8, marginTop: 4 },
  aiConfidence: { fontSize: 11, fontWeight: "700", color: "#8a8fa8" },
});
