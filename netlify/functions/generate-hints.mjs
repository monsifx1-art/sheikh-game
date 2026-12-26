
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  }
});

export default async (request) => {
  if (request.method !== "POST") {
    return json({ error: "طريقة الطلب غير مدعومة." }, 405);
  }

  let name;

  try {
    const body = await request.json();
    name = typeof body?.name === "string" ? body.name.trim() : "";
  } catch {
    return json({ error: "تعذر قراءة اسم الشخصية." }, 400);
  }

  if (!name || name.length > 120) {
    return json({ error: "أدخل اسماً صحيحاً لا يتجاوز 120 حرفاً." }, 400);
  }

  const apiKey =
    globalThis.Netlify?.env?.get?.("GEMINI_API_KEY") ||
    process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return json({ error: "لم يتم العثور على مفتاح Gemini في إعدادات Netlify." }, 500);
  }

  const prompt = `أنت كاتب ألغاز لمسابقة اسمها لعبة الشيخ.
المطلوب إعداد خمسة تلميحات باللغة العربية الفصحى عن الشخصية التالية: «${name}».
أعد JSON فقط بالشكل:
{"hints":["...","...","...","...","..."]}

الشروط:
- خمسة تلميحات بالضبط.
- ابدأ بالأصعب وانتهِ بالأسهل.
- لا تذكر اسم الشخصية.
- لا تخترع معلومات.
- استخدم معلومات صحيحة وموثوقة.`;

  try {
    const upstream = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [
            { parts: [{ text: prompt }] }
          ],
          generationConfig: {
            temperature: 0.65,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                hints: {
                  type: "ARRAY",
                  items: { type: "STRING" }
                }
              },
              required: ["hints"]
            }
          }
        })
      }
    );

    const payload = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const details = payload?.error?.message || "لا توجد تفاصيل";
      return json({
        error: `Gemini HTTP ${upstream.status}: ${details}`
      }, 502);
    }

    const responseText = payload?.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!responseText) {
      return json({ error: "لم يُرجع Gemini أي تلميحات." }, 502);
    }

    let parsed;

    try {
      parsed = JSON.parse(responseText);
    } catch {
      return json({ error: "تعذر فهم إجابة Gemini." }, 502);
    }

    const hints = Array.isArray(parsed.hints)
      ? parsed.hints.slice(0, 5).map(h => String(h).trim())
      : [];

    if (hints.length !== 5 || hints.some(h => !h)) {
      return json({ error: "لم نحصل على خمسة تلميحات كاملة." }, 502);
    }

    return json({ hints });

  } catch (error) {
    return json({
      error: `خطأ في الاتصال: ${error.message || "تعذر الاتصال بخدمة Gemini."}`
    }, 502);
  }
};
