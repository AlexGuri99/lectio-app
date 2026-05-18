import { NextResponse } from 'next/server';

export const runtime = 'edge';

export async function POST() {
  const fallbacks = [
    "Яркое весеннее солнце быстро согрело холодную влажную землю леса",
    "Шумная горная река стремительно несет свои чистые прохладные воды",
    "Старый мудрый ворон тихо сидел на высокой сухой ветке леса",
    "Легкий летний ветер нежно качал высокую зеленую траву широкого поля"
  ];

  const prompt = `Вы — логопед и преподаватель русского языка. 
  Сгенерируйте ровно одно случайное предложение на русском языке длиной ровно 8-10 слов.
  Предложение должно быть осмысленным, грамматически правильным и содержать разнообразные звуки для тренировки четкой дикции.
  Не используйте имена собственные, сложные аббревиатуры, деепричастные обороты или редкие устаревшие слова.
  Верните ТОЛЬКО само предложение. Никаких кавычек, точек в конце или вводных слов.`;

  // Helper function to cleanly fetch from OpenRouter with a strict time limit
  const fetchLLM = async (modelId: string, timeoutMs: number) => {
    return fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://lectio.app",
        "X-Title": "Lectio Voice Engine",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.7
      }),
      // This magically aborts the fetch if it exceeds our ms threshold
      signal: AbortSignal.timeout(timeoutMs) 
    });
  };

  try {
    let response;
    
    try {
      // ATTEMPT 1: Primary Model (6 seconds max)
      response = await fetchLLM("deepseek/deepseek-v4-flash:free", 6000);
    } catch (error: any) {
      // If it throws a TimeoutError, we catch it and immediately swap
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        console.warn("Primary model timed out at 6s. Hot-swapping to secondary model...");
        // ATTEMPT 2: Ultra-lightweight Backup Model (3.5 seconds max)
        response = await fetchLLM("meta-llama/llama-3.2-3b-instruct", 3500);
      } else {
        throw error; // If it's a completely different error (like bad API key), throw it down
      }
    }

    // If both attempts fail to return a successful 200 HTTP status
    if (!response || !response.ok) {
      throw new Error(`Both LLM attempts failed. Final status: ${response?.status}`);
    }

    const data = await response.json();
    let sentence = data.choices?.[0]?.message?.content?.trim() || "";
    sentence = sentence.replace(/[.!?]$/, "");

    if (!sentence) throw new Error("Empty payload returned from LLMs");

    return NextResponse.json({ text: sentence }, { status: 200 });

  } catch (error) {
    // ATTEMPT 3: The Ultimate Safety Net (Instant)
    console.warn("All AI routes exhausted or failed. Injecting offline array:", error);
    
    const randomFallback = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    return NextResponse.json({ text: randomFallback }, { status: 200 });
  }
}