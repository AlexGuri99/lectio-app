import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const prompt = `Вы — логопед и преподаватель русского языка. 
    Сгенерируйте ровно одно случайное предложение на русском языке длиной ровно 8-10 слов.
    Предложение должно быть осмысленным, грамматически правильным и содержать разнообразные звуки для тренировки четкой дикции.
    Не используйте имена собственные, сложные аббревиатуры, деепричастные обороты или редкие устаревшие слова.
    Верните ТОЛЬКО само предложение. Никаких кавычек, точек в конце или вводных слов.`;

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://lectio.app", 
        "X-Title": "Lectio Voice Engine",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        // Zero-cost dynamic inference router
        model: "openrouter/free", 
        messages: [{ role: "user", content: prompt }],
        temperature: 0.7
      })
    });

    if (!response.ok) {
      throw new Error("OpenRouter integration handshake failed");
    }

    const data = await response.json();
    let sentence = data.choices?.[0]?.message?.content?.trim() || "";
    
    sentence = sentence.replace(/[.!?]$/, "");

    return NextResponse.json({ text: sentence });
  } catch (error) {
    console.error("Voice Target Generation execution fault:", error);
    return NextResponse.json(
      { text: "Яркое весеннее солнце быстро согрело холодную влажную землю леса" },
      { status: 500 }
    );
  }
}