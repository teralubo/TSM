using System.Net;
using System.Net.Http.Json;
using System.Reflection;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;

if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException("Endpoint fixtures require Windows.");
var scratch = Path.Combine(Path.GetTempPath(), "tsm-endpoint-check-" + Guid.NewGuid());
Directory.CreateDirectory(Path.Combine(scratch, "data"));
Environment.SetEnvironmentVariable("TSM_ENDPOINT_KEYS", Path.Combine(scratch, "keys"));
var tlsFile = Path.Combine(scratch, "https.pfx");
Environment.SetEnvironmentVariable("TSM_ENDPOINT_TLS_PFX", tlsFile);
Environment.SetEnvironmentVariable("TSM_ENDPOINT_TLS_ROOT", Path.Combine(scratch, "https-root.cer"));
using var caKey = RSA.Create(2048);
var rootRequest = new CertificateRequest("CN=Endpoint Test HTTPS CA", caKey, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
rootRequest.CertificateExtensions.Add(new X509BasicConstraintsExtension(true, false, 0, true));
rootRequest.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.KeyCertSign, true));
using var root = rootRequest.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(10));
using var serverKey = RSA.Create(2048);
var req = new CertificateRequest("CN=localhost", serverKey, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
var san = new SubjectAlternativeNameBuilder();
san.AddDnsName("localhost"); san.AddIpAddress(IPAddress.Loopback);
req.CertificateExtensions.Add(san.Build());
req.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection { new("1.3.6.1.5.5.7.3.1") }, true));
using var unsigned = req.Create(root, DateTimeOffset.UtcNow.AddHours(-1), DateTimeOffset.UtcNow.AddDays(2), RandomNumberGenerator.GetBytes(16));
using var server = unsigned.CopyWithPrivateKey(serverKey);
File.WriteAllBytes(tlsFile, new X509Certificate2Collection(new[] {server, X509CertificateLoader.LoadCertificate(root.RawData)}).Export(X509ContentType.Pkcs12)!);
File.WriteAllBytes(Path.Combine(scratch, "https-root.cer"), root.RawData);
var options = new EndpointOptions(true, "127.0.0.1", 19443);
Directory.CreateDirectory(Path.Combine(scratch, "keys"));
Endpoint.ValidateConfiguration(options, Path.Combine(scratch, "data"));
Check(true, "TLS and PKI configuration validation");
using var endpoint = new Endpoint(options, Path.Combine(scratch, "data"), () => true);
var builder = WebApplication.CreateBuilder();
builder.Logging.ClearProviders();
builder.WebHost.ConfigureKestrel(k => { endpoint.Listen(k); k.ListenLocalhost(19444); });
await using var app = builder.Build();
app.Use(async (c, next) => { if (endpoint.OnDevicePort(c)) await endpoint.ServeDevice(c); else await next(); });
endpoint.MapAdmin(app, c => c.Request.Headers["fixture-role"].ToString() switch
    { "Admin" => new User("fixture-admin", "Admin"), "Member" => new User("fixture-member", "Member"), _ => null });
await app.StartAsync();

