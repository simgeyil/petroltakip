import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

export default function SettingsScreen({ shared }) {
  const {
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
  } = shared;
  const dark = theme !== "light";
  const all = ["benzin", "motorin", "lpg"];
  const t = language === "en"
    ? {
        title: "Settings",
        apiUrl: "Backend URL",
        activeFuel: "Active fuel type",
        notifyFuels: "Fuel types for notifications",
        selected: "Selected types",
        lang: "Language",
        appearance: "Appearance",
        dark: "Dark",
        light: "Light",
      }
    : {
        title: "Ayarlar",
        apiUrl: "Backend adresi",
        activeFuel: "Aktif fiyat tipi",
        notifyFuels: "Bildirim alacagim yakit tipleri",
        selected: "Secili tipler",
        lang: "Dil",
        appearance: "Tema",
        dark: "Karanlik",
        light: "Beyaz",
      };

  const toggle = (x) => {
    setSelectedFuels((prev) => {
      if (prev.includes(x)) {
        const next = prev.filter((v) => v !== x);
        return next.length ? next : [x];
      }
      return [...prev, x];
    });
  };

  return (
    <ScrollView style={[styles.safe, { backgroundColor: dark ? "#0f1117" : "#f4f7fc" }]} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: dark ? "#fff" : "#1b2a45" }]}>{t.title}</Text>
      <Text style={[styles.label, { color: dark ? "#8a8fa8" : "#536a8f" }]}>{t.apiUrl}</Text>
      <TextInput
        style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
        value={baseUrl}
        onChangeText={setBaseUrl}
        autoCapitalize="none"
        placeholder="http://192.168.1.x:5000"
        placeholderTextColor="#8a8fa8"
      />
      <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
        <Text style={[styles.label, { color: dark ? "#8a8fa8" : "#536a8f" }]}>{t.activeFuel}</Text>
        <View style={styles.row}>
          {all.map((x) => (
            <Pressable key={x} style={[styles.chip, fuelType === x && styles.active]} onPress={() => setFuelType(x)}>
              <Text style={[styles.txt, dark ? styles.txtDark : styles.txtLight]}>{x.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
        <Text style={[styles.label, { color: dark ? "#8a8fa8" : "#536a8f" }]}>{t.notifyFuels}</Text>
        <View style={styles.row}>
          {all.map((x) => (
            <Pressable key={`s-${x}`} style={[styles.chip, selectedFuels.includes(x) && styles.active]} onPress={() => toggle(x)}>
              <Text style={[styles.txt, dark ? styles.txtDark : styles.txtLight]}>{x.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.info, { color: dark ? "#d2d5df" : "#2d3f5f" }]}>{t.selected}: {selectedFuels.join(", ")}</Text>
      </View>

      <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
        <Text style={[styles.label, { color: dark ? "#8a8fa8" : "#536a8f" }]}>{t.lang}</Text>
        <View style={styles.row}>
          <Pressable style={[styles.chip, language === "tr" && styles.active]} onPress={() => setLanguage("tr")}>
            <Text style={[styles.txt, dark ? styles.txtDark : styles.txtLight]}>Turkce</Text>
          </Pressable>
          <Pressable style={[styles.chip, language === "en" && styles.active]} onPress={() => setLanguage("en")}>
            <Text style={[styles.txt, dark ? styles.txtDark : styles.txtLight]}>English</Text>
          </Pressable>
        </View>
      </View>
      <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
        <Text style={[styles.label, { color: dark ? "#8a8fa8" : "#536a8f" }]}>{t.appearance}</Text>
        <View style={styles.row}>
          <Pressable style={[styles.chip, theme !== "light" && styles.active]} onPress={() => setTheme("dark")}>
            <Text style={[styles.txt, dark ? styles.txtDark : styles.txtLight]}>{t.dark}</Text>
          </Pressable>
          <Pressable style={[styles.chip, theme === "light" && styles.active]} onPress={() => setTheme("light")}>
            <Text style={[styles.txt, dark ? styles.txtDark : styles.txtLight]}>{t.light}</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0f1117" },
  container: { padding: 14, gap: 10, paddingBottom: 170 },
  title: { color: "#fff", fontSize: 18, fontWeight: "700" },
  input: { borderWidth: 1, borderRadius: 8, padding: 10 },
  inputDark: { backgroundColor: "#1a1d27", color: "#fff", borderColor: "#2a3040" },
  inputLight: { backgroundColor: "#ffffff", color: "#1b2a45", borderColor: "#cfdcf2" },
  card: { borderRadius: 10, padding: 12, gap: 8 },
  cardDark: { backgroundColor: "#1a1d27" },
  cardLight: { backgroundColor: "#ffffff" },
  label: { color: "#8a8fa8" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: "#2a3040", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  active: { backgroundColor: "#f1c40f" },
  txt: { fontWeight: "700", fontSize: 12 },
  txtDark: { color: "#fff" },
  txtLight: { color: "#374151" },
  info: { color: "#d2d5df" },
});
