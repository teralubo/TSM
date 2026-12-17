# Code signing policy

## Status

TSM's application to the SignPath Foundation is planned and pending acceptance. SignPath integration, API access, and signing credentials are not configured. SignPath does not currently provide code signing for TSM, and TSM release artifacts are unsigned. This policy does not claim certification or approval.

If the project is accepted and signing is enabled, release pages will include the attribution “Free code signing provided by SignPath.io, certificate by SignPath Foundation.” That attribution is conditional and does not describe the current service status.

## Project roles

The project owner is **teralubo**, who acts as:

- **Author:** authorized to make and submit changes to the TSM repository.
- **Reviewer:** reviews changes proposed by external contributors before they are merged, with particular attention to source code, build scripts, workflow configuration, and release metadata.
- **Release approver:** manually reviews and approves every future signing request. Signing is never approved automatically by the build workflow.

The project owner **teralubo** must use multi-factor authentication (MFA) for GitHub/source repository access and any future SignPath account used in the signing process. MFA must be enabled before signing is configured or requested.

## Verifiable build and release process

The public source of truth is [`teralubo/TSM`](https://github.com/teralubo/TSM). The [`build.yml` workflow](https://github.com/teralubo/TSM/blob/main/.github/workflows/build.yml) uses a GitHub-hosted Windows runner and pinned GitHub Actions. It installs the .NET 10 SDK, restores dependencies, builds the Release configuration, and runs test projects when present.

The workflow packages an explicit allowlist of TSM source, web assets, documentation, and the TSM build output. It refuses to package a non-localhost `config.json`, generates a SHA-256 checksum, and uploads the package as a workflow artifact. A version tag builds the same package and publishes it with the checksum as a GitHub Release asset. The source commit, workflow run, package, and checksum can be inspected independently.

If SignPath accepts the project, signing will be inserted between package creation and release publication. The owner will manually approve each request and verify that the signed TSM binaries correspond to the reviewed source and version before publishing.

## Signing scope and binary metadata

Only binaries built from TSM-owned source code may be submitted for signing. Third-party components, including OpenPGP.js and SignalR, are distributed as upstream components and will not be signed with a TSM or SignPath certificate.

TSM binaries must use the product name **T4r4L Secure Messenger (TSM)** and a product version matching the application release. For version 1.0.0, the required `ProductName` is `T4r4L Secure Messenger (TSM)` and `ProductVersion` is `1.0.0`. These values must be checked again for each version before any signing request.

## Privacy

See the [Privacy Policy](PRIVACY.md) for information about data handled by TSM instances.
