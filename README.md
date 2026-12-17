# T4r4L Secure Messenger (TSM)

[![Build](https://github.com/teralubo/TSM/actions/workflows/build.yml/badge.svg?branch=main)](https://github.com/teralubo/TSM/actions/workflows/build.yml)

TSM is a self-hosted Windows messenger with client-side OpenPGP encryption for private, group, and global conversations, plus encrypted file attachments. Accounts use a downloadable `.tsmkey` file and a PIN. Administrators can optionally require WebAuthn, including security keys and passkeys.

Version **0.2.4-alpha** is experimental software intended for evaluation and self-hosted deployments.

GitHub Actions builds a Windows distribution package for pushes to `main`, pull requests, version tags, and manual runs. Version tags also publish a GitHub Release with the package and its SHA-256 checksum.

## Requirements

- Windows and PowerShell, using the same Windows account to initialize and run the server.
- [.NET 10 SDK](https://dotnet.microsoft.com/en-us/download/dotnet/10.0) and [Node.js 24](https://nodejs.org/en/download).
- A current browser with Web Crypto and WebAuthn support.
- TCP ports **8443** (HTTPS) and **8081** (certificate revocation lists, CRLs). Keep both ports on trusted networks; do not forward them from the Internet.

## Localhost installation

The included `config.json` uses `https://localhost:8443`, English, and local-only listening. Keep this configuration for a single-computer evaluation.

### 1. Download and build

Download and extract the [repository ZIP](https://github.com/teralubo/TSM/archive/refs/heads/main.zip), or clone the repository:

```powershell
git clone https://github.com/teralubo/TSM.git
Set-Location TSM
dotnet --version
node --version
dotnet build
```

The launcher expects the Debug build at `bin/Debug/net10.0`.

### 2. Create the first account and local CA

```powershell
node admin.mjs init
.\tsm.cmd pin Admin
.\tsm.cmd ca
```

`admin.mjs init` creates the `Admin` account and the first key file at `data/Admin-v1.tsmkey`. Protect this file and deliver it securely to its owner. The `pin` command asks for a 6–12 digit PIN twice. The `ca` command creates the public certificate `TSM-Root.cer` and the private root CA key at `.offline/TSM-Root.pfx`. Distribute only the public certificate.

These commands initialize a new installation. Do not repeat them when starting an existing instance.

### 3. Issue the HTTPS certificate

Open a second PowerShell window in the project directory and temporarily start the local CRL service:

```powershell
node crl.mjs
```

In the first window, run:

```powershell
.\tsm.cmd delegate
```

When it completes, stop the temporary CRL process with **Ctrl+C**. `node start.mjs` starts the CRL service automatically during normal operation.

### 4. Start and verify the server

```powershell
node start.mjs
```

Keep this terminal open. From a second terminal, verify HTTPS and the CRL endpoint:

```powershell
certutil.exe -encode TSM-Root.cer TSM-Root.pem
curl.exe --fail --cacert .\TSM-Root.pem https://localhost:8443/ -o NUL -w 'HTTP %{http_code}\n'
curl.exe --fail http://127.0.0.1:8081/crl/root.crl -o NUL -w 'CRL %{http_code}\n'
```

Both requests should return `200`. If `TSM-Root.pem` already corresponds to the same CA, skip the `certutil.exe` command.

### 5. Trust the CA and sign in

Verify the SHA-256 fingerprint of `TSM-Root.cer` with the instance administrator through a trusted channel. Install only that verified public certificate in the current Windows user's **Trusted Root Certification Authorities** store. For example:

```powershell
Get-FileHash .\TSM-Root.cer -Algorithm SHA256
Import-Certificate -FilePath .\TSM-Root.cer -CertStoreLocation Cert:\CurrentUser\Root
```

Some browsers use a separate certificate store. Open [https://localhost:8443](https://localhost:8443), choose **Import key**, select `data/Admin-v1.tsmkey`, and enter the PIN.

An administrator can create accounts from the **Admin** panel. Each account receives an individual `.tsmkey` file. Deliver it separately from the temporary PIN. Users choose their own PIN at first sign-in.

## Language

English is the default for new installations. If `language` is missing or invalid in `config.json`, TSM uses English. An administrator can select **English** or **Polski** in the existing **Admin → LAN, TLS and WebAuthn** settings. The choice is global to the instance, saved in `config.json`, and applied to connected clients. It does not change message contents.

## LAN installation

Use LAN mode only on a trusted private network. Before creating the CA and certificates, edit `config.json` with the server's stable private IPv4 address and a DNS name reachable by clients. For example:

```json
{
  "port": 8443,
  "mode": "LAN",
  "ip": "192.168.50.10",
  "dns": "tsm.home.arpa",
  "rp": "tsm.home.arpa",
  "allowedOrigins": ["https://tsm.home.arpa:8443"],
  "maxMB": 25,
  "quotaMB": 1024,
  "language": "en"
}
```

Replace the example address and name with values for your network. Configure local DNS or a `hosts` entry on each client. Permit inbound TCP 8443 and 8081 only from the intended private subnet and to the TSM server. Port 8081 serves signed CRLs; it is not the messenger API. Do not expose either port to the public Internet.

For WebAuthn, open the exact DNS name configured as `rp`. `rp` is the host name only; `allowedOrigins` is the full HTTPS origin, including port. An IP address is not a valid WebAuthn RP ID. Changing the RP ID requires users to register their authenticators again. Listening-address changes require a server restart.

## Conversations, files, and account security

TSM encrypts and signs messages and attachments in the browser. Confirm each contact's displayed fingerprint through an independent channel before messaging. The server stores encrypted message data and metadata needed for delivery. It does not offer a plaintext message mode.

The default attachment limit is 25 MiB per file, with 1024 MiB of encrypted attachment data allowed in total. `maxMB` accepts values from 1 to 50. Changing these limits requires a restart. Attachments are downloaded with a `.download` suffix after client verification; check the file before changing its extension or opening it.

After signing in, use account settings to add a security key or passkey. For accounts with a registered WebAuthn credential, the server verifies the PIN only after successful WebAuthn verification. An administrator can require WebAuthn for one account or all accounts. A local Windows administrator can reset an account's WebAuthn registrations while TSM is running:

```powershell
.\tsm.cmd webauthn reset Admin
```

Run this in an interactive administrator console under the same Windows account as TSM, then confirm by typing `RESET Admin`. The reset revokes the account's TSM registrations and sessions; it does not remove credentials from a physical key or passkey manager. The owner must sign in again and register a credential.

## Updates and backups

Stop TSM with **Ctrl+C** in the `node start.mjs` terminal before an update or restore. Back up `data/`, `config.json`, and the public CA certificate. Protect user `.tsmkey` files and keep the private root CA key offline. Preserve the Windows account that protects DPAPI-encrypted issuer keys; moving them to another account may require issuing new certificates.

Update the source, run `dotnet build`, and start the server with `node start.mjs`. Keep existing data and certificates unless following a documented migration.

## Certificate renewal

TSM checks the server certificate at startup and periodically. It prepares a replacement before expiry, validates its chain and subject alternative names, and activates it for new connections. The previous working certificate remains in place if renewal fails. An administrator can request renewal in **Admin → LAN, TLS and WebAuthn**. The private root CA key is not needed for routine server-certificate renewal.

The intermediate CRL is checked automatically. To check status or re-sign the current intermediate CRL manually, run:

```powershell
./tsm.cmd crl-check
./tsm.cmd crl-issuer
```

Root CRL renewal requires the private root CA key in a separate, offline Windows signing environment. Use the latest `data/crl/root.crl`, run `./tsm.cmd crl-root` there, then transfer only the newly signed `root.crl` to the server and run `./tsm.cmd crl-check`.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| PowerShell cannot find `dotnet` or `node` | Open a new terminal and check the installed versions. The build requires the .NET 10 SDK. |
| `TSM.dll` is missing | Run `dotnet build` in the directory containing `TSM.csproj`. |
| `EADDRINUSE` on port 8081 | Stop the temporary `node crl.mjs` process before starting `node start.mjs`. |
| HTTPS does not respond | Check the `node start.mjs` terminal, port, and address in `config.json`. In LAN mode, check DNS and firewall rules. |
| Certificate or revocation warning | Verify the CA fingerprint, browser trust, host name, and client access to the CRL endpoint. |
| WebAuthn registration fails | Open the configured RP host and port, confirm HTTPS trust, and inspect `data/webauthn.log`. |

See [SECURITY.md](SECURITY.md) for deployment guidance and security limitations.

## Privacy and license

See the [Privacy Policy (PRIVACY.md)](PRIVACY.md) for what a self-hosted instance stores and how administrators control retention. TSM is distributed under the [MIT License](LICENSE). License notices for OpenPGP.js and SignalR are in `wwwroot/`.
