# TSM Endpoint in TSM 1.1.0

Endpoint is disabled by default. It runs locally on Windows alongside TSM. Administrators open **Endpoint** in their existing TSM session. Android connects to a separate HTTPS listener.

## Server setup

1. Obtain a TLS PFX for the Endpoint listener with one private key and its certificate chain. The server certificate must include the exact DNS name or IP address used by the phone as a SAN and support TLS server authentication. Use a dedicated TLS key. For a private PKI, keep the root private key offline and transfer only the public root certificate to the phone through a trusted channel.
2. Create a keys directory outside the project and TSM data directory. Restrict its Windows ACL and the TLS PFX ACL to the TSM service account and trusted local administrators. Use a different directory per installation. The TSM account needs a loaded Windows user profile for DPAPI.
3. With TSM stopped, add this property to the existing `config.json`. Set `address` to the server's actual LAN IP when connecting from a phone. Keep a distinct port from the TSM browser and CRL listeners. Limit the firewall rule for that TCP port to the intended management subnet.

```json
"endpoint": { "enabled": true, "address": "127.0.0.1", "port": 9443 }
```

4. In the shell or service environment that launches TSM, set these values. If the PFX has a password, provide it through the service environment as `TSM_ENDPOINT_TLS_PASSWORD`. Keep it out of scripts, logs, configuration files and shell history.

```powershell
$env:TSM_ENDPOINT_KEYS = 'C:\TSM-Endpoint\keys'
$env:TSM_ENDPOINT_TLS_PFX = 'C:\TSM-Endpoint\endpoint-tls.pfx'
$env:TSM_ENDPOINT_TLS_ROOT = 'C:\TSM-Endpoint\tls-root.cer'
node start.mjs
```

Use the normal build command for your TSM variant before starting it. The first launch initializes the device issuer, command-signing key and storage key. Changing the Endpoint settings or renewing its server TLS PFX requires a TSM restart. Set `enabled` to `false` and restart to remove the Endpoint listener and panel. Existing device policy persists until withdrawn or locally removed.

## Policy management

The Endpoint panel has Device Information, Policies and Administrative Operations views. Detailed inventory is fetched after enrollment or a manual request, cached on TSM, and exported as JSON. It reports availability, source API and access reason, without user content, IP/MAC addresses, SSIDs, credentials or private keys. Lightweight inventory is sent only when its hash changes. Policy controls retain the Security, Applications, Network, Certificates, System, Restrictions and Users categories. The panel supports typed batch preview/application, validated JSON import/export, local policy profiles, search, state details and reapplying a previously applied value. Unsupported controls are disabled. The Users category lists only users managed by this Device Owner. Removing a user erases that user's data; switching users requires the Android system logout control, which remains available for a return to the primary user.

Android **T4r4L Endpoint Manager 1.0.0** is versionCode 12. Its local console can export a device inventory JSON file. Local policy controls are available only in standalone mode; enrolled policy state remains controlled by TSM. The local language toggle defaults to English and supports Polish.

Policy changes are signed, time limited, and replay protected. The API matrix lists the exposed Device Owner policy controls, method gates, and exclusions. Platform and OEM limitations can still reject an operation, which is reported as an error. Factory reset requires a confirmation dialog and typing `RESET`. Removing a device requires a confirmation dialog and typing `REMOVE`; it revokes its active and pending client certificates, cancels pending commands, removes active inventory, and retains audit history. Do not test factory reset or user removal on a production device.

## Enrollment and operation

1. In TSM, sign in as Admin, open **Endpoint**, and create an enrollment token. Transfer the token privately to the intended device operator within ten minutes.
2. In Android **TSM Endpoint → Zarejestruj w TSM**, enter the HTTPS address including the Endpoint port, select the trusted TLS Root CA file (PEM or DER), and enter the token. Verify the root fingerprint through a separate trusted channel before enrollment. An IP address must appear as an IP SAN. Keep both clocks accurate.
3. Refresh the panel and confirm inventory and Device Owner. The phone attempts a background sync about every 15 minutes under Android job scheduling. Android may defer jobs. The app also offers manual synchronization.
4. Queue policy changes while the device is connected and confirm their reported state. For decommissioning, remove the device from the Endpoint panel. On the device, **Przejdź do trybu samodzielnego** withdraws the Endpoint screen-capture policy locally and deletes the enrollment.

Device certificates last 30 days. Android attempts renewal during the last seven days. The service accepts the prior certificate until the new one is actually used or the prior certificate expires. An expired or revoked device requires a new enrollment. If the enrollment response is lost after the token was consumed, revoke the incomplete device record and generate a new token.

The device issuer is valid for five years. Schedule re-enrollment before changing it, the command signer, or the trusted HTTPS root. Preserve the live issuer, signer and storage key together with the encrypted state and DPAPI account recovery material. Restoring an older state can restore revoked identities or pending commands. Reconcile revocations and queues before reopening access.

See [API](ENDPOINT-API.md) and [threat model](ENDPOINT-THREAT-MODEL.md).

See the [Android Device Owner API coverage matrix](ENDPOINT-ANDROID-API-MATRIX.md) for per-policy API floors and test status.


## Local verification

From the repository root, run the Windows integration fixture with `dotnet run --project tests/Endpoint.Verification/Verify.csproj`. It uses loopback ports 19443 and 19444, an isolated temporary directory and generated test certificates. Use the existing .NET 10 SDK. The fixture requires no TSM installation data or connected phone.
