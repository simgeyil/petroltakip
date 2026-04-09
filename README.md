# Brent Petrol & Döviz Takip Sistemi — Kurulum Rehberi

## Genel Mimari

```
[Python API Sunucusu (PC/VPS)]  ←→  HTTP/JSON  ←→  [Android Uygulaması]
         ↓
    prices.csv  +  uyarilar.json
```

---

## A) Python Sunucusu Kurulumu

### 1. Bağımlılıkları kur
```bash
pip install -r requirements.txt
```

### 2. Dosyaları aynı klasöre koy
```
petrol_takip.py   ← veri çekme modülü
api_server.py     ← Flask REST API
requirements.txt
```

### 3. Sunucuyu başlat
```bash
python api_server.py
```

Çıktı şöyle görünmeli:
```
2024-01-01 12:00:00 | INFO | Veri toplama thread'i başlatıldı.
 * Running on http://0.0.0.0:5000
```

### 4. API'yi tarayıcıdan test et
- http://localhost:5000/api/saglik   → {"durum": "ok"}
- http://localhost:5000/api/durum    → anlık fiyatlar
- http://localhost:5000/api/gecmis   → geçmiş kayıtlar
- http://localhost:5000/api/uyarilar → uyarı listesi

### 5. Bilgisayarının IP adresini öğren
```bash
# Windows
ipconfig

# Linux/Mac
ip addr  veya  hostname -I
```
→ Genellikle 192.168.1.xxx şeklinde

---

## B) VPS'e Kurulum (Opsiyonel — 7/24 çalışsın)

```bash
# Ubuntu/Debian
sudo apt install python3 python3-pip
pip3 install -r requirements.txt

# Arka planda çalıştır
nohup python3 api_server.py > server.log 2>&1 &

# Güvenlik duvarı (5000 portunu aç)
sudo ufw allow 5000
```

---

## C) Android Uygulaması Kurulumu

### 1. Android Studio'ya aktar
- File → New → Import Project
- `android/` klasörünü seç

### 2. Proje yapısı
```
android/
├── settings.gradle          ← JitPack repo (MPAndroidChart için)
└── app/
    ├── build.gradle         ← bağımlılıklar
    └── src/main/
        ├── AndroidManifest.xml
        ├── java/com/petrol/takip/
        │   ├── ApiIstemci.kt      ← Retrofit + veri modelleri
        │   ├── PetrolViewModel.kt ← iş mantığı
        │   └── MainActivity.kt    ← UI + bildirimler
        └── res/
            ├── layout/activity_main.xml
            └── values/
                ├── strings.xml
                └── themes.xml
```

### 3. Derle ve yükle
- Android Studio → Run ▶
- ya da: `./gradlew installDebug`

### 4. Uygulamayı aç
- İlk açılışta sunucu adresi sorulur
- `http://192.168.1.xxx:5000/` yaz (kendi IP'ni gir)
- Kaydet → veriler akmaya başlar

---

## API Endpoint Referansı

| Endpoint          | Açıklama                        |
|-------------------|---------------------------------|
| GET /api/saglik   | Sunucu sağlık kontrolü          |
| GET /api/durum    | Anlık fiyat + değişim           |
| GET /api/gecmis   | Geçmiş kayıtlar (?limit=50)     |
| GET /api/uyarilar | Uyarı geçmişi (?limit=20)       |
| GET /api/ayarlar  | Eşik ve aralık ayarları         |

---

## Ayarlar (petrol_takip.py)

```python
ESIK_YUZDE      = 3.0    # Uyarı eşiği — %3 değişim
KONTROL_ARALIGI = 300    # Saniye — 5 dakikada bir kontrol
```

---

## Sorun Giderme

| Sorun | Çözüm |
|-------|-------|
| Android "Bağlanamıyor" | PC ve telefon aynı Wi-Fi'da mı? |
| API boş dönüyor | `python api_server.py` çalışıyor mu? |
| Brent verisi gelmiyor | `yfinance` güncel mi? `pip install -U yfinance` |
| Port kapalı | Güvenlik duvarında 5000 aç |
# petroltakip