static void Check(bool success, string label)
{
    if (!success) throw new Exception(label);
    Console.WriteLine("PASS " + label);
}
static async Task<HttpResponseMessage> Post(HttpClient client, string path, object payload, int status)
{
    var response = await client.PostAsJsonAsync(path, payload);
    if ((int)response.StatusCode != status) throw new Exception($"{path}: {(int)response.StatusCode} expected {status}");
    return response;
}
static async Task<JsonElement> Read(HttpResponseMessage response) => await response.Content.ReadFromJsonAsync<JsonElement>();
HttpClient Device(X509Certificate2? cert = null, bool trusted = true)
{
    var handler = new SocketsHttpHandler();
    handler.SslOptions.CertificateChainPolicy = new X509ChainPolicy
    {
        TrustMode = X509ChainTrustMode.CustomRootTrust, RevocationMode = X509RevocationMode.NoCheck,
        DisableCertificateDownloads = true
    };
    if (trusted) handler.SslOptions.CertificateChainPolicy.CustomTrustStore.Add(root);
    if (cert != null)
    {
        handler.SslOptions.ClientCertificates = new X509CertificateCollection { cert };
        handler.SslOptions.LocalCertificateSelectionCallback = (_, _, _, _, _) => cert;
    }
    return new HttpClient(handler) { BaseAddress = new("https://localhost:19443/api/endpoint/v1/device/") };
}
using var admin = new HttpClient { BaseAddress = new("http://localhost:19444/api/endpoint/v1/admin/") };
using var bare = Device();
await Post(admin, "list", new {}, 401);
admin.DefaultRequestHeaders.Add("fixture-role", "Member");
await Post(admin, "list", new {}, 403);
admin.DefaultRequestHeaders.Remove("fixture-role");
admin.DefaultRequestHeaders.Add("fixture-role", "Admin");
Check(true, "admin session and role gates");
var catalog = await Read(await Post(admin, "list", new {}, 200));
Check(catalog.GetProperty("policies").GetArrayLength() == 81, "administrator receives the complete Endpoint policy catalog");
await Post(bare, "sync", new {}, 401);
await Post(bare, "https://localhost:19443/api/endpoint/v1/admin/list", new {}, 404);
Check(true, "device listener isolation and client certificate required");
var load = typeof(Endpoint).GetMethod("Load", BindingFlags.Instance | BindingFlags.NonPublic)!;
var save = typeof(Endpoint).GetMethod("Save", BindingFlags.Instance | BindingFlags.NonPublic)!;
var token = (await Read(await Post(admin, "token", new {}, 200))).GetProperty("token").GetString()!;
var state = (EndpointState)load.Invoke(endpoint, null)!;
Check(!state.tokens.ContainsKey(token) && state.tokens.Count == 1, "token stored as digest");
var hash = state.tokens.Keys.Single();
state.tokens[hash] = 0;
save.Invoke(endpoint, [state]);
using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
X509Certificate2 WithKey(X509Certificate2 publicCert)
{
    using var full = publicCert.CopyWithPrivateKey(key);
    return X509CertificateLoader.LoadPkcs12(full.Export(X509ContentType.Pkcs12), null, X509KeyStorageFlags.UserKeySet);
}
X509Certificate2 WithKeyAndSigner(X509Certificate2 publicCert, ECDsa privateKey)
{
    using var full = publicCert.CopyWithPrivateKey(privateKey);
    return X509CertificateLoader.LoadPkcs12(full.Export(X509ContentType.Pkcs12), null, X509KeyStorageFlags.UserKeySet);
}
object Enrollment(string code, bool valid = true) => new
{
    token = code, key = Convert.ToBase64String(key.ExportSubjectPublicKeyInfo()),
    proof = Convert.ToBase64String(key.SignData(Encoding.ASCII.GetBytes("TSM-ENDPOINT-ENROLL-V1:" + (valid ? code : "bad")),
        HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence))
};
await Post(bare, "enroll", Enrollment(token), 401);
Check(true, "expired token rejected");
token = (await Read(await Post(admin, "token", new {}, 200))).GetProperty("token").GetString()!;
await Post(bare, "enroll", Enrollment(token, false), 401);
var enrolled = await Read(await Post(bare, "enroll", Enrollment(token), 200));
await Post(bare, "enroll", Enrollment(token), 401);
Check(true, "proof of possession, enrollment, and token replay rejected");
using var cert = X509CertificateLoader.LoadCertificate(Convert.FromBase64String(enrolled.GetProperty("cert").GetString()!));
using var deviceCert = WithKey(cert);
using var device = Device(deviceCert);
var id = enrolled.GetProperty("id").GetString()!;
var inventory = new EndpointInventory("fixture-sensitive-name", "fixture", "fixture", "16", "2026-12", "0.2.0-alpha", true, true, true);
var invalidObservedInventory = inventory with { observed = new Dictionary<string, JsonElement>
{
    ["shareLocationRestricted"] = JsonSerializer.SerializeToElement(true),
    ["userRestrictionCount"] = JsonSerializer.SerializeToElement(2)
} };
await Post(device, "sync", new { device = id, inventory = invalidObservedInventory }, 400);
Check(true, "server rejects inventory facts that are not Endpoint policy catalog IDs in observed state");
var foreignRequest = new CertificateRequest("CN=Unregistered Fixture", key, HashAlgorithmName.SHA256);
foreignRequest.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection { new("1.3.6.1.5.5.7.3.2") }, true));
using var foreignLeaf = foreignRequest.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow.AddDays(1));
using var foreignCert = WithKey(X509CertificateLoader.LoadCertificate(foreignLeaf.RawData));
using var foreign = Device(foreignCert);
var foreignRejected = false;
try
{
    using var response = await foreign.PostAsJsonAsync("sync", new { device = id, inventory });
    foreignRejected = response.StatusCode == HttpStatusCode.Unauthorized;
}
catch (HttpRequestException) { foreignRejected = true; }
Check(foreignRejected, "untrusted client certificate rejected");
await Post(device, "sync", new { device = Guid.NewGuid().ToString(), inventory }, 401);
await Post(admin, "policy", new { device = id, disabled = true }, 204);
var conflict = await Read(await Post(admin, "validate-batch", new { device = id, operations = new[] {
    new { policy = "requiredPasswordComplexity", value = 3 }, new { policy = "passwordMinimumLength", value = 8 }
} }, 200));
Check(!conflict.GetProperty("valid").GetBoolean() && conflict.GetProperty("conflicts").GetArrayLength() > 0,
    "batch validation detects conflicting password policy dependencies");
