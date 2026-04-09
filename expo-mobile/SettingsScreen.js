import { useMemo, useState } from "react";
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
  const [refBrent, setRefBrent] = useState("");
  const [refUsdTry, setRefUsdTry] = useState("");
  const [refPumpPrice, setRefPumpPrice] = useState("42.50");
  const [passMultiplier, setPassMultiplier] = useState("3.5");
  const [refStatus, setRefStatus] = useState("");
  const [refLoading, setRefLoading] = useState(false);
  const epdkSetReferenceApi = useMemo(() => `${baseUrl.trim().replace(/\/+$/, "")}/api/analysis/epdk/set-reference`, [baseUrl]);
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
        referenceTitle: "Official change reference point",
        brentRef: "Reference Brent (BZ=F)",
        usdRef: "Reference USD/TRY",
        pumpRef: "Reference pump price (TL)",
        multiplier: "Pass-through multiplier (sensitivity)",
        saveReference: "Save reference",
        saving: "Saving...",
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
        referenceTitle: "Resmi degisiklik referans noktasi",
        brentRef: "Referans Brent (BZ=F)",
        usdRef: "Referans USD/TRY",
        pumpRef: "Referans pompa fiyati (TL)",
        multiplier: "Gecis katsayisi (duyarlilik)",
        saveReference: "Referansi Kaydet",
        saving: "Kaydediliyor...",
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

  const saveReference = async () => {
    const br = Number(refBrent.replace(",", "."));
    const usd = Number(refUsdTry.replace(",", "."));
    const pump = Number(refPumpPrice.replace(",", "."));
    const mult = Number(passMultiplier.replace(",", "."));
    if (!Number.isFinite(br) || !Number.isFinite(usd) || !Number.isFinite(pump) || !Number.isFinite(mult) || br <= 0 || usd <= 0 || pump <= 0 || mult <= 0) {
      setRefStatus(language === "en" ? "Please enter valid numeric values." : "Lutfen gecerli sayisal deger gir.");
      return;
    }
    setRefLoading(true);
    setRefStatus("");
    try {
      const res = await fetch(epdkSetReferenceApi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brent_usd: br,
          usd_try: usd,
          reference_pump_price: pump,
          pass_through_multiplier: mult,
          created_at: new Date().toISOString(),
        }),
      });
      const j = await res.json();
      if (!res.ok || !j?.ok) {
        setRefStatus(j?.hata || (language === "en" ? "Save failed." : "Kaydetme basarisiz."));
      } else {
        setRefStatus(language === "en" ? "Reference saved successfully." : "Referans basariyla kaydedildi.");
      }
    } catch (e) {
      setRefStatus(`${language === "en" ? "Error" : "Hata"}: ${e?.message || "-"}`);
    } finally {
      setRefLoading(false);
    }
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
      <View style={[styles.card, dark ? styles.cardDark : styles.cardLight]}>
        <Text style={[styles.label, { color: dark ? "#8a8fa8" : "#536a8f" }]}>{t.referenceTitle}</Text>
        <TextInput
          style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
          value={refBrent}
          onChangeText={setRefBrent}
          keyboardType="decimal-pad"
          placeholder={t.brentRef}
          placeholderTextColor="#8a8fa8"
        />
        <TextInput
          style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
          value={refUsdTry}
          onChangeText={setRefUsdTry}
          keyboardType="decimal-pad"
          placeholder={t.usdRef}
          placeholderTextColor="#8a8fa8"
        />
        <TextInput
          style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
          value={refPumpPrice}
          onChangeText={setRefPumpPrice}
          keyboardType="decimal-pad"
          placeholder={t.pumpRef}
          placeholderTextColor="#8a8fa8"
        />
        <TextInput
          style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
          value={passMultiplier}
          onChangeText={setPassMultiplier}
          keyboardType="decimal-pad"
          placeholder={t.multiplier}
          placeholderTextColor="#8a8fa8"
        />
        <Pressable style={[styles.chip, styles.saveBtn]} onPress={saveReference} disabled={refLoading}>
          <Text style={styles.saveBtnText}>{refLoading ? t.saving : t.saveReference}</Text>
        </Pressable>
        {refStatus ? <Text style={[styles.info, { color: dark ? "#d2d5df" : "#2d3f5f" }]}>{refStatus}</Text> : null}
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
  saveBtn: { alignSelf: "flex-start", backgroundColor: "#1E3A8A", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  saveBtnText: { color: "#f8fbff", fontWeight: "800", fontSize: 12 },
  txt: { fontWeight: "700", fontSize: 12 },
  txtDark: { color: "#fff" },
  txtLight: { color: "#374151" },
  info: { color: "#d2d5df" },
});
