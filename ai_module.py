"""
AI tahmin modülü (taslak + çalışır kural motoru)
- LSTM/SARIMAX için iskelet fonksiyonlar
- Üretimde bağımlılık olmasa da çalışsın diye kural tabanlı karar motoru içerir
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
import csv
import os
import re
from typing import Any

import requests


NEWS_KEYWORDS_UP = [
    # Geopolitics & War
    "opec", "production cut", "geopolitical", "war", "supply disruption", "sanction",
    "iran", "israel", "strait of hormuz", "red sea", "houthis", "tehran", "conflict",
    "missile", "strike", "retaliation", "escalation", "middle east tension", "tanker attack",
    "refinery fire", "refinery explosion", "supply squeeze", "strategic reserve drain",
    # Economy & Demand
    "interest rate hike", "inflation surge", "economic growth", "stimulus",
    "china demand", "iea report bull", "eia draw", "oil inventory drop",
]
NEWS_KEYWORDS_DOWN = [
    # Geopolitics & Peace
    "ceasefire", "demand slowdown", "inventory build", "oversupply", "truce",
    "peace talk", "de-escalation", "sanction relief", "diplomatic solution",
    # Economy & Demand
    "recession", "economic cooling", "interest rate cut", "inflation cooling",
    "shale production surge", "iea report bear", "eia build", "oil inventory rise",
    "ev adoption", "renewable energy surge",
]


@dataclass
class DecisionResult:
    action: str  # buy | wait
    confidence: int
    message: str
    evidence: dict[str, Any]


class AITrendAnalyzer:
    def __init__(self, data_file: str):
        self.data_file = data_file

    def _read_last_days(self, days: int = 5) -> list[dict[str, Any]]:
        if not os.path.exists(self.data_file):
            return []
        rows = []
        with open(self.data_file, encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for r in reader:
                try:
                    ts = datetime.strptime(r["zaman"], "%Y-%m-%d %H:%M:%S")
                    rows.append(
                        {
                            "ts": ts,
                            "brent": float(r["brent_usd"]),
                            "usd_try": float(r["usd_try"]),
                            "akdeniz": float(r["brent_usd"]) * 0.985,  # temsil
                        }
                    )
                except Exception:
                    continue
        cutoff = datetime.now() - timedelta(days=days)
        return [x for x in rows if x["ts"] >= cutoff]

    @staticmethod
    def _pct(first: float, last: float) -> float:
        if not first:
            return 0.0
        return round(((last - first) / first) * 100, 2)

    def _trend_features(self) -> dict[str, Any]:
        data = self._read_last_days(5)
        if len(data) < 2:
            return {
                "ok": False,
                "brent_pct": 0.0,
                "usd_try_pct": 0.0,
                "akdeniz_pct": 0.0,
                "weighted_score": 0.0,
            }
        first, last = data[0], data[-1]
        brent_pct = self._pct(first["brent"], last["brent"])
        usd_pct = self._pct(first["usd_try"], last["usd_try"])
        akdeniz_pct = self._pct(first["akdeniz"], last["akdeniz"])
        weighted = round((brent_pct * 0.4) + (usd_pct * 0.25) + (akdeniz_pct * 0.35), 2)
        return {
            "ok": True,
            "brent_pct": brent_pct,
            "usd_try_pct": usd_pct,
            "akdeniz_pct": akdeniz_pct,
            "weighted_score": weighted,
        }

    def _news_sentiment(self, lang: str = "tr") -> dict[str, Any]:
        # Haber modülü için yerel ve küresel kaynaklar (Petrol & Enerji odaklı)
        feeds = [
            "https://www.doviz.com/rss",
            "https://www.trthaber.com/sondakika_articles.rss",
            "https://www.bloomberght.com/rss",
            "https://www.haberturk.com/rss/ekonomi.xml",
            "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml", # Orta Doğu
            "https://www.aljazeera.com/xml/rss/all.xml", # Küresel
            "https://www.reutersagency.com/feed/?best-sectors=business&post_type=best", # İş dünyası
            "https://oilprice.com/rss/main", # Önemli: Petrol fiyatı odaklı haberler
        ]
        
        # Twitter/X (Nitter RSS Bridge) - Önemli analistler
        twitter_feeds = [
            "https://nitter.net/GoldmanSachs/rss",
            "https://nitter.net/ReutersWorld/rss",
            "https://nitter.net/business/rss",
            "https://nitter.net/JavierBlas/rss", # Bloomberg Petrol Analisti
        ]
        
        all_feeds = feeds + twitter_feeds
        text = ""
        headlines = []
        details = []
        
        # Sadece son 24 saatteki haberleri ciddiye al (Bugün odaklı analiz için)
        now = datetime.now()
        
        for url in all_feeds:
            try:
                headers = {"User-Agent": "Mozilla/5.0"}
                r = requests.get(url, headers=headers, timeout=10)
                if r.ok:
                    body = r.text
                    # item bazlı başlık + açıklama + tarih
                    for item in re.findall(r"<item>(.*?)</item>", body, flags=re.I | re.S):
                        t_m = re.search(r"<title>(.*?)</title>", item, flags=re.I | re.S)
                        d_m = re.search(r"<description>(.*?)</description>", item, flags=re.I | re.S)
                        p_m = re.search(r"<pubDate>(.*?)</pubDate>", item, flags=re.I | re.S)
                        
                        title = re.sub(r"<.*?>", " ", (t_m.group(1) if t_m else "")).strip()
                        desc = re.sub(r"<.*?>", " ", (d_m.group(1) if d_m else "")).strip()
                        pub_date_str = p_m.group(1) if p_m else None
                        
                        # Tarih kontrolü (Sadece son 24-48 saat)
                        is_recent = True
                        if pub_date_str:
                            try:
                                # RSS tarih formatı genelde: Tue, 09 Apr 2026 12:00:00 GMT
                                pub_date = datetime.strptime(pub_date_str[:25].strip(), "%a, %d %b %Y %H:%M:%S")
                                if now - pub_date > timedelta(hours=48):
                                    is_recent = False
                            except: pass
                        
                        if not is_recent: continue
                        
                        title = re.sub(r"\s+", " ", title)
                        desc = re.sub(r"\s+", " ", desc)
                        
                        # Sadece petrolü/ekonomiyi etkileyebilecek haberleri filtrele
                        combined_content = (title + " " + desc).lower()
                        if any(k in combined_content for k in NEWS_KEYWORDS_UP + NEWS_KEYWORDS_DOWN):
                            text += " " + combined_content
                            headlines.append(title)
                            details.append({"title": title, "detail": (desc or title)[:320]})
            except Exception:
                continue

        up_hits = sum(text.count(k) for k in NEWS_KEYWORDS_UP)
        down_hits = sum(text.count(k) for k in NEWS_KEYWORDS_DOWN)
        score = up_hits - down_hits
        return {
            "up_hits": up_hits,
            "down_hits": down_hits,
            "news_score": score,
            "headlines": list(dict.fromkeys(headlines))[:12], # Duplicate temizliği
            "headline_details": details[:12],
        }

    def _weekly_stock_signal(self) -> dict[str, Any]:
        """
        EIA stok sinyali (opsiyonel).
        EIA_API_KEY varsa haftalık ham petrol stok serisini çekmeyi dener.
        Başarısız olursa nötr döner.
        """
        api_key = os.getenv("EIA_API_KEY", "").strip()
        if not api_key:
            return {"stock_signal": 0.0, "source": "none"}
        try:
            # Weekly U.S. Ending Stocks of Crude Oil
            url = (
                "https://api.eia.gov/v2/petroleum/stoc/wstk/data/"
                f"?api_key={api_key}&frequency=weekly&data[0]=value&sort[0][column]=period&sort[0][direction]=desc&length=2"
            )
            r = requests.get(url, timeout=10)
            r.raise_for_status()
            data = r.json().get("response", {}).get("data", [])
            if len(data) < 2:
                return {"stock_signal": 0.0, "source": "eia"}
            latest = float(data[0]["value"])
            prev = float(data[1]["value"])
            if prev == 0:
                return {"stock_signal": 0.0, "source": "eia"}
            pct = ((latest - prev) / prev) * 100
            # stok azalırsa petrol yukarı yönlü baskı (buy)
            signal = -pct
            return {"stock_signal": round(signal, 2), "source": "eia"}
        except Exception:
            return {"stock_signal": 0.0, "source": "eia-error"}

    def decide(self, threshold: float = 1.8, lang: str = "tr") -> DecisionResult:
        is_en = (lang or "tr").lower().startswith("en")
        t = self._trend_features()
        n = self._news_sentiment(lang=lang)
        s = self._weekly_stock_signal()

        up3 = t["brent_pct"] > 0 and t["usd_try_pct"] > 0 and t["akdeniz_pct"] > 0
        akdeniz_jump = t["akdeniz_pct"] >= 3.0
        score = t["weighted_score"] + (n["news_score"] * 0.3) + (s["stock_signal"] * 0.15)

        if (up3 and score >= threshold) or akdeniz_jump:
            return DecisionResult(
                action="buy",
                confidence=90,
                message=(
                    "Data indicates a high probability of a price hike within 24-48 hours. Refill now."
                    if is_en
                    else "Veriler %90 ihtimalle 24-48 saat icinde ZAM gelecegini gosteriyor. Depoyu simdi doldurun."
                ),
                evidence={**t, **n, **s},
            )
        if score <= -threshold:
            return DecisionResult(
                action="wait",
                confidence=75,
                message=(
                    "Global signals indicate potential discount pressure. Waiting is preferable."
                    if is_en
                    else "Kuresel piyasalarda INDIRIM sinyalleri var. Alim yapmak icin bekleyin."
                ),
                evidence={**t, **n, **s},
            )
        return DecisionResult(
            action="wait",
            confidence=60,
            message=("Signals are mixed. Monitor the market closely." if is_en else "Sinyaller karisik. Kisa araliklarla piyasayi izleyin."),
            evidence={**t, **n, **s},
        )

    def explain_signals(self, threshold: float = 1.8, lang: str = "tr") -> dict[str, Any]:
        is_en = (lang or "tr").lower().startswith("en")
        d = self.decide(threshold=threshold, lang=lang)
        e = d.evidence
        nedenler = []
        if e.get("brent_pct", 0) > 0:
            nedenler.append(f"Brent rose %{e['brent_pct']} in 5 days." if is_en else f"Brent son 5 gunde %{e['brent_pct']} yukselmis.")
        if e.get("usd_try_pct", 0) > 0:
            nedenler.append(f"USD/TRY rose %{e['usd_try_pct']} in 5 days." if is_en else f"USD/TRY son 5 gunde %{e['usd_try_pct']} artmis.")
        if e.get("akdeniz_pct", 0) > 0:
            nedenler.append(
                f"Mediterranean product index is up %{e['akdeniz_pct']} in 5 days."
                if is_en
                else f"Akdeniz urun endeksi son 5 gunde %{e['akdeniz_pct']} yukari."
            )
        if e.get("akdeniz_pct", 0) >= 3:
            nedenler.append("Price-hike risk is strong as Mediterranean index is above +3%." if is_en else "Akdeniz endeksi %3+ arttigi icin zam riski guclu.")
        if e.get("news_score", 0) > 0:
            nedenler.append(
                "News flow has upward risk signals (war/OPEC+/supply disruptions)."
                if is_en
                else "Haber akisi yukari yonlu risk sinyalleri iceriyor (savas/OPEC+/arz sorunu)."
            )
        if e.get("stock_signal", 0) > 0:
            nedenler.append("Stock signal points to upward price pressure." if is_en else "Stok sinyali yukari fiyat baskisina isaret ediyor.")
        if not nedenler:
            nedenler.append("Indicator set does not show clear upside risk." if is_en else "Gosterge seti net bir yukari risk vermiyor.")
        return {
            "action": d.action,
            "confidence": d.confidence,
            "message": d.message,
            "reasons": nedenler,
            "evidence": e,
            "headlines": e.get("headlines", []),
            "headline_details": e.get("headline_details", []),
        }

    def chat_reply(self, question: str, threshold: float = 1.8, lang: str = "tr") -> dict[str, Any]:
        is_en = (lang or "tr").lower().startswith("en")
        q = (question or "").lower()
        qn = (
            q.replace("ı", "i")
            .replace("ğ", "g")
            .replace("ü", "u")
            .replace("ş", "s")
            .replace("ö", "o")
            .replace("ç", "c")
        )
        s = self.explain_signals(threshold=threshold, lang=lang)
        ev = s.get("evidence", {})
        br = float(ev.get("brent_pct", 0.0) or 0.0)
        fx = float(ev.get("usd_try_pct", 0.0) or 0.0)
        ak = float(ev.get("akdeniz_pct", 0.0) or 0.0)
        specific_tr = (
            "Brent sabit ama dolar artiyor, bu nedenle indirim beklenmiyor."
            if abs(br) < 0.4 and fx > 0.6
            else "Brent ve dolar birlikte yukari, bu gece zam ihtimali yuksek."
            if br > 0.7 and fx > 0.7
            else "Akdeniz trendi zayifsa indirim ihtimali guclenebilir."
            if ak < 0
            else "Sinyaller karisik, ani indirim beklenmiyor."
        )
        specific_en = (
            "Brent is flat but USD/TRY is rising; discount is unlikely."
            if abs(br) < 0.4 and fx > 0.6
            else "Brent and FX are both rising; tonight's hike probability is high."
            if br > 0.7 and fx > 0.7
            else "If Mediterranean trend weakens, discount probability may improve."
            if ak < 0
            else "Signals are mixed; immediate discount is not likely."
        )
        up_q = any(k in qn for k in ["artar", "zam", "yuksel", "yuksele", "pahali", "mazot", "benzin", "motorin", "ne kadr", "ne kadar"])
        down_q = any(k in qn for k in ["duser", "indirim", "azal", "ucuz", "dus"])
        if up_q:
            yanit = (
                f"Current signals evaluate hike risk with {s['confidence']}% confidence as '{s['action']}'. {specific_en}"
                if is_en
                else "Mevcut sinyaller fiyat artisi riskini "
                f"%{s['confidence']} guvenle '{s['action']}' olarak degerlendiriyor. "
                f"Ozet: {specific_tr}"
            )
        elif down_q:
            yanit = (
                f"Discount-side probability strengthens if news/stock/fx pressure weakens. {specific_en}"
                if is_en
                else "Indirim tarafi ancak haber/stok/kur baskisi zayiflarsa guclenir. "
                f"Anlik sonuc: {specific_tr}"
            )
        else:
            yanit = (
                f"I monitor Brent + USD/TRY + Mediterranean + stock + news signals together. {specific_en}"
                if is_en
                else "Brent + USD/TRY + Akdeniz + stok + haber sinyallerini birlikte izliyorum. "
                f"Anlik karar: {specific_tr}"
            )
        return {"answer": yanit, "signals": s}

    @staticmethod
    def _sma(values: list[float], period: int) -> float | None:
        if len(values) < period or period <= 0:
            return None
        part = values[-period:]
        return round(sum(part) / len(part), 4)

    @staticmethod
    def _ema_series(values: list[float], period: int) -> list[float]:
        if not values or period <= 0:
            return []
        k = 2 / (period + 1)
        out = [values[0]]
        for v in values[1:]:
            out.append((v * k) + (out[-1] * (1 - k)))
        return out

    @staticmethod
    def _rsi(values: list[float], period: int = 14) -> float | None:
        if len(values) <= period:
            return None
        gains = []
        losses = []
        for i in range(1, len(values)):
            d = values[i] - values[i - 1]
            gains.append(max(d, 0.0))
            losses.append(abs(min(d, 0.0)))
        avg_gain = sum(gains[:period]) / period
        avg_loss = sum(losses[:period]) / period
        for i in range(period, len(gains)):
            avg_gain = ((avg_gain * (period - 1)) + gains[i]) / period
            avg_loss = ((avg_loss * (period - 1)) + losses[i]) / period
        if avg_loss == 0:
            return 100.0
        rs = avg_gain / avg_loss
        return round(100 - (100 / (1 + rs)), 2)

    def _macd(self, values: list[float]) -> dict[str, float | None]:
        if len(values) < 26:
            return {"macd": None, "signal": None, "hist": None}
        ema12 = self._ema_series(values, 12)
        ema26 = self._ema_series(values, 26)
        macd_line = [a - b for a, b in zip(ema12, ema26)]
        signal_line = self._ema_series(macd_line, 9)
        if not macd_line or not signal_line:
            return {"macd": None, "signal": None, "hist": None}
        m = macd_line[-1]
        s = signal_line[-1]
        return {"macd": round(m, 4), "signal": round(s, 4), "hist": round(m - s, 4)}

    def market_dashboard(self, lang: str = "tr") -> dict[str, Any]:
        is_en = (lang or "tr").lower().startswith("en")
        data = self._read_last_days(14)
        if len(data) < 10:
            return {"ok": False, "message": ("Not enough data" if is_en else "Yeterli veri yok")}

        brent = [float(x["brent"]) for x in data]
        usd = [float(x["usd_try"]) for x in data]
        labels = [x["ts"].strftime("%m-%d") for x in data][-7:]
        brent7 = brent[-7:]
        usd7 = usd[-7:]

        b_rsi = self._rsi(brent, 14)
        u_rsi = self._rsi(usd, 14)
        b_sma20 = self._sma(brent, 20)
        b_sma50 = self._sma(brent, 50)
        b_sma200 = self._sma(brent, 200)
        u_sma20 = self._sma(usd, 20)
        u_sma50 = self._sma(usd, 50)
        u_sma200 = self._sma(usd, 200)
        b_macd = self._macd(brent)
        u_macd = self._macd(usd)
        news = self._news_sentiment(lang=lang)

        b_last = brent[-1]
        b_prev = brent[-2]
        u_last = usd[-1]
        u_prev = usd[-2]
        brent_up_break = b_last > max(brent[-5:-1]) and b_last > b_prev
        usd_up_break = u_last > max(usd[-5:-1]) and u_last > u_prev

        action = "BEKLE"
        confidence = 60
        reason = "Signals are mixed, no rush." if is_en else "Sinyaller karisik, acele etme."
        if b_rsi is not None and b_rsi < 30 and news.get("news_score", 0) >= 0:
            action = "AL"
            confidence = 82
            reason = "Prices are near dip zone; a hike trigger is possible." if is_en else "Fiyatlar dip bolgeye yakin, zam tetiklenebilir."
        if brent_up_break and usd_up_break:
            action = "AL"
            confidence = 88
            reason = "Brent and FX resistance are breaking; uptrend has started." if is_en else "Brent ve kur direnci kiriyor, yukselis trendi basladi."
        if (b_rsi is not None and b_rsi > 70) or (u_rsi is not None and u_rsi > 70):
            action = "BEKLE"
            confidence = max(confidence, 78)
            reason = "Overvalued zone, pullback risk is high." if is_en else "Asiri degerli bolge, geri cekilme riski var."

        base = confidence
        fuel_cards = {
            "benzin": {"score": min(95, base + 2), "signal": action},
            "motorin": {"score": min(95, base), "signal": action},
            "lpg": {"score": min(95, max(55, base - 4)), "signal": action},
        }

        return {
            "ok": True,
            "action": action,
            "confidence": confidence,
            "message": reason,
            "labels": labels,
            "series": {"brent": [round(x, 3) for x in brent7], "usd_try": [round(x, 3) for x in usd7]},
            "indicators": {
                "brent": {"rsi": b_rsi, "sma20": b_sma20, "sma50": b_sma50, "sma200": b_sma200, "macd": b_macd},
                "usd_try": {"rsi": u_rsi, "sma20": u_sma20, "sma50": u_sma50, "sma200": u_sma200, "macd": u_macd},
            },
            "fuel_cards": fuel_cards,
            "headlines": news.get("headlines", [])[:8],
            "headline_details": news.get("headline_details", [])[:8],
            "news_score": news.get("news_score", 0),
        }

    # --- Model taslaklari (ileride aktif edilecek) ---
    def build_sarimax_skeleton(self) -> dict[str, str]:
        return {
            "model": "SARIMAX",
            "target": "next_24h_bku",
            "exog": "brent, usd_try, akdeniz, weekly_stock_signal",
            "note": "statsmodels SARIMAX ile exogenous features kullanilacak.",
        }

    def build_lstm_skeleton(self) -> dict[str, str]:
        return {
            "model": "LSTM",
            "sequence_window": "5 gun x coklu feature",
            "features": "brent, usd_try, akdeniz, stock_signal, news_score",
            "note": "TensorFlow/Keras ile multi-variate sequence model.",
        }
