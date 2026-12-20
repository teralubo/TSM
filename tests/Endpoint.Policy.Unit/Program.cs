using System.Reflection;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;

var validate = typeof(Endpoint).GetMethod("ValidatePolicy", BindingFlags.NonPublic | BindingFlags.Static)
    ?? throw new Exception("Policy validator was not found.");
void Check(bool expected, string policy, string json, bool confirm = false)
{
    using var value = JsonDocument.Parse(json);
    var actual = (bool)validate.Invoke(null, [policy, value.RootElement, confirm])!;
    if (actual != expected) throw new Exception($"{policy} expected {expected} but got {actual}.");
    Console.WriteLine($"PASS {policy} validation={actual}");
}

Check(true, "screenCaptureDisabled", "true");
Check(false, "screenCaptureDisabled", "\"true\"");
Check(true, "passwordMinimumLength", "12");
Check(false, "passwordMinimumLength", "17");
Check(false, "userRestriction", "{\"restriction\":\"no_config_wifi\",\"enabled\":true}");
Check(true, "userRestriction", "{\"restriction\":\"no_config_wifi\",\"enabled\":true}", true);
Check(false, "userRestriction", "{\"restriction\":\"no_unknown_restriction\",\"enabled\":true}");
Check(true, "systemSetting", "{\"key\":\"screen_brightness\",\"value\":\"128\"}");
Check(false, "systemSetting", "{\"key\":\"adb_enabled\",\"value\":\"1\"}");
Check(false, "factoryReset", "{\"acknowledged\":true}");
Check(true, "factoryReset", "{\"acknowledged\":true}", true);
Check(false, "applicationHidden", "{\"packageName\":\"not-a-package\",\"hidden\":true}");
Check(true, "applicationRestrictions", "{\"packageName\":\"com.example.app\",\"restrictions\":{\"enabled\":true,\"label\":\"managed\"}}");
Check(false, "applicationRestrictions", "{\"packageName\":\"com.example.app\",\"restrictions\":{\"nested\":{}}}");
Check(false, "userManagement", "{\"action\":\"create\",\"name\":\"Work user\"}");
Check(true, "userManagement", "{\"action\":\"create\",\"name\":\"Work user\"}", true);
Check(false, "userManagement", "{\"action\":\"remove\",\"serial\":42}");
Check(true, "userManagement", "{\"action\":\"remove\",\"serial\":42}", true);
Check(false, "keyPairManagement", "{\"action\":\"remove\",\"alias\":\"device-key\"}");
Check(true, "keyPairManagement", "{\"action\":\"remove\",\"alias\":\"device-key\"}", true);
Check(true, "systemUpdatePolicy", "{\"mode\":\"windowed\",\"startMinute\":120,\"endMinute\":240}");
Check(false, "systemUpdatePolicy", "{\"mode\":\"windowed\",\"startMinute\":1440,\"endMinute\":240}");
Check(true, "globalPrivateDnsMode", "{\"mode\":\"specified\",\"host\":\"dns.example.org\"}", true);
Check(false, "globalPrivateDnsMode", "{\"mode\":\"specified\",\"host\":\"dns.example.org\"}");
Check(true, "nearbyAppStreamingPolicy", "3");
Check(false, "nearbyAppStreamingPolicy", "4");

using var caKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
var request = new CertificateRequest("CN=Unit Test CA", caKey, HashAlgorithmName.SHA256);
request.CertificateExtensions.Add(new X509BasicConstraintsExtension(true, true, 0, true));
using var ca = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow.AddDays(1));
Check(true, "installCaCertificate", JsonSerializer.Serialize(Convert.ToBase64String(ca.RawData)));
await Task.CompletedTask;

record User(string id, string role);
