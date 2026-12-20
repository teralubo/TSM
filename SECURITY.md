# Security

TSM 1.1.0 is a stable self-hosted Windows release. The instance operator controls the server, data directory, accounts, certificates, backups, and access policy. Protect the Windows account running TSM and restrict access to the host and its network ports.

## Security model and limitations

- Messages and attachments are encrypted and signed in the browser with OpenPGP. The server stores ciphertext and delivery metadata. It cannot verify that a modified client encrypted content correctly. The server serves the application JavaScript, so a malicious or compromised server could replace it and capture keys, PINs, or plaintext.
- A `.tsmkey` file contains private key material and is not encrypted. Keep it private and deliver it separately from the account PIN. The first administrator key is written under `data/` during initialization; protect or securely remove that copy after delivery if it is no longer needed.
- The server stores PIN hashes, not plaintext PINs. For accounts with a registered WebAuthn credential, PIN verification follows WebAuthn signature verification. PINs are not E2EE keys.
- WebAuthn private credentials remain with the authenticator or passkey provider; TSM stores public credential data and identifiers. Synchronized passkeys are accepted, and TSM does not attest a specific authenticator model.
- The TLS Root CA private key is sensitive. Keep it offline and distribute only `TSM-Root.cer`. Installing a private CA grants trust to certificates it issues.
- TSM does not provide forward secrecy, and a stolen private `.tsmkey` may expose retained ciphertext. Key rotation does not re-encrypt old messages.
- Delivery and read receipts are client-reported statuses; a read receipt does not prove that a person read a message.

## Deployment guidance

The default configuration listens on localhost. LAN deployments should use a trusted private network, restrict inbound TCP 8443 (HTTPS) and 8081 (read-only CRL service) to intended clients, and avoid Internet port forwarding. Use the same DNS host and port configured for the WebAuthn RP ID and HTTPS origin. Clients must verify the CA fingerprint through a trusted channel before installing `TSM-Root.cer`.

Protect `data/`, `.offline/`, `config.json`, downloaded `.tsmkey` files, and backups with Windows ACLs and appropriate offline storage. DPAPI-protected intermediate keys are tied to the Windows account that created them. Stop the service before updates and restores. See [README.md](README.md) for setup, recovery, TLS renewal, and CRL procedures.

TSM records administrative actions in `data/audit.log` and WebAuthn diagnostics in `data/webauthn.log`. The WebAuthn log rotates at 2 MiB to one previous file. Audit and backup retention are controlled by the instance operator.

## Reporting a suspected vulnerability

Do not post secrets, private keys, live account data, or detailed exploit steps in a public issue. Contact the project maintainers through the repository's available private reporting route, if enabled, or coordinate through a private channel provided by the maintainers.

## Endpoint 0.2.0-alpha

Endpoint has a separate HTTPS listener, device issuer and command signer. Administrative operations use the existing TSM session, Admin role and origin checks. See the [security boundaries and limitations](ENDPOINT-THREAT-MODEL.md), [key management and enrollment](ENDPOINT.md), and [API security contract](ENDPOINT-API.md).
