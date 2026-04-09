"""
Brent Petrol & Döviz Takip Sistemi — Ana Modül
"""

import yfinance as yf
import requests
import csv
import os
import logging
from datetime import datetime

# yfinance önbelleğini kapat (EPERM hatalarını önlemek için)
import os
os.environ['YFINANCE_CACHE_DIR'] = os.path.join(os.getcwd(), '.yfinance_cache')
if not os.path.exists(os.environ['YFINANCE_CACHE_DIR']):
    os.makedirs(os.environ['YFINANCE_CACHE_DIR'])

# ─── Ayarlar ──────────────────────────────────────────────────────────────────

VERI_DOSYASI = "prices.csv"
LOG_DOSYASI = "petrol_takip.log"

# ─── Loglama ──────────────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
    handlers=[
        logging.FileHandler(LOG_DOSYASI, encoding="utf-8"),
        logging.StreamHandler()
    ]
)
log = logging.getLogger(__name__)

# ─── Veri Çekme ───────────────────────────────────────────────────────────────

def brent_fiyati_cek() -> float | None:
    """Yahoo Finance'den Brent ham petrol fiyatını çeker."""
    try:
        ticker = yf.Ticker("BZ=F")
        veri = ticker.history(period="1d", interval="1m")
        if veri.empty: return None
        fiyat = round(float(veri["Close"].iloc[-1]), 2)
        return fiyat
    except Exception as e:
        log.error(f"Brent çekme hatası: {e}")
        return None

def doviz_kuru_cek() -> float | None:
    """Açık API ile USD/TRY kurunu çeker."""
    try:
        url = "https://open.er-api.com/v6/latest/USD"
        r = requests.get(url, timeout=10)
        kur = round(r.json()["rates"]["TRY"], 4)
        return kur
    except Exception as e:
        log.error(f"Kur çekme hatası: {e}")
        return None

def csv_kaydet(zaman: str, brent: float, kur: float):
    """Verileri CSV dosyasına ekler."""
    dosya_var = os.path.exists(VERI_DOSYASI)
    with open(VERI_DOSYASI, "a", newline="", encoding="utf-8") as f:
        yazar = csv.writer(f)
        if not dosya_var:
            yazar.writerow(["zaman", "brent_usd", "usd_try"])
        yazar.writerow([zaman, brent, kur])

if __name__ == "__main__":
    # Tek seferlik test çalıştırması
    b = brent_fiyati_cek()
    k = doviz_kuru_cek()
    if b and k:
        csv_kaydet(datetime.now().strftime("%Y-%m-%d %H:%M:%S"), b, k)
        print(f"Test Başarılı: Brent ${b} | Kur {k}")