var batchValidation = await Read(await Post(admin, "validate-batch", new { device = id, operations = new[] {
    new { policy = "screenCaptureDisabled", value = true }, new { policy = "cameraDisabled", value = true }
} }, 200));
Check(batchValidation.GetProperty("valid").GetBoolean(), "typed batch policy preview validates before queueing");
await Post(admin, "batch", new { device = id, operations = new[] {
    new { policy = "screenCaptureDisabled", value = true }, new { policy = "cameraDisabled", value = true }
} }, 204);
await Post(admin, "policy", new { device = id, policy = "factoryReset", value = new { acknowledged = true } }, 400);
await Post(admin, "policy", new { device = id, policy = "systemSetting", value = new { key = "unknown", value = "1" } }, 400);
var sync = await Read(await Post(device, "sync", new { device = id, inventory }, 200));
Check(sync.GetProperty("inventoryRequested").GetBoolean(), "first enrollment requests a separate detailed inventory");
var detailed = new { schemaVersion = 1, capturedAt = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), categories = new
{
    Hardware = new[] { new { id = "model", availability = "available", value = "fixture", source = "Build.MODEL" } },
    Policies = new[] { new { id = "passwordMinimumLength", availability = "available", value = 8, source = "DevicePolicyManager" } }
} };
var webJson = new JsonSerializerOptions(JsonSerializerDefaults.Web);
var detailedJson = JsonSerializer.Serialize(detailed, webJson);
var detailHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(detailedJson)));
await Post(device, "inventory", new { device = id, detailedInventory = detailed, inventoryHash = detailHash }, 204);
var savedDetail = await Read(await Post(admin, "inventory", new { device = id }, 200));
Check(savedDetail.GetProperty("inventory").GetProperty("categories").GetProperty("hardware")[0].GetProperty("value").GetString() == "fixture" &&
    !savedDetail.GetProperty("requested").GetBoolean(), "separate inventory upload is hash-checked and stored");
var badDetail = new { schemaVersion = 1, categories = new { Security = new[] { new { id = "secret", availability = "available", password = "never" } } } };
var badHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(badDetail, webJson))));
await Post(device, "inventory", new { device = id, detailedInventory = badDetail, inventoryHash = badHash }, 400);
await Post(admin, "inventory-refresh", new { device = id }, 204);
Check((await Read(await Post(admin, "inventory", new { device = id }, 200))).GetProperty("requested").GetBoolean(),
    "manual inventory refresh is queued for the next mTLS sync");
