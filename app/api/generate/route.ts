import { NextResponse } from 'next/server';

// Prevent Vercel cold starts and timeouts
export const runtime = 'edge';

export async function POST(request: Request) {
  try {
    // Parse the parameters sent from your frontend button
    const { topic, difficulty, maxWords } = await request.json();

    const prompt = `Вы — профессиональный преподаватель русского языка. Сгенерируйте один связный текст на русском языке для тренировки скорочтения. 
    Тема: ${topic}. 
    Уровень сложности: ${difficulty}. 
    Строгое ограничение: ровно ${maxWords || 20} слов, не больше.
    Верните ТОЛЬКО сам текст, без приветствий, без кавычек и без разметки.`;

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://lectio.app", 
        "X-Title": "Lectio Text Generator",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "deepseek/deepseek-v4-flash:free", // Ultra-fast, highly capable free model
        messages: [{ role: "user", content: prompt }],
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Generation handshake failed (${response.status}): ${errText}`);
    }

    const data = await response.json();
    let generatedText = data.choices?.[0]?.message?.content?.trim() || "";

    if (!generatedText) {
      throw new Error("Empty payload returned from OpenRouter");
    }

    // Return the successful text with a clean 200 status
    return NextResponse.json({ text: generatedText }, { status: 200 });

  } catch (error) {
    console.warn("Generation API bypassed. Injecting local fallback:", error);
    
    // Offline/Timeout fallback so the UI never crashes
    const fallbackText = `Искусственный интеллект помогает людям быстрее обрабатывать огромные массивы сложных данных каждый день.`;
    
    return NextResponse.json({ text: fallbackText }, { status: 200 });
  }
}