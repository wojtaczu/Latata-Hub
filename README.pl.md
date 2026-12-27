# Latata.Hub ⚡

> **Natywny, ultralekki widget monitorowania systemu i kontroli procesów dla macOS.**  
> Zbudowany na silniku [TinyJS](https://tinyjs.app) (txiki.js QuickJS + natywny WebKit WKWebView) z modułem pomocniczym w Objective-C. Całkowity brak narzutu pamięciowego Electrona.

---

[English Version (README.md)](README.md) • **Polski** • [🌐 Strona projektu (latacz.online/hub)](https://latacz.online/hub/)

---

<p align="center">
  <img src="assets/screenshot-desktop-pl.jpg" width="100%" alt="Latata.Hub na Pulpicie macOS" />
</p>

<p align="center">
  <em>Latata.Hub działający natywnie na pulpicie macOS obok widgetów systemowych.</em>
</p>

<p align="center">
  <img src="assets/screenshot-pl.png" width="48%" alt="Interfejs w języku polskim" />
  &nbsp;
  <img src="assets/screenshot-en.png" width="48%" alt="Interfejs w języku angielskim" />
</p>

<p align="center">
  <em>Pełna dwujęzyczność: wersja polska (z lewej) i angielska (z prawej) przełączana 1 kliknięciem w nagłówku.</em>
</p>

---

## 📦 Pobieranie i Szybka Instalacja

Gotowa, skompilowana aplikacja dla **Apple Silicon (macOS 12 Monterey lub nowszy, M1/M2/M3/M4)** jest dostępna w sekcji GitHub Releases:

[![Pobierz Latata.Hub](https://img.shields.io/badge/Pobierz-Latata.Hub_v1.6.0_(arm64)-0284c7?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/wojtaczu/Latata-Hub/releases/latest/download/Latata.Hub-macos-arm64.zip)

1. Pobierz plik [`Latata.Hub-macos-arm64.zip`](https://github.com/wojtaczu/Latata-Hub/releases/latest/download/Latata.Hub-macos-arm64.zip).
2. Rozpakuj i przeciągnij `Latata.Hub.app` do folderu `/Applications` (Programy).
3. *(Tylko przy pierwszym uruchomieniu)* Ponieważ jest to niepodpisana komercyjnie aplikacja open-source, jeśli macOS Gatekeeper wyświetli ostrzeżenie, usuń flagę kwarantanny poleceniem w Terminalu:
   ```bash
   xattr -cr /Applications/Latata.Hub.app
   ```

---

## ⚡ Kluczowe Osiągi

- **Zużycie RAM**: **~35 MB** całkowitego narzutu pamięci (w porównaniu do 250–400 MB w typowych monitorach opartych na Electronie).
- **Obciążenie CPU w spoczynku**: **< 0.5%** na układach Apple Silicon z serii M.
- **Czas próbkowania telemetrii**: **~70 ms** na ciepło (celowane zapytania HID IORegistry, brak ciągłego mielenia dyskiem SSD w tle).
- **Rozmiar gotowej aplikacji**: **~4 MB** skompresowana, samodzielna aplikacja `.app`.

---

## ✨ Główne Możliwości

- **Pierścienie telemetryczne Apple**: Płynne, animowane pierścienie wskaźników obciążenia w czasie rzeczywistym dla procesora (CPU), pamięci RAM, grafiki (GPU) oraz siły sygnału Wi-Fi.
- **Żywe alerty `LIVE`, historia incydentów 24h i ostrzeżenia w pasku menu**: Alerty temperatury, RAM, baterii i sieci z histerezą, czasem trwania, wartością szczytową, dziennym `Max dziś`, klikalnym winowajcą (filtruje proces w 1 klik), auto-rozwiązywaniem, wyciszaniem epizodu oraz dynamiczną ikoną `⚠` w menu bar.
- **Panel `⚙️ Ustawienia` i skróty klawiszowe (`⌘1–6`, `⌘F`, `Esc`, `R`)**: Uporządkowany panel z wyborem języka (`PL/EN`), tooltipów, autostartu, profilu alertów termicznych (`80°/85°/92°`), alertu ładowania `80%` oraz trybu paska menu (`CPU·RAM`, `CPU·°C`, `Ikona`).
- **Smart Cleaner z podglądem (`▾`) i uczciwe `Odśwież DNS`**: Bezpieczne czyszczenie cache aplikacji (podgląd top 5 katalogów w `~/Library/Caches` i `Application Support`), cache dev, logów, starych (>24h) plików temp, Kosza (z potwierdzeniem) oraz `Odśwież DNS` (`dscacheutil`).
- **Zaawansowana diagnostyka Sieci i Wi-Fi**: 3 tryby Speedtestu Cloudflare (`Szybki`, `Standard`, `15s Stress Test`) z pomiarem **Download + Upload**, historią z **kontekstem SSID/pasma i deltą `%`**, Ping i Jitter (`±ms`), standardem (`Wi-Fi 6`), RSSI/Szum/SNR, bramą, DNS i licznikiem sesji.
- **Top 10 Procesów, bezpieczny `Kill` i Inspektor portów**: Filtr wyszukiwania, natywne ikony, 2-etapowe potwierdzenie (`Tak?`) dla procesów systemowych/≥500 MB (plus `⌥ Option + klik`), skanowanie portów TCP na żądanie (`macmon --no-ports`), status Dockera i szybkie otwieranie w przeglądarce (`🌐`).
- **Bateria, obciążenie energii i adaptacyjne Bluetooth**: Diagnostyka baterii MacBooka, top 3 procesy obciążające energię oraz automatyczne zwijanie pustych slotów Bluetooth, gdy żadne akcesorium nie jest podłączone.
- **Skrót globalny (`⌘⇧L`) i pamięć stanu**: Zapamiętywanie pozycji okna i aktywnej zakładki oraz realny status świeżości danych `liveDot`.
- **Historia zmian**: Pełna lista zmian znajduje się w [CHANGELOG.md](CHANGELOG.md).
- **Interaktywny silnik podpowiedzi (Tooltipy)**: Pływające dymki informacyjne z ciemnego szkła z wygodnym przełącznikiem `[ 💡 ON / OFF ]` na pasku tytułowym.
- **Pełna dwujęzyczność**: Błyskawiczny przełącznik języka (`[ 🇬🇧 EN ]` / `[ 🇵🇱 PL ]`) z trwałym zapamiętywaniem preferencji użytkownika.
- **Zarządzanie oknem widgetu**:
  - **Zawsze na wierzchu (`Przypnij` / `Przypięto`)**: Przypnij widget nad wszystkimi oknami lub trzymaj go na standardowej warstwie biurka.
  - **Dopasowany / Pełny (`Rozwiń` / `Zwiń`)**: Przełączaj między kompaktowym widokiem (356×548) a pełną kolumną (356×760).
  - **Tryb Caffeinate (`☕`)**: Zablokuj usypianie Maca z automatycznym wygaszaniem procesu po zamknięciu aplikacji (`caffeinate -w <PID>`).
- **Prywatność i bezpieczeństwo (TCC Compliant)**: Pełna ochrona prywatności – aplikacja nie przeszukuje prywatnych folderów użytkownika (`Biurko`, `Dokumenty`, `Zdjęcia`).

---

## 🏗 Architektura Projektu

```
                    ┌────────────────────────┐
                    │      Interfejs UI      │
                    │   (HTML5, CSS, JS)     │
                    └───────────┬────────────┘
                                │ JSON RPC (WebKit messageHandlers)
                    ┌───────────▼────────────┐
                    │     Silnik txiki.js    │
                    │  (QuickJS + libuv)     │
                    └───────────┬────────────┘
                                │ Strumień JSON przez stdout (libuv spawn)
                    ┌───────────▼────────────┐
                    │  Moduł pomocniczy Obj-C│
                    │ (libproc, IOKit, WLAN) │
                    └────────────────────────┘
```

1. **Frontend**: Czysty HTML5, nowoczesny CSS3 (efekt szklanego rozmycia macOS vibrancy hud, płynne animacje SVG) oraz JavaScript bez ciężkich frameworków.
2. **Backend**: `src/backend/main.js` działający na `txiki.js`, zarządzający agregacją danych telemetrycznych, alertami i menu w pasku menu macOS (Tray).
3. **Moduł natywny (`macmon`)**: Plik wykonywalny w Objective-C skompilowany z Cocoa, IOKit i CoreWLAN, pobierający parametry bezpośrednio z jądra macOS.

---

## 🚀 Uruchomienie i Rozwój

### Wymagania wstępne

- macOS 12 Monterey lub nowszy na procesorach Apple Silicon (M1/M2/M3/M4).
- Zainstalowane narzędzie [TinyJS CLI](https://tinyjs.app) (wersja >= 0.70.3):
  ```bash
  curl -fsSL https://tinyjs.app/install | bash
  ```
- Narzędzia wiersza poleceń macOS (`xcode-select --install`).

### Uruchomienie w trybie deweloperskim

```bash
git clone https://github.com/wojtaczu/Latata-Hub.git
cd Latata-Hub
tinyjs dev
```

### Uruchamianie testów E2E

Latata.Hub posiada pełen pakiet automatycznych testów weryfikujących poprawność backendu i interfejsu WebKit:

```bash
# Testy warstwy backendowej i natywnej w terminalu
./test/run-e2e.sh

# Testy interfejsu UI na żywo w oknie WebKit (animacje i symulacje kliknięć)
./test/run-e2e.sh --ui
```

### Budowanie gotowej aplikacji (`.app`)

Aby utworzyć gotowy plik aplikacji dla macOS:
```bash
tinyjs build
```
Skompilowana aplikacja zostanie wygenerowana w katalogu `dist/Latata.Hub.app`.

### Kompilacja modułu pomocniczego `macmon`

W przypadku edycji pliku `src/native/macmon.m`, rekompilację wykonasz poleceniem:
```bash
npm run build:native
```

---

## 🛡 Prywatność i Bezpieczeństwo

Latata.Hub respektuje mechanizmy bezpieczeństwa macOS TCC:
- **Zero telemetrii i śledzenia**: Brak analityki, modułów śledzących i zewnętrznych połączeń reklamowych.
- **Ruch sieciowy**: Jedyne połączenia wychodzące to bezpieczne odpytanie DNS/ping do Cloudflare `1.1.1.1` oraz test prędkości uruchamiany wyłącznie na żądanie użytkownika.
- **Bezpieczne pobieranie ikon**: Ikony aplikacji pobierane są wyłącznie ze znormalizowanych ścieżek `/Applications/` i `/System/`.
- **Bezpieczny Smart Cleaner**: Czyści wyłącznie bezpieczne katalogi tymczasowe w folderze użytkownika (`~/Library/Caches`, logi użytkownika, Kosz). Pliki systemowe (`com.apple.*`) i pliki innych aktywnych apek są nienaruszane. Działa bez uprawnień roota (`sudo`).

---

## 💡 Rozwiązywanie problemów (macOS Gatekeeper)

Ponieważ Latata.Hub to projekt open-source udostępniany bez płatnego certyfikatu Apple Developer, macOS Gatekeeper może wyświetlić ostrzeżenie o nieznanym deweloperze przy pierwszym uruchomieniu pobranej aplikacji.

Aby uruchomić aplikację:
- **Sposób 1**: Kliknij na `Latata.Hub.app` prawym przyciskiem myszy w Finderze i wybierz **Otwórz**, a następnie kliknij **Otwórz** w oknie dialogowym.
- **Sposób 2**: W Terminalu usuń atrybut kwarantanny:
  ```bash
  xattr -cr /Applications/Latata.Hub.app
  ```

---

## 📄 Licencja

Projekt jest udostępniany na zasadach licencji MIT — szczegóły w pliku [LICENSE](LICENSE).
