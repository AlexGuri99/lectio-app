import { NextResponse } from 'next/server';

export const runtime = 'edge';

export async function POST() {
  // A solid array of phonetically distinct 10-word fallbacks
  const fallbacks = [
    "Яркое весеннее солнце быстро согрело холодную влажную землю леса",
    "Шумная горная река стремительно несет свои чистые прохладные воды",
    "Старый мудрый ворон тихо сидел на высокой сухой ветке леса",
    "Легкий летний ветер нежно качал высокую зеленую траву широкого поля"
  ];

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
        model: "deepseek/deepseek-v4-flash:free", 
        messages: [{ role: "user", content: prompt }],
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Handshake failed (${response.status}): ${errText}`);
    }

    const data = await response.json();
    let sentence = data.choices?.[0]?.message?.content?.trim() || "";
    sentence = sentence.replace(/[.!?]$/, "");

    if (!sentence) {
      throw new Error("Empty payload returned from LLM");
    }

    return NextResponse.json({ text: sentence }, { status: 200 });
  } catch (error) {
    // Log the error securely to the server terminal but return a clean 200 to the client UI
    console.warn("OpenRouter API bypassed. Injecting local fallback payload:", error);
    
    // Pick a random fallback from our robust offline dictionary
    const randomFallback = fallbacks[Math.floor(Math.floor(Math.random() * fallbacks.length))];
    
    return NextResponse.json({ text: randomFallback }, { status: 200 });
  }
}