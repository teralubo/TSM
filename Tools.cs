using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Net;
using System.Text.Json;

static class Pins{
 [DllImport("libsodium")] static extern int sodium_init();
 [DllImport("libsodium")] static extern int crypto_pwhash_str_alg(byte[] dest,byte[] input,ulong len,ulong ops,nuint mem,int alg);
 [DllImport("libsodium")] static extern int crypto_pwhash_str_verify(byte[] hash,byte[] input,ulong len);
 static Pins(){if(sodium_init()<0)throw new CryptographicException();}
 public static bool Valid(string? s)=>s is {Length:>=6 and <=12}&&s.All(char.IsAsciiDigit);
 public static string Temp()=>RandomNumberGenerator.GetInt32(1000000000).ToString("D9");
 public static string Hash(string s){
 if(!Valid(s))throw new ArgumentException();
 byte[] buf=new byte[128],input=Encoding.ASCII.GetBytes(s);
 if(crypto_pwhash_str_alg(buf,input,(ulong)s.Length,3,67108864,2)!=0)throw new CryptographicException();
 return Encoding.ASCII.GetString(buf).TrimEnd('\0');
 }
 public static bool Check(string hash,string s)=>Valid(s)&&crypto_pwhash_str_verify(Encoding.ASCII.GetBytes(hash+"\0"),Encoding.ASCII.GetBytes(s),(ulong)s.Length)==0;
 public static string Setup(string dir,User u)=>dir+"/setup-"+u.id+"-"+u.version;
}
static class Local{
 public static void Run(string[] args,Config cfg,string dir,List<User> users){
 string ca=".offline/TSM-Root.pfx",pub="TSM-Root.cer",leaf=dir+"/server.pfx";
 var now=DateTimeOffset.UtcNow;
 if(args[0]=="pin"){
 var u=users.Single(x=>x.name==args[1]&&x.status=="Active"&&x.hash=="");
 var path=Pins.Setup(dir,u);
 if(File.Exists(path))throw new InvalidOperationException(Localization.Text("PIN już ustawiony","PIN is already set"));
 string Read(){
 var s="";Console.Write(Localization.Text("PIN: ","PIN: "));
 while(true){var k=Console.ReadKey(true);if(k.Key==ConsoleKey.Enter)break;
 if(k.Key==ConsoleKey.Backspace){if(s.Length>0)s=s[..^1];}else if(s.Length<13)s+=k.KeyChar;}
 Console.WriteLine();return s;
 }
 var pin=Read();if(!Pins.Valid(pin)||pin!=Read())throw new ArgumentException(Localization.Text("Wpisz dwukrotnie 6–12 cyfr","Enter 6–12 digits twice"));
 File.WriteAllText(path+".new",Pins.Hash(pin));File.Move(path+".new",path);
 Console.WriteLine("OK");return;
 }
 if(args[0]=="ca"){
 if(!OperatingSystem.IsWindows())throw new PlatformNotSupportedException();
 Directory.CreateDirectory(".offline");
 LockRootDirectory();
 if(File.Exists(ca)||File.Exists(pub))throw new InvalidOperationException();
 using var key=RSA.Create(4096);
 var r=new CertificateRequest("CN=TSM Root CA",key,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
 r.CertificateExtensions.Add(new X509BasicConstraintsExtension(true,true,1,true));
 r.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.KeyCertSign|X509KeyUsageFlags.CrlSign,true));
 r.CertificateExtensions.Add(new X509SubjectKeyIdentifierExtension(r.PublicKey,false));
 using var root=r.CreateSelfSigned(now.AddMinutes(-5),now.AddYears(10));
 File.WriteAllBytes(ca,root.Export(X509ContentType.Pfx));File.WriteAllBytes(pub,root.RawData);
 return;
 }
 if(args[0]=="renew-legacy"){
 using var root=X509CertificateLoader.LoadPkcs12FromFile(ca,null,X509KeyStorageFlags.EphemeralKeySet);
 using var key=RSA.Create(3072);
 var req=new CertificateRequest("CN=localhost",key,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
 var san=new SubjectAlternativeNameBuilder();
 foreach(var name in cfg.names){if(IPAddress.TryParse(name,out var ip))san.AddIpAddress(ip);else san.AddDnsName(name);}
 req.CertificateExtensions.Add(san.Build());
 req.CertificateExtensions.Add(new X509BasicConstraintsExtension(false,false,0,true));
 req.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.DigitalSignature|X509KeyUsageFlags.KeyEncipherment,true));
 req.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection{new Oid("1.3.6.1.5.5.7.3.1")},false));
 using var signed=req.Create(root,now.AddMinutes(-5),now.AddDays(365),RandomNumberGenerator.GetBytes(16));
 using var result=signed.CopyWithPrivateKey(key);
 Save(result.Export(X509ContentType.Pfx));
 }else if(args[0]=="import"){
 var bytes=File.ReadAllBytes(args[1]);
 using var c=X509CertificateLoader.LoadPkcs12(bytes,null,X509KeyStorageFlags.EphemeralKeySet);
 if(!c.HasPrivateKey||c.NotAfter<DateTime.Now||c.NotBefore>DateTime.Now||cfg.names.Any(n=>!c.MatchesHostname(n,false,false))||c.Extensions.OfType<X509BasicConstraintsExtension>().Any(e=>e.CertificateAuthority))throw new ArgumentException();
 Save(bytes);
 }else throw new ArgumentException(Localization.Text("ca | renew | import plik.pfx | pin nazwa","ca | renew | import file.pfx | pin name"));
 [System.Runtime.Versioning.SupportedOSPlatform("windows")]
 void LockRootDirectory(){
 using var identity=System.Security.Principal.WindowsIdentity.GetCurrent();
 var info=new DirectoryInfo(".offline");
 var security=new System.Security.AccessControl.DirectorySecurity();
 security.SetAccessRuleProtection(true,false);
 security.AddAccessRule(new System.Security.AccessControl.FileSystemAccessRule(identity.User!,
 System.Security.AccessControl.FileSystemRights.FullControl,
 System.Security.AccessControl.InheritanceFlags.ContainerInherit|System.Security.AccessControl.InheritanceFlags.ObjectInherit,
 System.Security.AccessControl.PropagationFlags.None,System.Security.AccessControl.AccessControlType.Allow));
 info.SetAccessControl(security);
 }
 void Save(byte[] b){File.WriteAllBytes(leaf+".new",b);File.Move(leaf+".new",leaf,true);File.AppendAllText(dir+"/audit.log",$"{now:O} CLI {args[0]}\n");}
 }
}
