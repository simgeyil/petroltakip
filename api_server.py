import threading
import time
import logging
import json
import os
import math
import random
import requests
from datetime import datetime
import re
from flask import Flask, jsonify, request
from flask_cors import CORS
import yfinance as yf
from groq import Groq

# petrol_takip.py dosyasındaki fonksiyonları içe aktar
from petrol_takip import (
    brent_fiyati_cek,
    doviz_kuru_cek,
    VERI_DOSYASI,
    csv_kaydet
)
from ai_module import AITrendAnalyzer

# ─── Uygulama ─────────────────────────────────────────────────────────────────

app = Flask(__name__)
CORS(app)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s"
)
log = logging.getLogger(__name__)

# Groq API Key (only from environment variable)
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

ai_engine = AITrendAnalyzer(VERI_DOSYASI)
durum_kilidi = threading.Lock()
son_durum = {
    "brent_usd": None,
    "usd_try": None,
    "son_guncelleme": None,
    "hata": None,
}

# ─── Yardımcı Fonksiyonlar ───────────────────────────────────────────────────

def fiyat_modeli_hesapla():
    """Brent + kur ile yaklaşık pompa fiyatı üretir."""
    brent = son_durum.get("brent_usd")
    kur = son_durum.get("usd_try")
    if not brent or not kur:
        return {"benzin": 44.50, "motorin": 45.20, "lpg": 22.50}
    temel = (brent * kur) / 100.0
    benzin = round((temel * 0.95) + 8.5, 2)
    motorin = round(benzin + 1.2, 2)
    lpg = round((benzin * 0.48), 2)
    return {"benzin": benzin, "motorin": motorin, "lpg": lpg}

def veri_toplama_dongusu():
    """Arka planda verileri günceller."""
    global son_durum
    while True:
        try:
            brent = brent_fiyati_cek()
            kur = doviz_kuru_cek()
            zaman = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            if brent and kur:
                with durum_kilidi:
                    son_durum.update({
                        "brent_usd": brent,
                        "usd_try": kur,
                        "son_guncelleme": zaman,
                        "hata": None
                    })
                # Veriyi CSV'ye kaydet
                csv_kaydet(zaman, brent, kur)
                log.info(f"Piyasa Güncellendi ve Kaydedildi: Brent ${brent} | Kur {kur}")
        except Exception as e:
            log.error(f"Veri toplama hatası: {e}")
        time.sleep(300) # 5 dakikada bir

# ─── API Endpoint'leri ─────────────────────────────────────────────────────────

@app.route("/api/durum", methods=["GET"])
def durum():
    with durum_kilidi:
        return jsonify({**son_durum, "pompa": fiyat_modeli_hesapla()})

@app.route("/api/ai/chat", methods=["POST"])
def ai_chat():
    veri = request.get_json(silent=True) or {}
    soru = (veri.get("question") or "").strip()
    lang = (veri.get("lang") or "tr")
    if not soru: return jsonify({"hata": "soru girilmedi"}), 400

    if groq_client:
        try:
            piyasa = son_durum
            haberler = ai_engine._news_sentiment(lang=lang)
            son_haberler = "\n".join([f"- {h['title']}" for h in haberler.get("headline_details", [])[:5]])
            pompa = fiyat_modeli_hesapla()
            md_ozet = ai_engine.market_dashboard(lang=lang)

            prompt = f"""
Sen uzman bir petrol analistisin. Çok samimi, dürüst ve WhatsApp'tan yazışan bir dost gibisin.
VERİLER: Brent ${piyasa['brent_usd']}, Kur {piyasa['usd_try']}, Benzin {pompa['benzin']}TL, Motorin {pompa['motorin']}TL.
ÖNERİ: {md_ozet.get('action')} (Güven %{md_ozet.get('confidence')})
HABERLER: {son_haberler}
SORU: {soru}
Kısa, emojili ve 'Neden?' açıklayan doğal bir cevap ver. Bilgiyi yfinance ve haber botumdan aldığını belirt. Dil: {lang}
"""
            completion = groq_client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.7
            )
            return jsonify({"answer": completion.choices[0].message.content})
        except Exception as e:
            log.error(f"AI Hatası: {e}")
    
    return jsonify({"answer": "Şu an AI asistanıma ulaşamıyorum, ama teknik veriler 'BEKLE' diyor. ⚠️"})

@app.route("/api/ai/market-dashboard", methods=["GET"])
def ai_market_dashboard():
    return jsonify(ai_engine.market_dashboard(lang=request.args.get("lang", "tr")))

@app.route("/api/saglik", methods=["GET"])
def saglik():
    return jsonify({"durum": "ok"})

if __name__ == "__main__":
    threading.Thread(target=veri_toplama_dongusu, daemon=True).start()
    app.run(host="0.0.0.0", port=5000, debug=False)
