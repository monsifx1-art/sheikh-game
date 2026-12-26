
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export default async (request) => {
  try {
    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const apiKey =
      globalThis.Netlify?.env?.get?.("GEMINI_API_KEY") ||
      process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return json({ error: "مفتاح Gemini غير موجود في إعدادات Netlify." }, 500);
    }

    const body = await request.json();
    const character = String(body.character || body.name || "").trim();

    if (!character) {
      return json({ error: "أدخل اسم الشخصية أولاً." }, 400);
    }

    const prompt = `
أنت مساعد في لعبة ألغاز اسمها لعبة الشيخ.

الشخصية المطلوب تخمينها هي: ${character}

اكتب خمسة تلميحات باللغة العربية الفصحى.
يجب أن تكون التلميحات مرتبة من الأصعب إلى الأسهل:
- التلميح الأول: صعب جداً، غير مباشر.
- التلميح الثاني: صعب.
- التلميح الثالث: متوسط.
- التلميح الرابع: واضح نسبياً.
- التلميح الخامس: واضح جداً ويساعد على معرفة الشخصية.

قواعد مهمة:
- لا تذكر اسم الشخصية في أي تلميح.
- لا تذكر الإجابة مباشرة.
- اجعل كل تلميح مختلفاً عن الآخر.
- لا تضف مقدمة أو شرحاً.
- أعد النتيجة بصيغة JSON فقط، بهذا الشكل:
{"hints":["التلميح الأول","التلميح الثاني","التلميح الثالث","التلميح الرابع","التلميح الخامس"]}
`;

    const upstream = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            maxOutputTokens: 1000,
          },
        }),
      }
    );

    const result = await upstream.json();

    if (!upstream.ok) {
      const details = result.error?.message || JSON.stringify(result);
      return json(
        { error: `Gemini HTTP ${upstream.status}: ${details}` },
        upstream.status
      );
    }

    const text =
      result.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || "")
        .join("") || "";

    if (!text) {
      return json({ error: "لم يرجع Gemini أي تلميحات." }, 502);
    }

    let parsed;

    try {
      parsed = JSON.parse(text);
    } catch {
      const cleaned = text
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

      parsed = JSON.parse(cleaned);
    }

    const hints = parsed.hints;

    if (!Array.isArray(hints) || hints.length !== 5) {
      return json(
        { error: "لم يُرجع Gemini خمسة تلميحات بالشكل المطلوب." },
        502
      );
    }

    return json({ hints });
  } catch (error) {
    return json(
      { error: `خطأ في الاتصال: ${error.message || "خطأ غير معروف"}` },
      500
    );
  }
};
