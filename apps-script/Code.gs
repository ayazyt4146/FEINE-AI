function doGet() {
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("FAINE AI")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function askFaine(message) {
  if (typeof message !== "string" || !message.trim()) {
    throw new Error("Mesaj boş olamaz.");
  }
  if (message.length > 12000) {
    throw new Error("Mesaj çok uzun. Daha kısa bir mesaj gönder.");
  }

  const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("FAINE kurulumu tamamlanmamış. API anahtarı sunucu ayarlarına eklenmeli.");
  }

  const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";
  const payload = {
    system_instruction: {
      parts: [{
        text: "You are FAINE, a helpful, clear, capable AI assistant. Answer directly and thoroughly. Reply in the user's language unless asked otherwise. Be honest about uncertainty and never claim to have performed actions you did not perform."
      }]
    },
    contents: [{ role: "user", parts: [{ text: message.trim() }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
  };

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { "x-goog-api-key": apiKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const status = response.getResponseCode();
  const data = JSON.parse(response.getContentText() || "{}");
  if (status < 200 || status >= 300) {
    const detail = data && data.error && data.error.message
      ? data.error.message
      : "Gemini API isteği başarısız oldu.";
    throw new Error("Gemini bağlantı hatası (" + status + "): " + detail);
  }

  const parts = data && data.candidates && data.candidates[0] &&
    data.candidates[0].content && data.candidates[0].content.parts
    ? data.candidates[0].content.parts : [];
  const reply = parts.map(function(part) { return part.text || ""; }).join("").trim();
  if (!reply) throw new Error("FAINE boş yanıt aldı. Tekrar deneyebilirsin.");
  return reply;
}