var refreshSync = await Read(await Post(device, "sync", new { device = id }, 200));
Check(refreshSync.GetProperty("inventoryRequested").GetBoolean(), "inventory request survives lightweight sync without resending details");
await Post(device, "inventory", new { device = id, detailedInventory = detailed, inventoryHash = detailHash }, 204);
var command = sync.GetProperty("commands")[0];
Check(command.GetProperty("policy").GetString() == "screenCaptureDisabled" && command.GetProperty("value").GetBoolean(),
    "policy value signed in versioned envelope");
using var verifier = ECDsa.Create();
verifier.ImportSubjectPublicKeyInfo(Convert.FromBase64String(enrolled.GetProperty("signer").GetString()!), out _);
var message = Convert.FromBase64String(command.GetProperty("payload").GetString()!);
var signature = Convert.FromBase64String(command.GetProperty("signature").GetString()!);
Check(verifier.VerifyData(message, signature, HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence), "signed policy");
message[0] ^= 1;
Check(!verifier.VerifyData(message, signature, HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence), "modified signature payload rejected");
var commandId = command.GetProperty("id").GetString();
await Post(device, "result", new { device = id, command = commandId, result = "applied" }, 204);
await Post(device, "result", new { device = id, command = commandId, result = "applied" }, 204);
await Post(device, "result", new { device = id, command = commandId, result = "denied" }, 409);
var policyList = await Read(await Post(admin, "list", new {}, 200));
Check(policyList.GetProperty("devices")[0].GetProperty("policies").GetProperty("screenCaptureDisabled")
    .GetProperty("status").GetString() == "applied", "desired/applied/pending/error policy state persisted");
var after = await Read(await Post(device, "sync", new { device = id, inventory }, 200));
Check(after.GetProperty("commands").GetArrayLength() == 1 && after.GetProperty("commands")[0].GetProperty("policy").GetString() == "cameraDisabled",
    "completed policy is not redelivered while the other batch command remains pending");
await Post(device, "renew", new { device = id }, 409);
var issuer = (X509Certificate2)typeof(Endpoint).GetField("ca", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(endpoint)!;
var shortReq = new CertificateRequest("CN=" + id, key, HashAlgorithmName.SHA256);
shortReq.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection { new("1.3.6.1.5.5.7.3.2") }, true));
using var shortLeaf = shortReq.Create(issuer, DateTimeOffset.UtcNow.AddMinutes(-2), DateTimeOffset.UtcNow.AddDays(2), RandomNumberGenerator.GetBytes(16));
state = (EndpointState)load.Invoke(endpoint, null)!;
state.devices[id].cert = Convert.ToBase64String(shortLeaf.RawData);
save.Invoke(endpoint, [state]);
using var shortCert = WithKey(shortLeaf);
using var shortClient = Device(shortCert);
var first = await Read(await Post(shortClient, "renew", new { device = id }, 200));
var retry = await Read(await Post(shortClient, "renew", new { device = id }, 200));
Check(first.GetProperty("cert").GetString() == retry.GetProperty("cert").GetString(), "renewal returns same pending certificate on retry");
using var renewedLeaf = X509CertificateLoader.LoadCertificate(Convert.FromBase64String(first.GetProperty("cert").GetString()!));
using var renewedCert = WithKey(renewedLeaf);
using var renewed = Device(renewedCert);
await Post(renewed, "sync", new { device = id, inventory }, 200);
await Post(shortClient, "sync", new { device = id, inventory }, 401);
await Post(admin, "revoke", new { device = id }, 204);
await Post(renewed, "sync", new { device = id, inventory }, 401);
using var revokedFreshClient = Device(renewedCert);
var revokedAtTls = false;
try { await revokedFreshClient.PostAsJsonAsync("sync", new { device = id, inventory }); }
catch (HttpRequestException) { revokedAtTls = true; }
Check(revokedAtTls, "renewal, predecessor invalidation, existing-connection rejection and fresh-handshake revocation");
await Post(admin, "remove", new { device = id }, 204);
var removedRevokedDevice = await Read(await Post(admin, "list", new {}, 200));
Check(!removedRevokedDevice.GetProperty("devices").EnumerateArray().Any(d => d.GetProperty("id").GetString() == id) &&
    removedRevokedDevice.GetProperty("history").EnumerateArray().Any(a => a.GetProperty("operation").GetString() == "device-removed" &&
        a.GetProperty("device").GetString() == id), "revoked device can be removed and remains in audit history");

