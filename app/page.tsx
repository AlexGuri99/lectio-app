'use client';
import { useEffect, useState, useRef } from 'react';
import { BookOpen, Mic, Play, Pause, ArrowLeft, Square, Sparkles, Upload, Zap, Check } from 'lucide-react';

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
type ScreenType = 'dashboard' | 'rsvp' | 'voice' | 'dynamic' | 'ingest' | 'challenge';

export default function Home() {
  const [userName, setUserName] = useState<string | null>(null);
  const [activeScreen, setActiveScreen] = useState<ScreenType>('dashboard');

  // Shared Target State (the source of truth for all modules)
  const [targetWords, setTargetWords] = useState<string[]>(RSVP_TEXT);
  
  // User Ingestion State (Manual tab)
  const [customText, setCustomText] = useState("");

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
  const [readingTime, setReadingTime] = useState<number | null>(null);
  const [recordingStartTime, setRecordingStartTime] = useState<number | null>(null);
  const isIntentionalStopRef = useRef<boolean>(false);

  // User Ingestion Tab States
  const [activeIngestTab, setActiveIngestTab] = useState<'Manual' | 'AI'>('Manual');
  const [topic, setTopic] = useState("Технологии и ИИ");
  const [difficulty, setDifficulty] = useState("B1 (Средний)");
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const [aiText, setAiText] = useState("");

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

  const stopAndScoreVoice = (finalTranscript: string) => {
    recognitionRef.current?.stop();
    setIsRecording(false);
    isIntentionalStopRef.current = true;
    
    // Calculate seconds elapsed
    if (recordingStartTime) {
      const seconds = (Date.now() - recordingStartTime) / 1000;
      setReadingTime(Number(seconds.toFixed(1)));
    }
    
    analyzeAndScore(finalTranscript);
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopAndScoreVoice(transcript);
    } else {
      setTranscript("");
      setScore(null);
      setWordAnalysis([]);
      setReadingTime(null);
      setRecordingStartTime(Date.now());
      isIntentionalStopRef.current = false;
      
      try {
        recognitionRef.current?.start();
      } catch(e) {}
      setIsRecording(true);
    }
  };

  // Auto-stop when transcript length matches target
  useEffect(() => {
    if (isRecording && transcript && activeScreen === 'voice') {
      const spokenWords = transcript.trim().split(/\s+/).filter(w => w.length > 0);
      const targetWordsArr = voiceTarget.trim().split(/\s+/).filter(w => w.length > 0);
      
      // If user spoke at least as many words as the target phrase, auto trigger the stop
      if (spokenWords.length >= targetWordsArr.length) {
        stopAndScoreVoice(transcript);
      }
    }
  }, [transcript, isRecording, activeScreen, voiceTarget, recordingStartTime]);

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

  const toggleChallengeRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      setIsPlaying(false);
      analyzeChallengeScore(transcript);
    } else {
      setTranscript("");
      setScore(null);
      setWordAnalysis([]);
      setWordIndex(0);
      recognitionRef.current?.start();
      setIsRecording(true);
      setIsPlaying(true); // Auto-starts the RSVP flasher
    }
  };

  const analyzeChallengeScore = (userSpeech: string) => {
    const clean = (text: string) => text.toLowerCase().replace(/[.,!?;:]/g, '').trim();
    const spokenWordsArray = clean(userSpeech).split(/\s+/);
    let correctCount = 0;

    // Evaluates voice against whatever is loaded in the RSVP state
    const analysisMap: AnalyzedWord[] = rsvpWords.map(targetWord => {
      const isFound = spokenWordsArray.includes(clean(targetWord));
      if (isFound) correctCount++;
      return { word: targetWord, isCorrect: isFound };
    });

    const calculatedPercent = Math.round((correctCount / rsvpWords.length) * 100);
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
          onClick={() => { setTargetWords(RSVP_TEXT); setActiveScreen('rsvp'); }}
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

        {/* Card 3: Unified User Ingestion */}
        <button
          onClick={() => { setActiveIngestTab('Manual'); setActiveScreen('ingest'); }}
          className="bg-white border-2 border-[#2c2c2c] rounded-2xl p-5 flex flex-col items-center justify-between gap-4 shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] active:translate-x-[4px] transition-all min-h-[140px]"
        >
          <div className="bg-[#43A047] p-3 rounded-full border-2 border-[#2c2c2c] text-white">
            <Upload size={24} />
          </div>
          <div className="text-center">
            <span className="font-black text-sm uppercase block text-[#2c2c2c]">Свой Текст</span>
            <span className="text-xs font-bold text-gray-500">Ввод / AI</span>
          </div>
        </button>

        {/* Card 4: Challenge Mode */}
        <button
          onClick={() => { setWordIndex(0); setScore(null); setActiveScreen('challenge'); }}
          className="bg-white border-2 border-[#2c2c2c] rounded-2xl p-5 flex flex-col items-center justify-between gap-4 shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] active:translate-x-[4px] transition-all min-h-[140px]"
        >
          <div className="bg-[#E53935] p-3 rounded-full border-2 border-[#2c2c2c] text-white">
            <Zap size={24} />
          </div>
          <div className="text-center">
            <span className="font-black text-sm uppercase block text-[#2c2c2c]">Синхронно</span>
            <span className="text-xs font-bold text-gray-500">Challenge</span>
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

        <div className="grid grid-cols-2 gap-3 w-full">
          <div className={`bg-[#F7F3E8] border-2 border-[#2c2c2c] rounded-xl p-4 text-center font-black text-xl transition-all flex flex-col items-center justify-center ${score !== null ? 'text-[#F09433]' : 'text-gray-400'}`}>
            <span className="text-[10px] uppercase font-bold text-gray-500 mb-1 tracking-widest">Оценка</span>
            <span>{score !== null ? `${score}%` : '__'}</span>
          </div>
          <div className={`bg-[#F7F3E8] border-2 border-[#2c2c2c] rounded-xl p-4 text-center font-black text-xl transition-all flex flex-col items-center justify-center ${readingTime !== null ? 'text-[#4A90E2]' : 'text-gray-400'}`}>
            <span className="text-[10px] uppercase font-bold text-gray-500 mb-1 tracking-widest">Время</span>
            <span>{readingTime !== null ? `${readingTime} сек` : '__'}</span>
          </div>
        </div>
      </div>
    );
  };

  const renderChallenge = () => (
    <div className="flex flex-col h-full w-full max-w-md mx-auto animate-in slide-in-from-right-8 duration-300">
      <header className="flex items-center justify-between mb-8">
        <button onClick={() => { setActiveScreen('dashboard'); setIsPlaying(false); setIsRecording(false); recognitionRef.current?.stop(); }} className="p-2 border-2 border-[#2c2c2c] rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[2px] bg-white">
          <ArrowLeft size={20} />
        </button>
        <h2 className="font-black text-lg uppercase tracking-wide">Синхронно</h2>
        <div className="bg-white border-2 border-[#2c2c2c] px-3 py-1 rounded-full font-bold shadow-[2px_2px_0px_rgba(44,44,44,1)] text-xs">
          {wpm} WPM
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center bg-white border-2 border-[#2c2c2c] rounded-3xl p-6 shadow-[4px_4px_0px_rgba(44,44,44,1)] mb-8 min-h-[300px]">
        {score === null ? (
          <div className="text-4xl font-black text-[#2c2c2c] text-center mb-8 h-12 flex items-center justify-center">
            {wordIndex >= rsvpWords.length ? "Готово!" : (isRecording ? rsvpWords[wordIndex] : "Нажми Mic")}
          </div>
        ) : (
          <div className="text-xl font-bold text-center leading-relaxed flex flex-wrap justify-center gap-x-2 text-[#2c2c2c] mb-8">
            {wordAnalysis.map((item, index) => <span key={index} className={`transition-all duration-300 ${item.isCorrect ? 'text-green-600 font-black' : 'text-red-500 line-through decoration-2 opacity-80'}`}>{item.word}</span>)}
          </div>
        )}

        <div className="w-full space-y-6">
          <input type="range" min="50" max="600" step="10" value={wpm} onChange={(e) => setWpm(Number(e.target.value))} disabled={isRecording} className="w-full accent-[#E53935]" />
          <div className="w-full min-h-[40px] bg-gray-50 border-2 border-dashed border-gray-300 rounded-xl p-2 text-center text-xs font-medium text-gray-600">
            {transcript || (isRecording ? "Записываю голос..." : "Микрофон выключен")}
          </div>
          <div className="flex justify-center gap-4">
            <button onClick={toggleChallengeRecording} className={`${isRecording ? 'bg-red-500 animate-pulse' : 'bg-[#E53935]'} text-white border-2 border-[#2c2c2c] p-5 rounded-full shadow-[4px_4px_0px_rgba(44,44,44,1)] active:shadow-none active:translate-y-[4px] transition-all`}>
              {isRecording ? <Square fill="currentColor" size={28} /> : <Mic size={28} />}
            </button>
          </div>
        </div>
      </div>
      <div className={`w-full bg-[#F7F3E8] border-2 border-[#2c2c2c] rounded-xl p-4 text-center font-black text-2xl transition-all flex justify-between px-6 ${score !== null ? 'text-[#F09433]' : 'text-gray-400'}`}>
        <span>Оценка:</span><span>{score !== null ? `${score}%` : '__ / 100'}</span>
      </div>
    </div>
  );

  const renderIngest = () => {
    const renderManualTab = () => (
      <div className="space-y-4 animate-in fade-in duration-300">
        <textarea
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="Например: Любой скопированный абзац из статьи или книги..."
          className="w-full h-48 p-4 border-2 border-[#2c2c2c] rounded-xl bg-gray-50 font-medium text-sm resize-none focus:outline-none focus:bg-white text-[#2c2c2c]"
        />
        <div className="grid grid-cols-2 gap-2 mt-4">
           <button disabled={!customText.trim()} onClick={() => { setTargetWords(customText.trim().split(/\s+/)); setWordIndex(0); setScore(null); setIsPlaying(true); setActiveScreen('rsvp'); }} className={`text-white border-2 border-[#2c2c2c] font-bold py-3 rounded-xl shadow-[2px_2px_0px_rgba(44,44,44,1)] active:translate-y-[2px] flex flex-col items-center justify-center gap-1 ${customText.trim() ? 'bg-[#4A90E2]' : 'bg-gray-300 shadow-none'}`}><BookOpen size={18}/><span>RSVP</span></button>
           <button disabled={!customText.trim()} onClick={() => { setTargetWords(customText.trim().split(/\s+/)); setWordIndex(0); setScore(null); setActiveScreen('challenge'); }} className={`text-white border-2 border-[#2c2c2c] font-bold py-3 rounded-xl shadow-[2px_2px_0px_rgba(44,44,44,1)] active:translate-y-[2px] flex flex-col items-center justify-center gap-1 ${customText.trim() ? 'bg-[#E53935]' : 'bg-gray-300 shadow-none'}`}><Zap size={18}/><span>Синхронно</span></button>
        </div>
      </div>
    );

    const renderAITab = () => (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className="space-y-3">
          <select value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full p-3 border-2 border-[#2c2c2c] rounded-xl bg-gray-50 font-bold text-sm focus:bg-white text-[#2c2c2c]">
            <option value="Технологии и ИИ">💻 Технологии и ИИ</option>
            <option value="Классическая Литература">📚 Классическая Литература</option>
            <option value="Повседневная жизнь">☕ Повседневная жизнь</option>
          </select>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-full p-3 border-2 border-[#2c2c2c] rounded-xl bg-gray-50 font-bold text-sm focus:bg-white text-[#2c2c2c]">
            <option value="A2 (Базовый)">A2 (Базовый)</option>
            <option value="B1 (Средний)">B1 (Средний)</option>
            <option value="B2 (Продвинутый)">B2 (Продвинутый)</option>
          </select>
        </div>
        <button 
          onClick={async () => {
            setIsLoadingAI(true); setAiText("");
            try {
              const res = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, difficulty, maxWords: 20 }) });
              const data = await res.json();
              if (data.text) setAiText(data.text);
            } catch (err) {} finally { setIsLoadingAI(false); }
          }} 
          disabled={isLoadingAI} 
          className={`w-full text-white border-2 border-[#2c2c2c] font-bold py-3 px-4 rounded-xl shadow-[2px_2px_0px_rgba(44,44,44,1)] active:translate-y-[2px] active:translate-x-[2px] transition-all flex justify-center gap-2 ${isLoadingAI ? 'bg-gray-400 cursor-wait shadow-none' : 'bg-[#7B1FA2]'}`}
        >
          <Sparkles size={18} /><span>{isLoadingAI ? "Генерирую..." : "Создать AI текст"}</span>
        </button>
        {aiText && (
          <div className="border-t-2 border-dashed border-gray-200 pt-4 mt-2">
            <div className="bg-[#F7F3E8] p-3 rounded-xl border-2 border-[#2c2c2c] max-h-36 overflow-y-auto text-xs font-medium mb-4 text-[#2c2c2c]">{aiText}</div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => { setTargetWords(aiText.trim().split(/\s+/)); setWordIndex(0); setScore(null); setIsPlaying(true); setActiveScreen('rsvp'); }} className="bg-[#4A90E2] text-white border-2 border-[#2c2c2c] font-bold py-2 rounded-xl text-xs uppercase shadow-[2px_2px_0px_rgba(44,44,44,1)] active:translate-y-[2px] flex flex-col items-center justify-center"><BookOpen size={16} className="mb-1"/>RSVP</button>
              <button onClick={() => { setTargetWords(aiText.trim().split(/\s+/)); setWordIndex(0); setScore(null); setActiveScreen('challenge'); }} className="bg-[#E53935] text-white border-2 border-[#2c2c2c] font-bold py-2 rounded-xl text-xs uppercase shadow-[2px_2px_0px_rgba(44,44,44,1)] active:translate-y-[2px] flex flex-col items-center justify-center"><Zap size={16} className="mb-1"/>Challenge</button>
            </div>
          </div>
        )}
      </div>
    );

    return (
      <div className="flex flex-col h-full w-full max-w-md mx-auto animate-in slide-in-from-right-8 duration-300">
        <header className="flex items-center justify-between mb-8">
          <button onClick={() => setActiveScreen('dashboard')} className="p-2 border-2 border-[#2c2c2c] rounded-full shadow-[2px_2px_0px_rgba(44,44,44,1)] active:translate-y-[2px] bg-white"><ArrowLeft size={20} /></button>
          <h2 className="font-black text-lg uppercase tracking-wide">Свой Текст</h2><div className="w-10"></div>
        </header>
        <div className="bg-white border-2 border-[#2c2c2c] rounded-3xl p-6 shadow-[4px_4px_0px_rgba(44,44,44,1)] flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-2 border-b-2 border-dashed border-gray-200 pb-4">
            <button onClick={() => setActiveIngestTab('Manual')} className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-bold text-sm uppercase transition-all ${activeIngestTab === 'Manual' ? 'bg-[#43A047] text-white border-[#2c2c2c] shadow-[2px_2px_0px_rgba(44,44,44,1)]' : 'bg-gray-100 text-gray-600 border-gray-200 shadow-none'}`}><Upload size={18} /><span>Manual</span></button>
            <button onClick={() => setActiveIngestTab('AI')} className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-bold text-sm uppercase transition-all ${activeIngestTab === 'AI' ? 'bg-[#7B1FA2] text-white border-[#2c2c2c] shadow-[2px_2px_0px_rgba(44,44,44,1)]' : 'bg-gray-100 text-gray-600 border-gray-200 shadow-none'}`}><Sparkles size={18} /><span>Генерация AI</span></button>
          </div>
          {activeIngestTab === 'Manual' ? renderManualTab() : renderAITab()}
        </div>
      </div>
    );
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-start p-6 bg-[#F7F3E8] text-[#2c2c2c] font-sans selection:bg-[#F09433] selection:text-white">
      {activeScreen === 'dashboard' && renderDashboard()}
      {activeScreen === 'rsvp' && renderRSVP()}
      {activeScreen === 'voice' && renderVoice()}
      {activeScreen === 'challenge' && renderChallenge()}
      {activeScreen === 'ingest' && renderIngest()}
    </main>
  );
}