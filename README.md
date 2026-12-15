# T4r4L Secure Messenger (TSM)

TSM to komunikator do samodzielnego uruchomienia na Windows. Szyfruje rozmowy i pliki po stronie klienta za pomocą OpenPGP. Obsługuje rozmowy prywatne, grupowe i globalne, logowanie plikiem klucza i PIN-em oraz opcjonalne WebAuthn. Wersja **0.2.4-alpha** jest przeznaczona do testów i wymaga własnego wdrożenia. Projekt nie przeszedł niezależnego audytu bezpieczeństwa.

## Wymagania

- Windows, PowerShell oraz konto Windows, na którym będzie działał serwer. Używaj tego samego konta do inicjalizacji i kolejnych uruchomień.
- [.NET 10 SDK dla Windows](https://dotnet.microsoft.com/en-us/download/dotnet/10.0) oraz [Node.js 24](https://nodejs.org/en/download). Po instalacji otwórz nowy PowerShell, aby odświeżyć `PATH`.
- Aktualna przeglądarka z obsługą Web Crypto i WebAuthn.
- Wolne porty TCP **8443** dla HTTPS i **8081** dla listy unieważnień certyfikatów (CRL).

## Instalacja na jednym komputerze

### 1. Pobierz i skompiluj TSM

Pobierz [ZIP z repozytorium](https://github.com/teralubo/TSM/archive/refs/heads/main.zip), rozpakuj go do stałego katalogu i otwórz w nim PowerShell. Jeśli korzystasz z Git, możesz użyć poniższych poleceń.

```powershell
git clone https://github.com/teralubo/TSM.git
Set-Location TSM
```

Sprawdź narzędzia i zbuduj projekt w domyślnej konfiguracji Debug. Skrypty startowe szukają kompilacji w `bin/Debug/net10.0`.

```powershell
dotnet --version
node --version
dotnet build
```

Dla wdrożenia na kilku komputerach wybierz konfigurację [LAN](#instalacja-w-sieci-lan) przed wykonaniem następnych kroków.

### 2. Utwórz administratora, PIN i główny CA

```powershell
node admin.mjs init
.\tsm.cmd pin Admin
.\tsm.cmd ca
```

- Pierwsze polecenie tworzy konto `Admin` oraz jego prywatny plik `data/Admin-v1.tsmkey`. Zabezpiecz plik i zrób jego prywatną kopię.
- Wpisz dwukrotnie swój PIN złożony z 6–12 cyfr. Konsola ukrywa wpisywane cyfry.
- Polecenie `ca` generuje publiczny `TSM-Root.cer` oraz prywatny klucz CA w `.offline/TSM-Root.pfx`. Udostępniaj klientom wyłącznie publiczny plik `.cer`.

Te trzy polecenia służą do inicjalizacji nowej instalacji. Po restarcie używaj istniejących danych.

### 3. Wystaw certyfikat serwera

Otwórz **drugi** PowerShell w tym samym katalogu i uruchom tymczasowy serwer list unieważnień. Zostaw go włączonego na czas wystawiania certyfikatu.

```powershell
node crl.mjs
```

W pierwszym PowerShell wykonaj:

```powershell
.\tsm.cmd delegate
```

Polecenie tworzy pośredni CA, podpisane CRL i certyfikat HTTPS. Gdy zakończy się powodzeniem, wróć do drugiego terminala i zatrzymaj `node crl.mjs` przez **Ctrl+C**. Główny proces TSM sam przejmie port CRL przy uruchomieniu.

### 4. Uruchom serwer i sprawdź HTTPS

```powershell
node start.mjs
```

Zostaw ten terminal otwarty. W drugim terminalu, w katalogu TSM, sprawdź działanie serwera:

```powershell
certutil.exe -encode TSM-Root.cer TSM-Root.pem
curl.exe --fail --cacert .\TSM-Root.pem https://localhost:8443/ -o NUL -w 'HTTP %{http_code}\n'
curl.exe --fail http://127.0.0.1:8081/crl/root.crl -o NUL -w 'CRL %{http_code}\n'
```

Obie odpowiedzi powinny mieć status `200`. Jeżeli plik `TSM-Root.pem` już istnieje i odpowiada temu samemu CA, pomiń polecenie `certutil.exe`.

### 5. Zaufaj własnemu CA i zaloguj się

Na komputerze, który ma korzystać z TSM, zweryfikuj odcisk SHA-256 otrzymanego pliku `TSM-Root.cer` z zaufaną kopią u operatora instalacji. Dodaj tylko ten publiczny certyfikat do magazynu **Zaufane główne urzędy certyfikacji** bieżącego użytkownika. Dokumentacja importu opisuje również interfejs PowerShell. [Microsoft Learn — Import-Certificate](https://learn.microsoft.com/en-us/powershell/module/pki/import-certificate)

```powershell
Get-FileHash .\TSM-Root.cer -Algorithm SHA256
Import-Certificate -FilePath .\TSM-Root.cer -CertStoreLocation Cert:\CurrentUser\Root
```

Jeżeli przeglądarka korzysta z osobnego magazynu zaufania, sprawdź w niej dostępność tego samego CA. Otwórz [https://localhost:8443](https://localhost:8443), wybierz **Importuj klucz**, wskaż `data/Admin-v1.tsmkey` i wpisz PIN.

W panelu **Admin** możesz utworzyć kolejnego użytkownika i pobrać jego indywidualny plik `.tsmkey`. Przekaż go bezpiecznie, osobnym kanałem niż tymczasowy PIN. Przy pierwszym logowaniu użytkownik wybiera własny PIN.

## Kolejne uruchomienia i aktualizacje

- Zatrzymaj serwer przez **Ctrl+C** w terminalu, w którym działa `node start.mjs`.
- Po ponownym uruchomieniu Windows otwórz PowerShell w katalogu TSM i wykonaj `node start.mjs`. Ta instrukcja uruchamia serwer ręcznie.
- Przed aktualizacją zatrzymaj serwer i wykonaj kopię `data/`, `config.json` oraz publicznego CA. Zabezpiecz prywatne pliki użytkowników i przechowuj prywatny klucz Root CA oddzielnie, offline.
- Zaktualizuj kod, uruchom `dotnet build`, a potem `node start.mjs`. Zachowaj istniejące dane i certyfikaty. Pośredni CA zabezpiecza DPAPI, więc przy migracji na inne konto Windows może być potrzebne ponowne wystawienie certyfikatów.

## Instalacja w sieci LAN

Domyślna konfiguracja korzysta z localhost. W LAN użyj stałego prywatnego adresu IPv4 serwera i nazwy DNS dostępnej z urządzeń klienckich. Ustaw `config.json` **przed** tworzeniem CA i certyfikatów. Przykład dla serwera pod adresem `192.168.50.10` i podsieci `192.168.50.0/24`:

```json
{
  "port": 8443,
  "mode": "LAN",
  "ip": "192.168.50.10",
  "dns": "tsm.home.arpa",
  "rp": "tsm.home.arpa",
  "allowedOrigins": ["https://tsm.home.arpa:8443"],
  "maxMB": 25,
  "quotaMB": 1024
}
```

1. Zastąp przykładowy adres i nazwę własnymi. Skonfiguruj lokalny rekord DNS lub wpis `hosts` na każdym kliencie.
2. Zezwól w zaporze na ruch przychodzący TCP 8443 i 8081 wyłącznie na adres serwera i z wybranej podsieci /24. Port 8081 udostępnia podpisane listy CRL klientom przed zestawieniem HTTPS. Pozostaw porty bez przekierowania z Internetu.
3. Wykonaj kroki instalacji i zainstaluj zweryfikowany publiczny CA na każdym urządzeniu. W przykładzie do logowania służy `https://tsm.home.arpa:8443`, a do sprawdzenia CRL `http://192.168.50.10:8081/crl/root.crl`.
4. Przez HTTPS i WebAuthn korzystaj z ustalonej nazwy. `rp` zawiera samą nazwę hosta, a `allowedOrigins` pełny adres z `https://` i portem. Smartfon lub drugi komputer używa adresu LAN, ponieważ jego adres `localhost` wskazuje na niego samego.

Wystawione certyfikaty zawierają nazwy DNS i adresy publikacji CRL. Zmianę adresu serwera lub domeny zaplanuj przed rejestracją WebAuthn. Istniejące poświadczenia są związane z RP ID i po jego zmianie wymagają ponownej rejestracji.

## WebAuthn i obsługa certyfikatów

- Po zalogowaniu otwórz ustawienia bezpieczeństwa konta i wybierz **Dodaj klucz lub passkey**. Wróć do logowania, podaj klucz TSM i PIN oraz wykonaj polecenia przeglądarki. Po rejestracji zaloguj się ponownie i potwierdź dostęp przez FIDO2. Dla kont z FIDO2 serwer sprawdza PIN po poprawnym podpisie WebAuthn.
- Po utracie poświadczenia operator może unieważnić WebAuthn komendą `.\tsm.cmd webauthn reset Admin`. Użyj lokalnej konsoli z uprawnieniami administratora Windows, na tym samym koncie co działający TSM. Potwierdź wpisując `RESET Admin`. Operacja kończy sesje i wymaga ponownej rejestracji z oryginalnym kluczem TSM oraz PIN-em.
- TSM odnawia certyfikat TLS oraz CRL pośredniego CA. Status list sprawdzisz przez `.\tsm.cmd crl-check` oraz w `data/crl-status.json`.
- Odnowienie głównej listy wymaga prywatnego klucza Root CA. W odłączonym środowisku podpisującym użyj `.\tsm.cmd crl-root` z istniejącą `data/crl/root.crl` i kluczem CA, a następnie przenieś na serwer wyłącznie nową podpisaną listę.

## Rozwiązywanie problemów

| Objaw | Co sprawdzić |
| --- | --- |
| PowerShell nie widzi `dotnet` albo `node` | Otwórz nowy terminal i sprawdź wersje. Do kompilacji potrzebujesz SDK .NET 10. |
| Brak pliku `TSM.dll` | Wykonaj `dotnet build` w katalogu z `TSM.csproj`. |
| `EADDRINUSE` na porcie 8081 | Zatrzymaj tymczasowy proces `node crl.mjs` przed `node start.mjs`. Sprawdź zajęte porty poleceniem `Get-NetTCPConnection -LocalPort 8081,8443 -State Listen`. |
| Brak odpowiedzi pod adresem HTTPS | Sprawdź konsolę `node start.mjs`, port i zgodność adresu z `config.json`. W LAN sprawdź DNS i reguły zapory. |
| Ostrzeżenie o certyfikacie lub błąd unieważnienia | Sprawdź odcisk CA, zaufanie przeglądarki, zgodność nazwy i dostępność punktu CRL z urządzenia klienckiego. |
| WebAuthn odrzuca rejestrację | Otwórz stronę przez nazwę zgodną z RP ID i portem z `allowedOrigins`. Sprawdź zaufanie HTTPS w przeglądarce oraz `data/webauthn.log`. |

## Licencja

TSM jest udostępniany na warunkach [MIT](LICENSE). Informacje licencyjne bibliotek OpenPGP.js i SignalR znajdują się w [wwwroot](wwwroot).
