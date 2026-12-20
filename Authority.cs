using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Net;
using System.Net.NetworkInformation;
using System.Formats.Asn1;
using System.Text.Json;
using Microsoft.Data.Sqlite;

record Config(int port,string mode,string ip,string dns,string rp,string[] allowedOrigins,int maxMB,int quotaMB,string language="en"){
 public EndpointOptions endpoint { get; init; } = new();
 public string[] names=>mode=="LAN"?(dns==""?[ip,"localhost","127.0.0.1","::1"]:[ip,"localhost","127.0.0.1","::1",dns]):["localhost","127.0.0.1","::1"];
 public static IEnumerable<object> Interfaces()=>NetworkInterface.GetAllNetworkInterfaces().Where(n=>n.OperationalStatus==OperationalStatus.Up)
 .SelectMany(n=>n.GetIPProperties().UnicastAddresses.Where(a=>a.Address.AddressFamily==System.Net.Sockets.AddressFamily.InterNetwork).Select(a=>new{name=n.Name,ip=a.Address.ToString(),prefix=a.PrefixLength}));
 public void Validate(){
 if(!IPAddress.TryParse(ip,out var address)||address.AddressFamily!=System.Net.Sockets.AddressFamily.InterNetwork||address.ToString()!=ip)
 throw new ArgumentException("Expected a canonical IPv4 address.");
 var octets=address.GetAddressBytes();
 bool privateIp=octets[0]==10||octets[0]==172&&octets[1]>=16&&octets[1]<=31||octets[0]==192&&octets[1]==168;
 bool validDns=dns!=null&&(dns==""||Uri.CheckHostName(dns)==UriHostNameType.Dns&&dns==dns.ToLowerInvariant()&&dns.Contains('.')&&!dns.EndsWith('.'));
 if(mode is not ("Localhost" or "LAN")||!validDns||mode=="LAN"&&!privateIp||mode=="Localhost"&&(ip!="127.0.0.1"||dns!="")||port is <1 or >65535||maxMB is <1 or >50||quotaMB<maxMB||string.IsNullOrEmpty(rp)||rp!=dns&&rp!="localhost"||rp!="localhost"&&mode!="LAN"||allowedOrigins==null||allowedOrigins.Length!=1||allowedOrigins[0]!=new UriBuilder("https",rp,port).Uri.GetLeftPart(UriPartial.Authority))throw new ArgumentException("Invalid TSM deployment configuration.");
 }
}
[System.Runtime.Versioning.SupportedOSPlatform("windows")]
static class Authority{
 const X509KeyStorageFlags flags=X509KeyStorageFlags.Exportable|X509KeyStorageFlags.EphemeralKeySet;
 static CertificateRequest Request(string name,RSA key,int path){
 var req=new CertificateRequest("CN="+name,key,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
 req.CertificateExtensions.Add(new X509BasicConstraintsExtension(path>=0,path>=0,Math.Max(0,path),true));
 req.CertificateExtensions.Add(new X509KeyUsageExtension(path>=0?X509KeyUsageFlags.KeyCertSign|X509KeyUsageFlags.CrlSign:X509KeyUsageFlags.DigitalSignature|X509KeyUsageFlags.KeyEncipherment,true));
 req.CertificateExtensions.Add(new X509SubjectKeyIdentifierExtension(req.PublicKey,false));
 if(path<1)req.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection{new Oid("1.3.6.1.5.5.7.3.1")},false));
 return req;
 }
 static void Put(string file,byte[] data){File.WriteAllBytes(file+".new",data);File.Move(file+".new",file,true);}
 public static void Issue(string cmd,Config cfg,string dir){
 cfg.Validate();
 var now=DateTimeOffset.UtcNow;
 const string issuerFile="data/issuer.dpapi";
 if(cmd=="delegate"){
 using var ca=Crl.OfflineRoot();
 Crl.Publish(ca,true,initialize:!File.Exists("data/crl/initialized"));
 File.WriteAllText("data/crl/initialized","1");
 using var key=RSA.Create(3072);
 var req=Request("TSM Issuing CA",key,0);
 req.CertificateExtensions.Add(Crl.Distribution(ca,cfg));
 req.CertificateExtensions.Add(X509AuthorityKeyIdentifierExtension.CreateFromCertificate(ca,true,false));
 var w=new AsnWriter(AsnEncodingRules.DER);
 using(w.PushSequence())using(w.PushSequence(new Asn1Tag(TagClass.ContextSpecific,0,true))){
 foreach(var s in cfg.names.Where(s=>!IPAddress.TryParse(s,out _)))using(w.PushSequence())w.WriteCharacterString(UniversalTagNumber.IA5String,s,new Asn1Tag(TagClass.ContextSpecific,2));
 foreach(var pair in new[]{("127.0.0.1","255.255.255.255"),("::1","ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"),(cfg.ip,"255.255.255.255")})
 using(w.PushSequence())w.WriteOctetString(IPAddress.Parse(pair.Item1).GetAddressBytes().Concat(IPAddress.Parse(pair.Item2).GetAddressBytes()).ToArray(),new Asn1Tag(TagClass.ContextSpecific,7));
 }
 req.CertificateExtensions.Add(new X509Extension("2.5.29.30",w.Encode(),true));
 using var signed=req.Create(ca,now.AddMinutes(-5),now.AddYears(4),RandomNumberGenerator.GetBytes(16));
 using var issuer=signed.CopyWithPrivateKey(key);
 Crl.Publish(issuer,true,initialize:true);
 Put(issuerFile,ProtectedData.Protect(issuer.Export(X509ContentType.Pfx),null,DataProtectionScope.CurrentUser));
 }
 using var intermediate=Crl.Issuer(issuerFile);
 Crl.Publish(intermediate,false);
 using var rootPublic=X509CertificateLoader.LoadCertificateFromFile("TSM-Root.cer");
 Crl.Publish(rootPublic,false);
 if(intermediate.Extensions["2.5.29.31"]==null)throw new CryptographicException(Localization.Text("Brak CDP pośredniego urzędu CA","Missing issuer CDP"));
 using var serverKey=RSA.Create(3072);
 var leaf=Request("localhost",serverKey,-1);
 leaf.CertificateExtensions.Add(Crl.Distribution(intermediate,cfg));
 leaf.CertificateExtensions.Add(X509AuthorityKeyIdentifierExtension.CreateFromCertificate(intermediate,true,false));
 var san=new SubjectAlternativeNameBuilder();
 foreach(var name in cfg.names){if(IPAddress.TryParse(name,out var addr))san.AddIpAddress(addr);else san.AddDnsName(name);}
 leaf.CertificateExtensions.Add(san.Build());
 using var issued=leaf.Create(intermediate,now.AddMinutes(-2),now.AddDays(365),RandomNumberGenerator.GetBytes(16));
 using var server=issued.CopyWithPrivateKey(serverKey);
 using var chain=X509Chain.Create();
 chain.ChainPolicy.TrustMode=X509ChainTrustMode.CustomRootTrust;chain.ChainPolicy.RevocationMode=X509RevocationMode.Online;chain.ChainPolicy.RevocationFlag=X509RevocationFlag.ExcludeRoot;chain.ChainPolicy.UrlRetrievalTimeout=TimeSpan.FromSeconds(10);
 chain.ChainPolicy.CustomTrustStore.Add(rootPublic);
 chain.ChainPolicy.ExtraStore.Add(intermediate);
 if(!chain.Build(issued))throw new CryptographicException(string.Join(",",chain.ChainStatus.Select(s=>s.Status)));
 var bundle=new X509Certificate2Collection{server,X509CertificateLoader.LoadCertificate(intermediate.RawData)};
 Put(dir+"/candidate.pfx",bundle.Export(X509ContentType.Pfx)!);
 Console.WriteLine(JsonSerializer.Serialize(new{expires=server.NotAfter,issuer=intermediate.NotAfter}));
 }
}
