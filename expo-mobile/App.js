import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import HomeScreen from "./HomeScreen";
import NavigationScreen from "./NavigationScreen";
import SettingsScreen from "./SettingsScreen";
import AIRobotScreen from "./AIRobotScreen";
import { initNotifications } from "./NotificationService";

const THEME_STORAGE_KEY = "petrol_theme_v1";
const LANGUAGE_STORAGE_KEY = "petrol_language_v1";
const BASE_URL_STORAGE_KEY = "petrol_base_url_v1";

export default function App() {
  const [baseUrl, setBaseUrl] = useState("http://192.168.1.110:5000");
  const [fuelType, setFuelType] = useState("benzin");
  const [selectedFuels, setSelectedFuels] = useState(["benzin"]);
  const [language, setLanguage] = useState("tr");
  const [theme, setTheme] = useState("light");
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [activePage, setActivePage] = useState("home");

  const shared = useMemo(
    () => ({
      baseUrl,
      setBaseUrl,
      fuelType,
      setFuelType,
      selectedFuels,
      setSelectedFuels,
      language,
      setLanguage,
      theme,
      setTheme,
    }),
    [baseUrl, fuelType, selectedFuels, language, theme]
  );

  const dark = theme !== "light";
  const t = language === "en"
    ? { home: "Home", nav: "Route Guide", settings: "Settings", news: "News", ai: "Fuel Price\nAI Robot" }
    : { home: "Ana Sayfa", nav: "Yol Rehberligi", settings: "Ayarlar", news: "Haberler", ai: "Petrol Fiyat\nTahmin Robotu" };
  const fabPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
        onPanResponderMove: Animated.event([null, { dx: fabPos.x, dy: fabPos.y }], { useNativeDriver: false }),
        onPanResponderRelease: () => {
          fabPos.extractOffset();
          fabPos.setValue({ x: 0, y: 0 });
        },
      }),
    [fabPos]
  );

  useEffect(() => {
    initNotifications();
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedTheme, savedLanguage, savedBaseUrl] = await Promise.all([
          AsyncStorage.getItem(THEME_STORAGE_KEY),
          AsyncStorage.getItem(LANGUAGE_STORAGE_KEY),
          AsyncStorage.getItem(BASE_URL_STORAGE_KEY),
        ]);
        if (!mounted) return;
        if (savedTheme === "light" || savedTheme === "dark") {
          setTheme(savedTheme);
        }
        if (savedLanguage === "tr" || savedLanguage === "en") {
          setLanguage(savedLanguage);
        }
        if (savedBaseUrl && /^https?:\/\//i.test(savedBaseUrl)) {
          setBaseUrl(savedBaseUrl);
        }
      } catch (_e) {
        // ignore storage failures; keep defaults
      } finally {
        if (mounted) setPrefsLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    AsyncStorage.setItem(THEME_STORAGE_KEY, theme).catch(() => {});
  }, [theme, prefsLoaded]);

  useEffect(() => {
    if (!prefsLoaded) return;
    AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, language).catch(() => {});
  }, [language, prefsLoaded]);

  useEffect(() => {
    if (!prefsLoaded) return;
    AsyncStorage.setItem(BASE_URL_STORAGE_KEY, baseUrl).catch(() => {});
  }, [baseUrl, prefsLoaded]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: dark ? "#080b13" : "#F5F7FA" }]}>
      <View style={[styles.topbar, { backgroundColor: dark ? "#0c1220" : "#ffffff" }]}>
        <Pressable style={[styles.hamburger, { backgroundColor: dark ? "#17233b" : "#e8eefc" }]} onPress={() => setActivePage("settings")}>
          <Text style={[styles.hamburgerText, { color: dark ? "#d7e4ff" : "#374151" }]}>⚙</Text>
        </Pressable>
        <Text style={[styles.title, { color: dark ? "#f2f5ff" : "#374151" }]}>
          {activePage === "home" ? t.home : activePage === "nav" ? t.nav : activePage === "settings" ? t.settings : t.news}
        </Text>
      </View>

      {activePage === "home" ? <HomeScreen shared={shared} /> : null}
      {activePage === "nav" ? <NavigationScreen shared={shared} /> : null}
      {activePage === "settings" ? <SettingsScreen shared={shared} /> : null}
      {activePage === "news" ? <HomeScreen shared={shared} newsMode /> : null}
      {activePage === "ai" ? <AIRobotScreen shared={shared} /> : null}
      {activePage !== "ai" ? (
        <Animated.View
          style={[styles.aiFab, { transform: [{ translateX: fabPos.x }, { translateY: fabPos.y }] }]}
          {...panResponder.panHandlers}
        >
          <Pressable
            style={styles.aiFabInner}
            onPress={() => {
              setActivePage("ai");
            }}
          >
            <Text style={styles.aiFabText}>{t.ai}</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      <View style={[styles.bottomNav, { backgroundColor: dark ? "#0c1220" : "#ffffff", borderColor: dark ? "#1c3157" : "#d8e0ec" }]}>
        <Pressable style={[styles.bottomItem, activePage === "home" && styles.bottomItemActive]} onPress={() => setActivePage("home")}>
          <Text style={[styles.bottomText, activePage === "home" && styles.bottomTextActive]}>{t.home}</Text>
        </Pressable>
        <Pressable style={[styles.bottomItem, activePage === "nav" && styles.bottomItemActive]} onPress={() => setActivePage("nav")}>
          <Text style={[styles.bottomText, activePage === "nav" && styles.bottomTextActive]}>{t.nav}</Text>
        </Pressable>
        <Pressable style={[styles.bottomItem, activePage === "news" && styles.bottomItemActive]} onPress={() => setActivePage("news")}>
          <Text style={[styles.bottomText, activePage === "news" && styles.bottomTextActive]}>{t.news}</Text>
        </Pressable>
      </View>

      <StatusBar style={dark ? "light" : "dark"} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#080b13" },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 18,
    paddingBottom: 10,
    backgroundColor: "#0c1220",
    zIndex: 30,
    elevation: 10,
  },
  title: {
    color: "#f2f5ff",
    fontSize: 16,
    fontWeight: "700",
  },
  hamburger: {
    backgroundColor: "#17233b",
    marginTop: 2,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  hamburgerText: {
    color: "#d7e4ff",
    fontWeight: "700",
    fontSize: 20,
  },
  aiFab: {
    position: "absolute",
    right: 14,
    bottom: 90,
    width: 106,
    height: 106,
    borderRadius: 60,
    backgroundColor: "#1f57b7",
    borderWidth: 2,
    borderColor: "#f2cf66",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    zIndex: 20,
    elevation: 8,
  },
  aiFabInner: {
    width: "100%",
    height: "100%",
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  aiFabText: {
    color: "#eef4ff",
    fontWeight: "800",
    textAlign: "center",
    fontSize: 11,
    lineHeight: 14,
  },
  bottomNav: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 10,
    flexDirection: "row",
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 8,
    zIndex: 25,
    elevation: 9,
  },
  bottomItem: { flex: 1, borderRadius: 10, paddingVertical: 10, backgroundColor: "#1f2a3f" },
  bottomItemActive: { backgroundColor: "#1E3A8A" },
  bottomText: { textAlign: "center", color: "#d8e6ff", fontWeight: "700", fontSize: 12 },
  bottomTextActive: { color: "#f8fbff" },
});
