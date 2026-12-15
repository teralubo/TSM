# T4r4L Secure Messenger (TSM)

TSM to komunikator tekstowy i plikowy z szyfrowaniem po stronie klienta. Pakiet zawiera kod i biblioteki przeglądarkowe. Każda instalacja generuje własny klucz administratora, urząd certyfikacji i certyfikat serwera.

## Wersja 0.2.4-alpha

- Rozmowy prywatne, grupowe i globalne z szyfrowaniem OpenPGP, także dla plików.
- Logowanie plikiem klucza i PIN-em, z opcjonalnym WebAuthn. Dla kont z FIDO2 PIN jest weryfikowany po poprawnym potwierdzeniu WebAuthn.
- HTTPS z własnym CA, listy unieważnień i automatyczne odnawianie certyfikatu serwera.

To wersja alpha przeznaczona do testów i samodzielnego wdrożenia na Windows. Projekt nie przeszedł niezależnego audytu bezpieczeństwa.

## Pierwsze uruchomienie na Windows

Wymagania to .NET 10 SDK, Node.js 24 i PowerShell. Uruchom polecenia w rozpakowanym katalogu.

1. Wykonaj `dotnet build`, następnie `node admin.mjs init`.
2. Uruchom `.\tsm.cmd pin Admin` i dwukrotnie podaj własny PIN.
3. Uruchom `.\tsm.cmd ca`. Publiczny certyfikat urzędu powstanie w `TSM-Root.cer`, a jego klucz prywatny w chronionym katalogu `.offline`.
4. W osobnym terminalu uruchom `node crl.mjs`, a w pierwszym wykonaj `.\tsm.cmd delegate`. Po powodzeniu zatrzymaj terminal z `node crl.mjs` przez Ctrl+C.
5. Uruchom `node start.mjs`. Proces uruchamia HTTPS i publikację CRL. Certyfikat można zweryfikować poleceniem `certutil.exe -encode TSM-Root.cer TSM-Root.pem` i następnie `curl.exe --cacert .\TSM-Root.pem https://localhost:8443/` lub po dodaniu własnego publicznego CA do magazynu zaufania.
6. Otwórz https://localhost:8443 i zaloguj się plikiem `data/Admin-v1.tsmkey` oraz swoim PIN-em. Do WebAuthn używaj adresu z hostem `localhost`.

## Wdrożenie

Domyślna konfiguracja ogranicza dostęp do komputera z serwerem. Aby użyć LAN, skonfiguruj przed inicjalizacją `mode` na `LAN`, `ip` na prywatny IPv4 serwera w wybranej podsieci /24, `dns` i `rp` na własną nazwę DNS oraz `allowedOrigins` na tablicę z dokładnym adresem HTTPS z portem. Klient musi rozwiązywać nazwę DNS na serwer. Ogranicz dostęp do portów HTTPS i CRL TCP 8081 do swojej podsieci. Adres CRL trafia do certyfikatów podczas wystawiania.

Przechowuj klucz CA offline po wydaniu certyfikatów. Serwer automatycznie odnawia certyfikat TLS i listę unieważnień pośredniego CA. Listę głównego CA odnowisz offline komendą `.\tsm.cmd crl-root` z bieżącą listą i kluczem głównym. Zapisuj kopie bazy, poświadczeń i stanu PKI poza katalogiem udostępnianym publicznie.

## Licencja

TSM jest udostępniany na warunkach [licencji MIT](LICENSE). Informacje licencyjne bibliotek OpenPGP.js i SignalR znajdują się w katalogu [wwwroot](wwwroot).
