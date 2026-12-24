const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

export default async (request) => {
  if (request.method !== "POST") return json({ error: "طريقة الطلب غير مدعومة." }, 405);

  let name;
  try {
    const body = await request.json();
    name = typeof body?.name === "string" ? body.name.trim() : "";
  } catch {
    return json({ error: "تعذر قراءة اسم الشخصية." }, 400);
  }
  if (!name || name.length > 120) return json({ error: "أدخل اسماً صحيحاً لا يتجاوز 120 حرفاً." }, 400);

  const apiKey = globalThis.Netlify?.env?.get?.("GEMINI_API_KEY") || process.env.GEMINI_API_KEY;
  if (!apiKey) return json({ error: "لم يتم العثور على مفتاح Gemini في إعدادات Netlify. تأكد من اسم المتغير ونطاقه ثم أعد النشر." }, 500);

  const prompt = `أنت كاتب ألغاز لمسابقة اسمها لعبة الشيخ. المطلوب إعداد خمسة تلميحات باللغة العربية الفصحى حصراً عن الشخصية أو الاسم التالي: «${name}».
أعد JSON فقط بالشكل {"hints":["...","...","...","...","..."]}.
الشروط:
- خمسة تلميحات بالضبط، قصيرة وواضحة، وكلها صحيحة ومرتبطة بالاسم.
- رتّبها من الأصعب والأقل كشفاً في التلميح الأول إلى الأسهل والأكثر تحديداً في الخامس.
- لا تذكر الاسم المطلوب ولا تكشفه صراحة في أي تلميح.
- تجنب اختلاق التواريخ أو الجوائز أو التفاصيل غير الموثوقة. إذا كانت الشخصية غير معروفة، استخدم معلومات عامة موثوقة أو اطلب توضيحاً بدلاً من اختراع حقائق.
- لا تضع مقدمة أو خاتمة أو ترقيم خارج مصفوفة JSON.`;

  try {
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.65,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: { hints: { type: "ARRAY", items: { type: "STRING" } } },
            required: ["hints"]
          }
        }
      })
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      if (upstream.status === 429) return json({ error: "وصلت إلى حد الطلبات المتاح حالياً في Gemini. انتظر قليلاً ثم حاول مجدداً." }, 429);
      if (upstream.status === 400 || upstream.status === 403) return json({ error: "رفض Gemini الطلب أو المفتاح. تحقق من صلاحية مفتاح API وإعداداته." }, 502);
      return json({ error: "تعذر الاتصال بخدمة Gemini حالياً. حاول مرة أخرى لاحقاً." }, 502);
    }
    const text = payload?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (!text) return json({ error: "لم يُرجع Gemini تلميحات. جرّب اسماً أوضح." }, 502);
    let parsed;
    try { parsed = JSON.parse(text); } catch { return json({ error: "تعذر فهم التلميحات التي أعادها Gemini. حاول مجدداً." }, 502); }
    const hints = Array.isArray(parsed.hints) ? parsed.hints.slice(0, 5).map(h => String(h).trim()) : [];
    if (hints.length !== 5 || hints.some(h => !h)) return json({ error: "لم نحصل على خمسة تلميحات كاملة. حاول مجدداً." }, 502);
    return json({ hints });
  } catch {
    return json({ error: "تعذر الاتصال بالإنترنت أو بخدمة Gemini." }, 502);
  }
};
