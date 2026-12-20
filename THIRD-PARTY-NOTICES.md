# Third-party notices

TSM 1.1.0 uses the following restored NuGet packages. License identifiers below were read from the resolved package `.nuspec` metadata.

The web application also bundles OpenPGP.js 6.3.3 under LGPL-3.0-or-later with the project's additional permissions, and the Microsoft SignalR JavaScript client under MIT. Their license texts ship in `wwwroot/OpenPGP-LICENSE.txt` and `wwwroot/SignalR-LICENSE.txt`; source is available from the [OpenPGP.js project](https://github.com/openpgpjs/openpgpjs) and [ASP.NET Core SignalR project](https://github.com/dotnet/aspnetcore).

| Package | Version | License |
| --- | ---: | --- |
| Fido2 | 4.3.3 | MIT |
| Fido2.Models | 4.3.3 | MIT |
| NSec.Cryptography | 26.4.0 | MIT |
| libsodium | 1.0.22 | ISC |
| Microsoft.Data.Sqlite | 10.0.16 | MIT |
| Microsoft.Data.Sqlite.Core | 10.0.16 | MIT |
| SQLitePCLRaw.bundle_e_sqlite3 | 2.1.14 | Apache-2.0 |
| SQLitePCLRaw.core | 2.1.14 | Apache-2.0 |
| SQLitePCLRaw.lib.e_sqlite3 | 2.1.14 | Apache-2.0 |
| SQLitePCLRaw.provider.e_sqlite3 | 2.1.14 | Apache-2.0 |
| Microsoft.Bcl.Memory | 9.0.14 | MIT |
| Microsoft.Bcl.TimeProvider | 8.0.1 | MIT |
| Microsoft.IdentityModel.Abstractions | 8.2.0 | MIT |
| Microsoft.IdentityModel.JsonWebTokens | 8.2.0 | MIT |
| Microsoft.IdentityModel.Logging | 8.2.0 | MIT |
| Microsoft.IdentityModel.Tokens | 8.2.0 | MIT |
| System.CodeDom | 10.0.0 | MIT |
| System.Management | 10.0.0 | MIT |
| System.Security.Cryptography.ProtectedData | 10.0.5 | MIT |

The SQLite amalgamation included through SQLitePCLRaw is dedicated to the public domain by its authors; see [SQLite Copyright](https://www.sqlite.org/copyright.html). Package notices and license texts are also present in the corresponding NuGet packages. The .NET runtime is installed separately and is not copied into the source repository.
