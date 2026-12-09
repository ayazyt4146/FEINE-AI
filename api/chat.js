// FAINE AI serverless chat endpoint for Vercel.
// Keep GEMINI_API_KEY in Vercel Environment Variables. Never put it in frontend code.
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;
const MAX_MESSAGE_LENGTH = 12000;
const requests = new Map();

function rateLimit(ip) {
  const now = Date.now();
  const current = requests.get(ip);
  if (!current || now - current.start >= WINDOW_MS) {
    requests.set(ip, { start: now, count: 1 });
    return true;
  }
  if (current.count >= MAX_REQUESTS_PER_WINDOW) return false;
  current.count += 1;
  return true;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Only POST requests are allowed." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "Server setup is incomplete: GEMINI_API_KEY is missing." });
  }

  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  if (!rateLimit(ip)) {
    return res.status(429).json({ error: "Çok hızlı mesaj gönderildi. Biraz bekleyip tekrar dene." });
  }

  const body = typeof req.body === "string" ? (() => {
    try { return JSON.parse(req.body); } catch { return null; }
  })() : req.body;

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) return res.status(400).json({ error: "Mesaj boş olamaz." });
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(413).json({ error: "Mesaj çok uzun. Daha kısa bir mesaj gönder." });
  }

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{
              text: "You are FAINE, a helpful, clear, capable AI assistant. Answer the user's question directly and thoroughly. Use the same language as the user unless they request otherwise. Be honest about uncertainty and never claim to have performed actions you did not perform."
            }]
          },
          contents: [{ role: "user", parts: [{ text: message }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096
          }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      const detail = data?.error?.message || "Gemini API request failed.";
      return res.status(response.status >= 500 ? 502 : response.status).json({ error: detail });
    }

    const reply = (data?.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) return res.status(502).json({ error: "Model boş yanıt döndürdü. Tekrar deneyebilirsin." });
    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(502).json({ error: "FAINE şu anda modele ulaşamıyor. Biraz sonra tekrar dene." });
  }
};
