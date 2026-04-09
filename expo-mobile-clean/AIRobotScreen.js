import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

export default function AIRobotScreen({ shared }) {
  const { baseUrl, language, theme } = shared;
  const dark = theme !== "light";
  const isEn = language === "en";
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: isEn ? "Hello, ask me about fuel price trend." : "Merhaba, yakit fiyati trendini sorabilirsin.",
    },
  ]);
  const scrollRef = useRef(null);

  const api = useMemo(() => `${baseUrl.trim().replace(/\/+$/, "")}/api/ai/chat`, [baseUrl]);

  const send = async () => {
    const q = input.trim();
    if (!q) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, lang: language }),
      });
      const j = await res.json();
      const answer = j?.answer || j?.hata || (isEn ? "No response." : "Yanit alinamadi.");
      setMessages((prev) => [...prev, { role: "assistant", text: answer }]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e) {
      setMessages((prev) => [...prev, { role: "assistant", text: `${isEn ? "Error" : "Hata"}: ${e.message}` }]);
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: dark ? "#080b13" : "#f4f7fc" }]}>
      <ScrollView
        ref={scrollRef}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.map((m, i) => (
          <View key={`m-${i}`} style={[styles.bubble, m.role === "user" ? styles.userBubble : styles.aiBubble]}>
            <Text style={[styles.bubbleText, m.role === "user" ? styles.userText : styles.aiText]}>{m.text}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.inputRow, dark ? styles.inputRowDark : styles.inputRowLight]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          style={[styles.input, dark ? styles.inputDark : styles.inputLight]}
          placeholder={isEn ? "Type your question..." : "Sorunu yaz..."}
          placeholderTextColor="#8a8fa8"
        />
        <Pressable style={styles.sendBtn} onPress={send}>
          <Text style={styles.sendBtnText}>{isEn ? "Send" : "Gonder"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  list: { flex: 1 },
  listContent: { padding: 12, gap: 8, paddingBottom: 190 },
  bubble: { maxWidth: "85%", borderRadius: 12, padding: 10 },
  userBubble: { alignSelf: "flex-end", backgroundColor: "#1a2742" },
  aiBubble: { alignSelf: "flex-start", backgroundColor: "#222b3d" },
  bubbleText: { fontSize: 13, lineHeight: 18 },
  userText: { color: "#eef4ff" },
  aiText: { color: "#d9e6ff" },
  inputRow: { position: "absolute", left: 10, right: 10, bottom: 66, borderRadius: 12, padding: 8, borderWidth: 1, flexDirection: "row", gap: 8 },
  inputRowDark: { backgroundColor: "#0d1628", borderColor: "#1c3157" },
  inputRowLight: { backgroundColor: "#ffffff", borderColor: "#d7e2f2" },
  input: { flex: 1, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  inputDark: { color: "#f4f7ff", backgroundColor: "#0f1a2e", borderColor: "#24395f" },
  inputLight: { color: "#1b2a45", backgroundColor: "#ffffff", borderColor: "#cfdcf2" },
  sendBtn: { borderRadius: 10, backgroundColor: "#d4af37", paddingHorizontal: 14, justifyContent: "center" },
  sendBtnText: { color: "#221700", fontWeight: "900" },
});
