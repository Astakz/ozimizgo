import { Meter, QuotaError, identify } from '../_shared/access.ts';


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  let meter: Meter | undefined;
  try {
    const uid = await identify(req);
    if (!uid) return Response.json({error:'auth'}, {status:401,headers:corsHeaders});
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const { imageBase64, mimeType } = await req.json();

    if (!imageBase64 || !mimeType) {
      throw new Error("imageBase64 and mimeType are required");
    }

    meter = new Meter(uid);
    await meter.start('ocr', 'google/gemini-2.5-flash');
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      signal: meter.signal(req.signal),
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...await meter.budget(),
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `Ты — OCR-система для казахстанских юридических документов. Твоя задача — извлечь весь текст из изображения документа максимально точно, сохраняя структуру и форматирование. Верни ТОЛЬКО извлечённый текст документа, без комментариев и пояснений. Сохрани все числа, даты, имена, суммы точно как на изображении.`,
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Извлеки весь текст из этого документа. Верни только текст документа.",
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType};base64,${imageBase64}`,
                },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Слишком много запросов, попробуйте позже." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Требуется пополнение баланса." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const data = await response.json();
    await meter.charge(data.usage);
    const extractedText = data.choices?.[0]?.message?.content || "";

    await meter.success();
    return new Response(JSON.stringify({ text: extractedText }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    if (e instanceof QuotaError) return e.response(corsHeaders);
    console.error("OCR error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } finally {
    await meter?.fail();
  }
});
