using System.Text.Json;

static class Localization{
 public static string Text(string polish,string english){
  try{
   using var config=JsonDocument.Parse(File.ReadAllText("config.json"));
   return config.RootElement.TryGetProperty("language",out var value)&&value.GetString()=="pl"?polish:english;
  }catch{return english;}
 }
}
