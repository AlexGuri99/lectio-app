'use client';
import { useEffect, useState, useRef } from 'react';
import { BookOpen, Mic, Play, Pause, ArrowLeft, Square, Sparkles, Upload } from 'lucide-react';

declare global {
  interface Window {
    Telegram?: any;
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

const RSVP_TEXT = "Скорочтение позволяет обрабатывать информацию быстрее. Эффективное чтение улучшает память и общую концентрацию.".split(" ");
const VOICE_TEXT = "Быстрая коричневая лисица перепрыгнула через ленивую собаку";

interface AnalyzedWord {
  word: string;
  isCorrect: boolean;
}

// Expand screen state types to support our 4 modes
type ScreenType = 'dashboard' | 'rsvp' | 'voice' | 'dynamic' | 'ingest';

export default function Home() {
  const [userName, setUserName] = useState<string | null>(null);
  const [activeScreen, setActiveScreen] = useState<ScreenType>('dashboard');

  // RSVP State
  const [rsvpWords, setRsvpWords] = useState<string[]>(RSVP_TEXT);
  const [wpm, setWpm] = useState(250);
  const [isPlaying, setIsPlaying] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Voice State
  const [voiceTarget, setVoiceTarget] = useState<string>(VOICE_TEXT);
  const [isLoadingVoiceTarget, setIsLoadingVoiceTarget] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [score, setScore] = useState<number | null>(null);
  const [wordAnalysis, setWordAnalysis] = useState<AnalyzedWord[]>([]);
  const recognitionRef = useRef<any>(null);

  // User Ingestion State
  const [customText, setCustomText] = useState("");

  // --- LOCAL STORAGE RECOVERY ---
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedVoiceTarget = localStorage.getItem('lectio_saved_voice_target');
      if (savedVoiceTarget) {
        setVoiceTarget(savedVoiceTarget);
      }
    }
  }, []);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
        const tg = window.Telegram.WebApp;
        tg.ready();
        tg.expand();

        const realName = tg.initDataUnsafe?.user?.first_name;
        if (realName) {
          setUserName(realName);
        }
      }
    } catch (telegramError) {
      console.warn("Telegram SDK context skipped:", telegramError);
    }

    if (typeof window !== 'undefined') {
      try {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
          recognitionRef.current = new SpeechRecognition();
          recognitionRef.current.continuous = true;
          recognitionRef.current.interimResults = true;
          recognitionRef.current.lang = 'ru-RU';

          recognitionRef.current.onresult = (event: any) => {
            let currentTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
              currentTranscript += event.results[i][0].transcript;
            }
            setTranscript(currentTranscript);
          };

          recognitionRef.current.onerror = (event: any) => {
            console.warn("Speech engine error:", event.error);
            setIsRecording(false);
          };
        }
      } catch (speechError) {
        console.error("Speech framework failure:", speechError);
      }
    }
  }, []);

  // --- LOGIC FUNCTIONS ---

  useEffect(() => {
    if (isPlaying && wordIndex < rsvpWords.length) {
      const msPerWord = 60000 / wpm;
      timerRef.current = setTimeout(() => {
        setWordIndex((prev) => prev + 1);
      }, msPerWord);
    } else if (wordIndex >= rsvpWords.length) {
      setIsPlaying(false);
      setWordIndex(0);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPlaying, wordIndex, wpm, rsvpWords]);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      analyzeAndScore(transcript);
    } else {
      setTranscript("");
      setScore(null);
      setWordAnalysis([]);
      recognitionRef.current?.start();
      setIsRecording(true);
    }
  };

  const analyzeAndScore = (userSpeech: string) => {
    const clean = (text: string) => text.toLowerCase().replace(/[.,!?;:]/g, '').trim();

    // Change VOICE_TEXT to voiceTarget so evaluations process dynamic arrays correctly
    const originalWordsArray = voiceTarget.split(/\s+/);
    const spokenWordsArray = clean(userSpeech).split(/\s+/);

    let correctCount = 0;
    const analysisMap: AnalyzedWord[] = originalWordsArray.map(targetWord => {
      const cleanedTarget = clean(targetWord);
      const isFound = spokenWordsArray.includes(cleanedTarget);
      if (isFound) correctCount++;
      return { word: targetWord, isCorrect: isFound };
    });

    const calculatedPercent = Math.round((correctCount / originalWordsArray.length) * 100);
    setScore(calculatedPercent > 100 ? 100 : calculatedPercent);
    setWordAnalysis(analysisMap);
  };

  const fetchNewVoiceTarget = async () => {
    setIsLoadingVoiceTarget(true);
    setScore(null);
    setWordAnalysis([]);
    setTranscript("");

    try {
      const res = await fetch('/api/voice-target', { method: 'POST' });
      const data = await res.json();
      if (data?.text) {
        setVoiceTarget(data.text);
        if (typeof window !== 'undefined') {
          localStorage.setItem('lectio_saved_voice_target', data.text);
        }
      }
    } catch (err) {
      console.warn("Client dropped OpenRouter fetch payload. Keeping current target buffer.");
    } finally {
      setIsLoadingVoiceTarget(false);
    }
  };

  // --- SCREENS ---

  const renderDashboard = () => (
    <div className="space-y-6 w-full max-w-md mx-auto animate-in fade-in zoom-in duration-300">
      <header className="mb-6">
        <p className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-1">
          LECTIO
        </p>
        <h1 className="text-3xl font-black text-[#2c2c2c] leading-tight">
          ДОБРО ПОЖАЛОВАТЬ,<br />{userName ? userName.toUpperCase() : 'АЛЕКСЕЙ'}
        </h1>
      </header>

      {/* Symmetric 2x2 Grid Layout */}
      <div className="grid grid-cols-2 gap-4">

        {/* Card 1: RSVP */}
        <button
          onClick={() => { setRsvpWords(RSVP_TEXT); setActiveScreen('rsvp'); }}
          className="bg-white border-2 border-[#2c2c2c] rounded-2xl p-5 flex flex-col items-center justify-between gap-4 shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] active:translate-x-[4px] transition-all min-h-[140px]"
        >
          <div className="bg-[#4A90E2] p-3 rounded-full border-2 border-[#2c2c2c] text-white">
            <BookOpen size={24} />
          </div>
          <div className="text-center">
            <span className="font-black text-sm uppercase block text-[#2c2c2c]">Практика</span>
            <span className="text-xs font-bold text-gray-500">RSVP</span>
          </div>
        </button>

        {/* Card 2: Voice Practice */}
        <button
          onClick={() => setActiveScreen('voice')}
          className="bg-white border-2 border-[#2c2c2c] rounded-2xl p-5 flex flex-col items-center justify-between gap-4 shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] active:translate-x-[4px] transition-all min-h-[140px]"
        >
          <div className="bg-[#F09433] p-3 rounded-full border-2 border-[#2c2c2c] text-white">
            <Mic size={24} />
          </div>
          <div className="text-center">
            <span className="font-black text-sm uppercase block text-[#2c2c2c]">Чтение Вслух</span>
            <span className="text-xs font-bold text-gray-500">Голос</span>
          </div>
        </button>

        {/* Card 3: Dynamic Content */}
        <button
          onClick={() => setActiveScreen('dynamic')}
          className="bg-white border-2 border-[#2c2c2c] rounded-2xl p-5 flex flex-col items-center justify-between gap-4 shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] active:translate-x-[4px] transition-all min-h-[140px]"
        >
          <div className="bg-[#7B1FA2] p-3 rounded-full border-2 border-[#2c2c2c] text-white">
            <Sparkles size={24} />
          </div>
          <div className="text-center">
            <span className="font-black text-sm uppercase block text-[#2c2c2c]">Генерация</span>
            <span className="text-xs font-bold text-gray-500">AI Текст</span>
          </div>
        </button>

        {/* Card 4: User Ingestion */}
        <button
          onClick={() => setActiveScreen('ingest')}
          className="bg-white border-2 border-[#2c2c2c] rounded-2xl p-5 flex flex-col items-center justify-between gap-4 shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] active:translate-x-[4px] transition-all min-h-[140px]"
        >
          <div className="bg-[#43A047] p-3 rounded-full border-2 border-[#2c2c2c] text-white">
            <Upload size={24} />
          </div>
          <div className="text-center">
            <span className="font-black text-sm uppercase block text-[#2c2c2c]">Свой Текст</span>
            <span className="text-xs font-bold text-gray-500">Ввод</span>
          </div>
        </button>

      </div>
    </div>
  );

  const renderRSVP = () => (
    <div className="flex flex-col h-full w-full max-w-md mx-auto animate-in slide-in-from-right-8 duration-300">
      <header className="flex items-center justify-between mb-8">
        <button onClick={() => { setActiveScreen('dashboard'); setIsPlaying(false); }} className="p-2 border-2 border-[#2c2c2c] rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[2px] bg-white">
          <ArrowLeft size={20} />
        </button>
        <h2 className="font-black text-lg uppercase tracking-wide">RSVP Практика</h2>
        <div className="bg-white border-2 border-[#2c2c2c] px-3 py-1 rounded-full font-bold shadow-[2px_2px_0px_rgba(44,44,44,1)]">
          {wpm} WPM
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center bg-white border-2 border-[#2c2c2c] rounded-3xl p-6 shadow-[4px_4px_0px_rgba(44,44,44,1)] mb-8 min-h-[250px]">
        <div className="text-4xl font-black text-[#2c2c2c] text-center mb-8 h-12 flex items-center justify-center">
          {rsvpWords[wordIndex] || "Готово!"}
        </div>

        <div className="w-full space-y-6">
          <input type="range" min="50" max="600" step="10" value={wpm} onChange={(e) => setWpm(Number(e.target.value))} className="w-full accent-[#F09433]" />
          <div className="flex justify-center gap-4">
            <button onClick={() => setIsPlaying(!isPlaying)} className="bg-[#F09433] text-white border-2 border-[#2c2c2c] p-4 rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[2px] transition-all">
              {isPlaying ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderVoice = () => {
    // Override the target mapping inside our active render cycle to track dynamic state
    const currentTargetArray = voiceTarget.split(/\s+/);

    return (
      <div className="flex flex-col h-full w-full max-w-md mx-auto animate-in slide-in-from-right-8 duration-300">
        <header className="flex items-center justify-between mb-6">
          <button onClick={() => setActiveScreen('dashboard')} className="p-2 border-2 border-[#2c2c2c] rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[2px] bg-white">
            <ArrowLeft size={20} />
          </button>
          <h2 className="font-black text-lg uppercase tracking-wide">Чтение Вслух</h2>
          <div className="w-10"></div>
        </header>

        <div className="flex justify-between items-center mb-3">
          <p className="font-bold text-gray-500 uppercase text-xs">Прочитайте текст вслух:</p>

          {/* Dynamic Target Sentence Trigger */}
          <button
            onClick={fetchNewVoiceTarget}
            disabled={isLoadingVoiceTarget || isRecording}
            className="text-xs font-bold text-[#7B1FA2] bg-white border-2 border-[#2c2c2c] px-3 py-1 rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[1px] transition-all flex items-center gap-1 disabled:opacity-50"
          >
            <Sparkles size={12} />
            <span>{isLoadingVoiceTarget ? "Загрузка..." : "Сменить фразу"}</span>
          </button>
        </div>

        <div className="bg-white border-2 border-[#2c2c2c] rounded-3xl p-6 shadow-[4px_4px_0px_rgba(44,44,44,1)] flex-1 flex flex-col items-center justify-between mb-4">

          {/* Output text dynamically mapped from string matching array metrics */}
          <div className="text-xl font-bold text-center leading-relaxed flex flex-wrap justify-center gap-x-2 min-h-[80px] items-center text-[#2c2c2c]">
            {wordAnalysis.length > 0 ? (
              wordAnalysis.map((item, index) => (
                <span key={index} className={`transition-all duration-300 ${item.isCorrect ? 'text-green-600 font-black' : 'text-red-500 line-through decoration-2 opacity-80'}`}>
                  {item.word}
                </span>
              ))
            ) : (
              <span>{voiceTarget}</span>
            )}
          </div>

          {wordAnalysis.length > 0 && (
            <div className="flex justify-center gap-4 text-xs font-bold uppercase mt-2">
              <span className="text-green-600">● Верно</span>
              <span className="text-red-500 line-through">● Ошибка</span>
            </div>
          )}

          <div className="w-full min-h-[60px] bg-gray-50 border-2 border-dashed border-gray-300 rounded-xl p-3 text-center text-sm font-medium text-gray-600 mt-4">
            {transcript || (isRecording ? "Слушаю вас..." : "Нажмите микрофон и говорите")}
          </div>

          <div className="w-full flex flex-col items-center gap-6 mt-6">
            <button onClick={toggleRecording} className={`${isRecording ? 'bg-red-500 animate-pulse' : 'bg-[#4A90E2]'} text-white border-2 border-[#2c2c2c] p-6 rounded-full shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] transition-all`}>
              {isRecording ? <Square fill="currentColor" size={32} /> : <Mic size={32} />}
            </button>
          </div>
        </div>

        <div className={`w-full bg-[#F7F3E8] border-2 border-[#2c2c2c] rounded-xl p-4 text-center font-black text-2xl transition-all ${score !== null ? 'text-[#F09433]' : 'text-gray-400'}`}>
          Оценка: {score !== null ? `${score}%` : '__ / 100'}
        </div>
      </div>
    );
  };

  // New UI Placeholder: Dynamic Content
  const renderDynamic = () => (
    <div className="flex flex-col h-full w-full max-w-md mx-auto animate-in slide-in-from-right-8 duration-300">
      <header className="flex items-center justify-between mb-8">
        <button onClick={() => setActiveScreen('dashboard')} className="p-2 border-2 border-[#2c2c2c] rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[2px] bg-white">
          <ArrowLeft size={20} />
        </button>
        <h2 className="font-black text-lg uppercase tracking-wide">AI Генерация</h2>
        <div className="w-10"></div>
      </header>
      <div className="bg-white border-2 border-[#2c2c2c] rounded-3xl p-8 shadow-[4px_4px_0px_rgba(44,44,44,1)] flex flex-col items-center justify-center text-center gap-4 min-h-[300px]">
        <Sparkles size={48} className="text-[#7B1FA2]" />
        <h3 className="font-black text-xl text-[#2c2c2c]">Интеллектуальный Текст</h3>
        <p className="text-sm font-bold text-gray-500">Здесь можно будет запрашивать уникальные тексты под ваш уровень чтения напрямую через AI API.</p>
        <button className="mt-4 bg-[#7B1FA2] text-white border-2 border-[#2c2c2c] font-bold py-3 px-6 rounded-xl shadow-[2px_2px_0px_rgba(44,44,44,1)] opacity-50 cursor-not-allowed">
          В разработке
        </button>
      </div>
    </div>
  );

  // New UI Placeholder: User Ingestion
  const renderIngest = () => (
    <div className="flex flex-col h-full w-full max-w-md mx-auto animate-in slide-in-from-right-8 duration-300">
      <header className="flex items-center justify-between mb-8">
        <button onClick={() => setActiveScreen('dashboard')} className="p-2 border-2 border-[#2c2c2c] rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[2px] bg-white">
          <ArrowLeft size={20} />
        </button>
        <h2 className="font-black text-lg uppercase tracking-wide">Свой Текст</h2>
        <div className="w-10"></div>
      </header>
      <div className="bg-white border-2 border-[#2c2c2c] rounded-3xl p-6 shadow-[4px_4px_0px_rgba(44,44,44,1)] flex flex-col gap-4">
        <label className="font-black text-sm uppercase text-[#2c2c2c]">Вставьте текст для тренировки:</label>
        <textarea
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="Например: Любой скопированный абзац из статьи или книги..."
          className="w-full h-48 p-4 border-2 border-[#2c2c2c] rounded-xl bg-gray-50 font-medium text-sm resize-none focus:outline-none focus:bg-white"
        />
        <button
          onClick={() => {
            if (!customText.trim()) return;
            setRsvpWords(customText.trim().split(/\s+/));
            setWordIndex(0);
            setIsPlaying(true);
            setActiveScreen('rsvp');
          }}
          className="w-full bg-[#43A047] text-white border-2 border-[#2c2c2c] font-bold py-3 px-4 rounded-xl shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[2px] active:translate-x-[2px] transition-all"
        >
          Загрузить в тренажер
        </button>
      </div>
    </div>
  );

  return (
    <main className="flex min-h-screen flex-col items-center justify-start p-6 bg-[#F7F3E8] text-[#2c2c2c] font-sans selection:bg-[#F09433] selection:text-white">
      {activeScreen === 'dashboard' && renderDashboard()}
      {activeScreen === 'rsvp' && renderRSVP()}
      {activeScreen === 'voice' && renderVoice()}
      {activeScreen === 'dynamic' && renderDynamic()}
      {activeScreen === 'ingest' && renderIngest()}
    </main>
  );
}