using var removeKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
var removeToken = (await Read(await Post(admin, "token", new {}, 200))).GetProperty("token").GetString()!;
var removeEnrollment = new
{
    token = removeToken,
    key = Convert.ToBase64String(removeKey.ExportSubjectPublicKeyInfo()),
    proof = Convert.ToBase64String(removeKey.SignData(Encoding.ASCII.GetBytes("TSM-ENDPOINT-ENROLL-V1:" + removeToken),
        HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence))
};
var removedEnrollment = await Read(await Post(bare, "enroll", removeEnrollment, 200));
using var removedLeaf = X509CertificateLoader.LoadCertificate(Convert.FromBase64String(removedEnrollment.GetProperty("cert").GetString()!));
using var removedCert = WithKeyAndSigner(removedLeaf, removeKey);
using var removedClient = Device(removedCert);
var removedId = removedEnrollment.GetProperty("id").GetString()!;
await Post(admin, "policy", new { device = removedId, disabled = true }, 204);
await Post(admin, "remove", new { device = removedId }, 204);
var inventoryAfterRemoval = await Read(await Post(admin, "list", new {}, 200));
Check(!inventoryAfterRemoval.GetProperty("devices").EnumerateArray().Any(d => d.GetProperty("id").GetString() == removedId) &&
    inventoryAfterRemoval.GetProperty("history").EnumerateArray().Any(a => a.GetProperty("operation").GetString() == "device-removed" &&
        a.GetProperty("device").GetString() == removedId) && inventoryAfterRemoval.GetProperty("history").EnumerateArray().Any(a =>
        a.GetProperty("operation").GetString() == "command-cancelled-on-remove" && a.GetProperty("device").GetString() == removedId),
    "remove invalidates certificate, cancels pending command and preserves audit history");
var removedCertRejected = false;
try { await Post(removedClient, "sync", new { device = removedId, inventory }, 401); }
catch (HttpRequestException) { removedCertRejected = true; }
Check(removedCertRejected, "removed device certificate rejected during mTLS");
var wrongHost = false;
try { await bare.PostAsJsonAsync("https://127.0.0.2:19443/api/endpoint/v1/device/enroll", new {}); }
catch (HttpRequestException) { wrongHost = true; }
Check(wrongHost, "hostname mismatch rejected");
using var untrusted = Device(trusted: false);
var wrongRoot = false;
try { await untrusted.PostAsJsonAsync("enroll", new {}); }
catch (HttpRequestException) { wrongRoot = true; }
Check(wrongRoot, "untrusted server CA rejected");
var file = Path.Combine(scratch, "data", "endpoint-v1.bin");
var encrypted = File.ReadAllBytes(file);
Check(!Encoding.UTF8.GetString(encrypted).Contains(inventory.name), "inventory encrypted on disk");
using (var reopened = new Endpoint(options, Path.Combine(scratch, "data"), () => true))
{
    var persisted = (EndpointState)load.Invoke(reopened, null)!;
    Check(!persisted.devices.ContainsKey(id) && persisted.revokedCertificates.Count > 0, "revocation persists after removed device record");
}
encrypted[^1] ^= 1;
File.WriteAllBytes(file, encrypted);
var tampered = false;
try { using var reopened = new Endpoint(options, Path.Combine(scratch, "data"), () => true); }
catch (CryptographicException) { tampered = true; }
Check(tampered, "tampered ciphertext rejected");
await app.StopAsync();
Directory.Delete(scratch, true);
record User(string id, string role);
