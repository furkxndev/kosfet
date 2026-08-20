# Koşfet — Koş. Keşfet. Fethet.

**Koşfet**, gerçek dünyayı bir oyun tahtasına çeviren GPS tabanlı bir bölge fethi oyunudur.
Koştuğun her metre, haritadaki H3 altıgenlerini senin rengine boyar; başkasının altıgenlerinden
geçtiğinde o bölgeyi ondan **çalarsın**. Bu bir fitness takipçisi değil; mahalleni, semtini ve
şehrini ele geçirmeye çalıştığın sosyal bir harita savaşıdır.

---

## İçindekiler

- [Oyun mekaniği](#oyun-mekaniği)
- [Mimari](#mimari)
- [Kurulum](#kurulum)
- [API](#api)
- [Anti-cheat kuralları](#anti-cheat-kuralları)
- [Test ve CI](#test-ve-ci)
- [Yayına hazırlık](#yayına-hazırlık)
- [Klasör yapısı](#klasör-yapısı)
- [Notlar](#notlar)

---

## Oyun mekaniği

### H3 altıgen ızgarası

Dünya, Uber'in [H3](https://h3geo.org/) altıgen ızgara sistemiyle bölünür. Koşfet varsayılan
olarak **çözünürlük 11**'i kullanır: hücre başına ≈ **2.150 m²**, kenar uzunluğu ≈ **24,6 m**. `H3_CAPTURE_RING=1` ile koşulan hücrenin komşuları da ele geçirilir; bu da ≈ **150 m genişliğinde** bir fetih koridoru üretir.
Bir hücre, oyunun atomik toprak birimidir — sahibi vardır, alanı vardır, çalınabilir.

### Koşarak bölge kazanma

Koşu bittiğinde sunucu, doğrulanmış GPS noktalarını hücrelere çevirir:

1. Ardışık her nokta çifti için `latLngToCell` ile hücre bulunur.
2. Aradaki boşluklar `gridPathCells` ile doldurulur (nokta çok uzaksa ~30 m aralıkla ara
   noktalar üretilerek).
3. Her hücre için `gridDisk(cell, 1)` komşuları da eklenir → yaklaşık **130 m genişliğinde**
   fethedilmiş bir koridor oluşur.

Sahipsiz her hücre sana yazılır (`cellsGained`, `areaGainedM2`).

### Rakip bölgesinden çalma

Başkasının hücresinden geçersen mülkiyet **tek bir veritabanı transaction'ı içinde** sana
devrolur, `territory_captures` tablosuna denetim kaydı düşülür ve bu senin `cellsStolen` /
`areaStolenM2`, kurbanın ise `areaLostM2` istatistiğine işlenir. Kendi hücrenden geçmek
"savunma" sayılır: `visitCount` artar, `lastVisitedAt` tazelenir, ama kazanç yazılmaz.

Koşu özetinde **kurban listesi** görürsün: _"@ahmet'ten 14 bölge aldın."_

### XP ve seviye

```
xp = round( mesafeKm*10 + kazanılanAlanM2/10.000*8 + çalınanAlanM2/10.000*20
            + çalınanHücre*2 + kazanılanHücre*0.5 + (süreS/60)*0.5 )

level      = floor( (-1 + sqrt(1 + 8*toplamXp/50)) / 2 ) + 1   // üçgensel eğri
xpForLevel(n) = 50 * n * (n-1) / 2
```

Alan hektar (10.000 m²) başına puanlanır ve alan çalmak, boş toprak kapmaktan **2,5 kat** XP getirir — oyun seni rakiplerin üstüne
koşmaya iter. Koşu özet ekranı seviye atlamayı, sıralama değişimini ve kazanılan/kaybedilen
alanı animasyonlu olarak gösterir.

---

## Mimari

```mermaid
flowchart TB
    subgraph Mobil["📱 Mobil — Expo SDK 54 / expo-router 6"]
        UI["Ekranlar<br/>Harita · Koşu · Sıralama · Profil"]
        LOC["expo-location + TaskManager<br/>arka plan konum takibi"]
        BUF["zustand runStore<br/>nokta tamponu + offline kuyruk"]
        H3C["h3-js<br/>iyimser hücre önizlemesi"]
        UI --- H3C
        LOC --> BUF
    end

    subgraph API["⚙️ NestJS 11 API — /api/v1"]
        AUTH["Auth<br/>JWT access + refresh"]
        RUNS["Runs"]
        TERR["Territories"]
        SOCIAL["Friends · Leaderboard"]
        HEALTH["Health (terminus)"]
    end

    DB[("🐘 PostgreSQL 16<br/>users · runs · run_track_points<br/>territory_cells · territory_captures")]

    BUF -- "POST /runs/:id/track (15 sn / 20 nokta)" --> RUNS
    UI -- "HTTPS + Bearer" --> AUTH
    UI -- "GET /territories?bbox" --> TERR
    UI --> SOCIAL
    API --> DB
```

### Koşu bitiş hattı (run-finish pipeline)

```mermaid
flowchart LR
    T["1 · Track<br/>run_track_points<br/>seq · lat/lng · accuracy · recordedAt"]
    A["2 · Anti-cheat<br/>accuracy / speed / teleport<br/>→ verdict + trustScore"]
    H["3 · H3 Capture<br/>gridPathCells + gridDisk(1)<br/>tek transaction'da mülkiyet devri"]
    S["4 · Stats & XP<br/>user_stats güncelle<br/>seviye · sıralama · rozetler"]
    R(["RunSummaryDto"])

    T --> A
    A -- "CLEAN / SUSPICIOUS" --> H
    A -- "REJECTED: bölge yok, xp 0" --> R
    H --> S
    S --> R
```

**Katmanlar:** controller (ince) → service (iş mantığı) → TypeORM repository. Tüm istekler
global `ValidationPipe(whitelist, transform)`'dan geçer, hatalar tek tip zarfla döner:

```json
{ "statusCode": 400, "message": "…", "error": "Bad Request", "path": "/api/v1/runs/start", "timestamp": "2026-08-19T10:00:00.000Z" }
```

---

## Kurulum

### Gereksinimler

| Araç | Sürüm |
| --- | --- |
| Node.js | 22 LTS |
| Docker + Docker Compose | güncel (compose v2) |
| PostgreSQL | 16 (manuel kurulumda) |
| Expo | SDK 54 (`npx expo`) |

### A) Docker Compose ile (önerilen)

```bash
git clone <repo-url> kosfet && cd kosfet

# 1) Ortam dosyalarını hazırla
cp .env.example .env                    # compose değişkenleri (POSTGRES_*, API_PORT)
cp backend/.env.example backend/.env    # API değişkenleri (JWT, H3, anti-cheat)
cp frontend/.env.example frontend/.env  # EXPO_PUBLIC_API_URL

# 2) .env dosyalarındaki placeholder'ları gerçek değerlerle değiştir
#    Özellikle: POSTGRES_PASSWORD, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET
openssl rand -hex 48   # secret üretmek için

# 3) Ayağa kaldır
docker compose up -d --build

# 4) Doğrula
curl http://localhost:3000/api/v1/health
open http://localhost:3000/docs        # Swagger
```

`api` servisi `postgres` sağlıklı (`pg_isready`) olana kadar bekler; `DB_HOST` compose
tarafından `postgres` olarak ezilir, bu yüzden `backend/.env` içindeki `DB_HOST=localhost`
değerini değiştirmene gerek yoktur.

Faydalı komutlar:

```bash
docker compose logs -f api      # API logları
docker compose ps               # servis + healthcheck durumu
docker compose down             # durdur
docker compose down -v          # durdur + veritabanı volume'unu sil
```

### B) Manuel (Docker'sız)

**Veritabanı** — yerel PostgreSQL 16'da bir kullanıcı ve veritabanı aç:

```bash
createuser -P kosfet && createdb -O kosfet kosfet
```

**Backend:**

```bash
cd backend
cp .env.example .env      # DB_* değerlerini yerel Postgres'e göre düzenle
npm install
npm run start:dev         # http://localhost:3000/api/v1 · Swagger: /docs
```

`DB_SYNCHRONIZE=true` iken TypeORM şemayı ilk açılışta kendi oluşturur. Bu yalnızca
geliştirme içindir: `NODE_ENV=production` altında varsayılan `false`'tur ve açık
bırakılırsa API başlamayı reddeder — çünkü TypeORM canlı şemayı yeniden yazarken
sütunları içindeki veriyle birlikte düşürebilir.

**Şema değişikliği akışı:**

```bash
cd backend
npm run migration:generate -- src/database/migrations/AciklayiciAd   # entity'lerden üret
npm run migration:run                                               # uygula
npm run migration:revert                                            # son migration'ı geri al
```

Üretimde derlenmiş çıktı üzerinden çalıştır: `npm run migration:run:prod`. Docker
imajında `RUN_MIGRATIONS=true` verirsen API açılmadan önce bekleyen migration'ları
kendisi uygular (çok replikalı kurulumda kapalı bırak, tek seferlik iş olarak çalıştır).

**Frontend:**

```bash
cd frontend
cp .env.example .env      # EXPO_PUBLIC_API_URL — fiziksel cihazda LAN IP'ni yaz
npm install
npx expo start            # ardından: a (Android) / i (iOS)
```

> Android emülatöründe `localhost` emülatörün kendisidir; API için
> `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api/v1` kullan. Fiziksel cihazda bilgisayarının
> LAN IP'sini (`http://192.168.x.x:3000/api/v1`) yaz.

---

## API

Tüm uçlar `api/v1` öneki altındadır. `PUBLIC` işaretli olanlar dışında hepsi
`Authorization: Bearer <accessToken>` ister.

### Auth

| Metot | Yol | Gövde | Dönüş |
| --- | --- | --- | --- |
| POST | `/auth/register` `PUBLIC` | `RegisterDto` | `AuthTokensDto` |
| POST | `/auth/login` `PUBLIC` | `LoginDto` (`emailOrUsername` + `password`) | `AuthTokensDto` |
| POST | `/auth/refresh` `PUBLIC` | `RefreshTokenDto` | `AuthTokensDto` |
| POST | `/auth/logout` | `RefreshTokenDto` | `{ success }` |
| GET | `/auth/me` | — | `UserProfileDto` |

### Kullanıcılar

| Metot | Yol | Gövde / Query | Dönüş |
| --- | --- | --- | --- |
| GET | `/users/me` | — | `UserProfileDto` |
| PATCH | `/users/me` | `UpdateProfileDto` | `UserProfileDto` |
| DELETE | `/users/me` | `DeleteAccountDto` | `204 No Content` |
| GET | `/users/search` | `?q=&limit=` | `UserProfileDto[]` |
| GET | `/users/:id` | — | `UserProfileDto` |

### Koşular

| Metot | Yol | Gövde / Query | Dönüş |
| --- | --- | --- | --- |
| POST | `/runs/start` | `StartRunDto` | `{ runId, startedAt }` |
| POST | `/runs/:id/track` | `AppendTrackDto` | `{ accepted, rejected, distanceM, cellsPreview, warnings }` |
| POST | `/runs/:id/finish` | `FinishRunDto` | `RunSummaryDto` |
| POST | `/runs/:id/cancel` | — | `{ success }` |
| GET | `/runs` | `?page=&limit=&status=` | `Paginated<RunListItemDto>` |
| GET | `/runs/active` | — | `RunDto \| null` |
| GET | `/runs/:id` | — | `RunSummaryDto` |

### Bölgeler

| Metot | Yol | Query | Dönüş |
| --- | --- | --- | --- |
| GET | `/territories` | `minLat&minLng&maxLat&maxLng&ownerId?&limit?` | `TerritoryFeatureCollectionDto` |
| GET | `/territories/me/summary` | — | `TerritorySummaryDto` (sahip olunan hücrelerin `bbox`'ı dahil) |
| GET | `/territories/users/:userId/summary` | — | `TerritorySummaryDto` |
| GET | `/territories/captures/recent` | `?limit=` | `TerritoryCaptureDto[]` |

### Arkadaşlar

| Metot | Yol | Gövde / Query | Dönüş |
| --- | --- | --- | --- |
| GET | `/friends` | — | `FriendDto[]` (kabul edilmiş) |
| GET | `/friends/requests` | `?direction=incoming\|outgoing` | `FriendRequestDto[]` |
| POST | `/friends/requests` | `SendFriendRequestDto` | `FriendRequestDto` |
| PATCH | `/friends/requests/:id` | `RespondFriendRequestDto` | `FriendRequestDto` |
| DELETE | `/friends/:userId` | — | `{ success }` |

### Sıralama & sağlık

| Metot | Yol | Query | Dönüş |
| --- | --- | --- | --- |
| GET | `/leaderboard` | `scope=global\|city\|friends`, `metric=area\|xp\|distance\|cells`, `city=`, `period=all\|week\|month`, `page=`, `limit=` | `{ entries, me, total }` |
| GET | `/health` `PUBLIC` | — | Terminus sağlık raporu (DB + heap) |
| GET | `/health/info` `PUBLIC` | — | `{ name, version, uptimeS, environment }` |

Etkileşimli dokümantasyon: **http://localhost:3000/docs** (Swagger, `SWAGGER_ENABLED=true` iken).

---

## Anti-cheat kuralları

Koşu bittiğinde tüm izler `AntiCheatService` üzerinden geçer. Servis, `TrackCheck` arayüzünü
uygulayan bağımsız kontrol stratejilerinden oluşur; her kontrol `AntiCheatFlag[]` üretir.

| Kural | Kod | Eşik (env) | Sonuç |
| --- | --- | --- | --- |
| Düşük GPS doğruluğu | `LOW_ACCURACY` | `accuracyM > 35 m` (`ANTICHEAT_MAX_ACCURACY_M`) | Nokta düşürülür + `WARNING` |
| Noktaların %40'ından fazlası bozuk | `ACCURACY_MAJORITY` | `> %40` | `SUSPICIOUS` |
| Hiçbir noktada doğruluk bilgisi yok | `ACCURACY_MISSING` | tüm noktalar | `SUSPICIOUS` |
| Aşırı hız (koşu) | `SPEED_LIMIT` | `> 12,5 m/s ≈ 45 km/h` (`ANTICHEAT_MAX_SPEED_MPS_RUN`) | Segment düşürülür + `WARNING` |
| Aşırı hız (yürüyüş) | `SPEED_LIMIT` | `> 4,5 m/s` (`ANTICHEAT_MAX_SPEED_MPS_WALK`) | Segment düşürülür + `WARNING` |
| İnsan dışı ivme | `ACCELERATION` | `> 6 m/s²` (`ANTICHEAT_MAX_ACCEL_MPS2`) | `WARNING` |
| Sentetik düzenlilik ("fazla mükemmel") | `SYNTHETIC_REGULARITY` | segment hızı std. sapması `< 0,05 m/s`, `≥ 30` segment | `SUSPICIOUS` |
| Işınlanma | `TELEPORT` | sıçrama `> 150 m` ve `dt < 5 s` (`ANTICHEAT_MAX_JUMP_M`) | `CRITICAL` → **REJECTED** |
| Bozuk zaman damgası | `TIME_ORDER` | monoton olmayan sıra veya `dt <= 0` | `WARNING` |
| Sinyal boşluğu | `TIME_GAP` | `dt > 120 s` | `INFO` |
| Sahte konum | `MOCK_LOCATION` | herhangi bir `isMocked === true` | `CRITICAL` → **REJECTED** |
| Emülatör cihaz | `EMULATOR` | `deviceMeta.isEmulator` | `SUSPICIOUS` |
| Çok kısa koşu | `TOO_SHORT` | `< 5 nokta` veya `< 30 s` veya `< 100 m` | Bayrak — koşu geçerli, **bölge verilmez** |

**Karar (verdict):** herhangi bir `CRITICAL` → `REJECTED`; en az 2 `WARNING` → `SUSPICIOUS`;
aksi halde `CLEAN`.

**Güven puanı:** `trustScore = clamp(100 - Σ ağırlık, 0, 100)` — `INFO` 2, `WARNING` 12,
`CRITICAL` 45.

`REJECTED` bir koşu: `status=REJECTED`, **bölge devri yok**, `xpEarned=0` ve kullanıcının
`trustScore` değeri düşürülür. İstemci tarafında da aynı kuralların hafif bir aynası çalışır
(doğruluk > 35 m ve hız > 12,5 m/s olan noktalar anında atılır) — böylece kullanıcı `GpsQualityBadge`
üzerinden anlık geri bildirim alır: **İyi / Orta / Zayıf**.

---

## Test ve CI

```bash
cd backend
npm test                  # jest — anti-cheat motoru, XP eğrisi, H3 bölge hesabı
npm run test:cov          # kapsam raporu
npx eslint "{src,apps,libs,test}/**/*.ts" --max-warnings 0
npx tsc --noEmit

cd ../frontend
npx tsc --noEmit
npx expo lint
```

`.github/workflows/ci.yml` her push ve PR'da dört işi paralel çalıştırır:

| İş | Ne yapar |
| --- | --- |
| `backend` | lint (`--max-warnings 0`), tip kontrolü, testler, derleme |
| `migrations` | Temiz bir Postgres'e migration'ları uygular, sonra entity'lerin migration'lardan sapıp sapmadığını kontrol eder |
| `frontend` | Tip kontrolü ve `expo lint` |
| `docker` | Backend imajının derlendiğini doğrular |

`migrations` işindeki sapma kontrolü kasıtlıdır: bir entity migration'sız
değiştirilirse üretim `DB_SYNCHRONIZE`'a muhtaç kalır, o da ölümcüldür.

---

## Yayına hazırlık

### Backend

Üretimde `NODE_ENV=production` altında API şu değerleri denetler:

| Değişken | Davranış |
| --- | --- |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Geliştirme varsayılanıysa **açılmayı reddeder** |
| `DB_SYNCHRONIZE` | `true` ise **açılmayı reddeder** — migration kullan |
| `CORS_ORIGINS` | `*` ise uyarır; gerçek origin'leri listele |
| `SWAGGER_ENABLED` | Varsayılan kapalı; açıksa uyarır |
| `DB_SSL` | Kapalıysa uyarır |

### Mobil

`frontend/eas.json` üç profil tanımlar:

```bash
cd frontend
eas build --profile development --platform ios    # cihaza dev build
eas build --profile preview --platform android    # dahili test APK'sı
eas build --profile production --platform all     # mağaza derlemesi
```

Yayın öncesi doldurulması gerekenler:

- `eas.json` içindeki `preview` / `production` API adresleri (şu an
  `staging.kosfet.app` ve `api.kosfet.app` yer tutucudur)
- `eas.json` → `submit.production` altındaki Apple ID, ASC App ID, Apple Team ID
  ve Google Play servis hesabı anahtarı
- `GOOGLE_MAPS_ANDROID_API_KEY` EAS secret olarak
  (`eas secret:create --name GOOGLE_MAPS_ANDROID_API_KEY --value AIza...`) —
  yoksa Android haritası gri çıkar
- [`PRIVACY.md`](PRIVACY.md) taslağını doldurup bir URL'de yayınla; App Store
  Connect ve Play Console gizlilik politikası adresi ister

### Mağaza gereksinimleri

- **Hesap silme** (App Store 5.1.1(v)): Profil → Hesabı sil ile uygulama
  içinden yapılabiliyor, `DELETE /users/me` şifre doğrulaması ister.
- **Arka plan konumu**: App Store incelemesinde ayrıca gerekçelendirilir;
  `app.json` içindeki `NSLocationAlwaysAndWhenInUseUsageDescription` metni
  koşunun ekran kapalıyken sürmesi gerektiğini açıklar.

### Henüz yapılmadı

- **OTA güncelleme yok** — `expo-updates` kurulu değil, her düzeltme mağaza
  incelemesinden geçer. Eklemek için EAS proje kimliği gerekir.
- **E2E test yok** — `test:e2e` script'i duruyor ama `test/` klasörü boş.

---

## Klasör yapısı

```
kosfet/
├── docker-compose.yml          postgres + api servisleri
├── .env.example                compose değişkenleri (POSTGRES_*, API_PORT)
├── .gitignore
├── README.md
│
├── backend/                    NestJS 11 + TypeORM + PostgreSQL 16
│   ├── Dockerfile              çok aşamalı build, non-root, HEALTHCHECK
│   ├── .dockerignore
│   ├── .env.example
│   └── src/
│       ├── main.ts             helmet · compression · CORS · ValidationPipe · Swagger
│       ├── app.module.ts       feature modülleri + Throttler + global JwtAuthGuard
│       ├── config/             app.config.ts · config.service.ts (AppConfigService)
│       ├── database/           database.module.ts · data-source.ts (TypeORM CLI)
│       ├── common/             decorators · filters · interceptors · dto · utils/geo.util.ts
│       ├── auth/               JWT access/refresh, stratejiler, guard'lar
│       ├── users/              user.entity · user-stats.entity · profil uçları
│       ├── runs/               run.entity · run-track-point.entity · run-metrics.service
│       ├── territories/        territory-cell · territory-capture · h3-territory.service
│       ├── anticheat/          speed-check · accuracy-check · teleport-check
│       ├── friends/            friendship.entity · istek akışı
│       ├── leaderboard/        global/şehir/arkadaş sıralamaları
│       └── health/             terminus + TypeOrmHealthIndicator
│
└── frontend/                   Expo SDK 54 + expo-router 6 + RN 0.81
    ├── .env.example            EXPO_PUBLIC_API_URL
    ├── app/
    │   ├── _layout.tsx         QueryClient · Auth · Theme · Gesture root
    │   ├── index.tsx           oturum yönlendirme kapısı
    │   ├── (auth)/             login.tsx · register.tsx
    │   ├── (tabs)/             index (Harita) · leaderboard · friends · profile
    │   ├── run/                active.tsx (canlı koşu) · summary.tsx (sonuç)
    │   └── user/[id].tsx       başka kullanıcının profili + bölgesi
    └── src/
        ├── theme/              colors · spacing · typography (koyu "map HUD" teması)
        ├── constants/          config.ts (API_BASE_URL)
        ├── types/              auth · user · run · territory · friend · leaderboard · api
        ├── services/
        │   ├── api/            client (axios + refresh interceptor) · *.api.ts · queryKeys
        │   ├── storage/        secureStorage.ts (expo-secure-store)
        │   └── location/       locationService · backgroundLocationTask
        ├── store/              authStore · runStore · mapStore (zustand)
        ├── hooks/              useRunSession · useTerritories · useLeaderboard · …
        ├── components/         ui · map · run · leaderboard · friends · profile
        └── utils/              format · geo · h3 · color · validation
```

---

## Notlar

> ### ⚠️ Expo Go yetmez — dev build gerekli
>
> Uygulama `react-native-maps` (native harita görünümü) ve arka plan konum takibi için
> `expo-location` + `expo-task-manager` kullanır. Bu native modüller **Expo Go** istemcisinde
> bulunmaz. Haritayı ve koşu takibini çalıştırmak için bir **development build** almalısın:
>
> ```bash
> cd frontend
> npx expo run:android     # yerel Android build (Android Studio + SDK gerekir)
> npx expo run:ios         # yerel iOS build (Xcode gerekir, yalnızca macOS)
>
> # veya bulutta:
> npx eas build --profile development --platform android
> ```
>
> Build bir kez alındıktan sonra günlük geliştirmede yine `npx expo start --dev-client`
> yeterlidir; JS değişiklikleri anında yansır.

- **Konum izinleri:** Android'de arka plan takibi için "Her zaman izin ver" (`ACCESS_BACKGROUND_LOCATION`),
  iOS'ta `NSLocationAlwaysAndWhenInUseUsageDescription` gerekir. `app.json` içinde tanımlıdır;
  izin reddedilirse koşu yalnızca uygulama ön plandayken kaydedilir.
- **Google Maps API anahtarı:** Android'de `PROVIDER_GOOGLE` kullanıldığı için `app.json`
  içindeki `android.config.googleMaps.apiKey` alanını doldurman gerekir.
- **Sırlar:** `.env` dosyaları git'e girmez. `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`
  değerlerini `openssl rand -hex 48` ile üret; `.env.example` içindeki değerler yalnızca
  yer tutucudur.
- **Şema yönetimi:** geliştirmede `DB_SYNCHRONIZE=true` pratiktir; üretimde `false` yapıp
  `backend/src/database/data-source.ts` üzerinden TypeORM migration kullan.
- **Performans:** harita en fazla 1200 poligon çizer ve viewport bbox'ı 400 ms debounce ile
  sorgular; çok uzaklaşınca "Yakınlaştır" ipucu gösterilir.
- **Dil:** kullanıcıya görünen tüm metinler Türkçe, kod ve yorumlar İngilizcedir. Sayılar
  `Intl.NumberFormat('tr-TR')` ile biçimlendirilir.
