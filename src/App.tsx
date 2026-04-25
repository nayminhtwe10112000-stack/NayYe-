import React, { useState, useEffect, useCallback } from "react";
import { 
  Languages, 
  Wifi, 
  WifiOff, 
  Copy, 
  Check, 
  RotateCcw, 
  Info,
  BookOpen,
  ArrowRightLeft,
  Sparkles,
  Zap,
  HelpCircle,
  Hash,
  X,
  Search,
  Mic,
  MicOff,
  Trash2,
  Volume2,
  LogIn,
  LogOut,
  User as UserIcon
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { convertToMyanglish, NewWord, getPronunciationGuide } from "./services/geminiService";
import { 
  getDictionaryFromFirestore, 
  saveMultipleWordsToFirestore, 
  lookupWord, 
  deleteWordFromFirestore,
  Dictionary
} from "./services/dictionaryService";
import { cn } from "./lib/utils";
import { auth, db } from "./lib/firebase";
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut, type User } from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";

// Web Speech API type definition
interface SpeechRecognitionEvent extends Event {
  results: {
    [key: number]: {
      [key: number]: {
        transcript: string;
      };
    };
  };
}

interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: any) => void;
  onend: () => void;
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [dictionary, setDictionary] = useState<Dictionary>({});
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [newWords, setNewWords] = useState<NewWord[]>([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isConverting, setIsConverting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDictionaryOpen, setIsDictionaryOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [longPressTimer, setLongPressTimer] = useState<NodeJS.Timeout | null>(null);
  const [selectedWord, setSelectedWord] = useState<{ word: string, x: number, y: number } | null>(null);
  const [guideText, setGuideText] = useState("");
  const [isLoadingGuide, setIsLoadingGuide] = useState(false);
  const [isListening, setIsListening] = useState(false);

  // Sync auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        // Create/Update user profile
        await setDoc(doc(db, "users", currentUser.uid), {
          uid: currentUser.uid,
          email: currentUser.email,
          displayName: currentUser.displayName,
          lastActive: serverTimestamp(),
          createdAt: serverTimestamp() // Simplified, in real app check if exists
        }, { merge: true });
        
        syncDictionary();
      } else {
        setDictionary({});
      }
    });
    return () => unsubscribe();
  }, []);

  const syncDictionary = async () => {
    const dict = await getDictionaryFromFirestore();
    setDictionary(dict);
  };

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login Error:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout Error:", error);
    }
  };

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Your browser does not support speech recognition.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "my-MM"; // Myanmar language code
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript;
      setInput(prev => prev + (prev ? " " : "") + transcript);
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error:", event.error);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    setIsListening(true);
    recognition.start();
  };

  // Sync online status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleConvert = useCallback(async (text: string) => {
    if (!text.trim()) {
      setOutput("");
      setNewWords([]);
      return;
    }

    setIsConverting(true);
    try {
      if (isOnline) {
        const existingKeys = Object.keys(dictionary);
        const result = await convertToMyanglish(text, existingKeys);
        setOutput(result.text);
        setNewWords(result.new);
      } else {
        const segments = text.split(/(\s+)/);
        const offlineResult = segments.map(s => {
          if (!s.trim()) return s;
          const mapped = lookupWord(s, dictionary);
          return mapped || s; // As requested, keep original if unknown
        }).join("");
        
        setOutput(offlineResult);
        setNewWords([]);
      }
    } catch (error) {
      console.error("Conversion error:", error);
    } finally {
      setIsConverting(false);
    }
  }, [isOnline, dictionary]);

  // Debounced auto-conversion
  useEffect(() => {
    const timer = setTimeout(() => {
      handleConvert(input);
    }, 800); // 800ms debounce
    return () => clearTimeout(timer);
  }, [input, handleConvert]);

  const handleCopy = async () => {
    if (!output) return;
    navigator.clipboard.writeText(output);
    setCopied(true);
    
    if (newWords.length > 0) {
      await saveMultipleWordsToFirestore(newWords);
      setNewWords([]);
      syncDictionary();
    }

    setTimeout(() => setCopied(false), 2000);
  };

  const handleReset = () => {
    setInput("");
    setOutput("");
    setNewWords([]);
  };

  const startLongPress = () => {
    const timer = setTimeout(() => {
      setIsDictionaryOpen(true);
    }, 600); // 600ms for long press
    setLongPressTimer(timer);
  };

  const endLongPress = () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      setLongPressTimer(null);
    }
  };

  const handleWordClick = async (e: React.MouseEvent, word: string) => {
    e.stopPropagation();
    const cleanWord = word.replace(/[.,!?;:]/g, "");
    if (!cleanWord) return;

    setSelectedWord({ word: cleanWord, x: e.clientX, y: e.clientY });
    setIsLoadingGuide(true);
    try {
      const guide = await getPronunciationGuide(cleanWord);
      setGuideText(guide);
    } catch (error) {
      setGuideText(cleanWord);
    } finally {
      setIsLoadingGuide(false);
    }
  };

  const handleDeleteWord = async (mm: string) => {
    await deleteWordFromFirestore(mm);
    syncDictionary();
  };

  const sortedWords = Object.entries(dictionary)
    .filter(([mm, en]) => 
      mm.toLowerCase().includes(searchQuery.toLowerCase()) || 
      en.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => a[0].localeCompare(b[0]));

  return (
    <div className="min-h-screen bg-[#FDFCF8] text-[#1A1A1A] font-sans selection:bg-[#EEDDCC]" onClick={() => setSelectedWord(null)}>
      {/* Pronunciation Tooltip */}
      <AnimatePresence>
        {selectedWord && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            style={{ 
              position: 'fixed', 
              left: Math.min(selectedWord.x, window.innerWidth - 200), 
              top: selectedWord.y - 80,
              zIndex: 1000
            }}
            className="bg-[#1A1A1A] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-white/10"
          >
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white">
              <Volume2 size={16} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/50 mb-0.5">Pronunciation</p>
              {isLoadingGuide ? (
                <div className="h-4 w-20 bg-white/10 animate-pulse rounded" />
              ) : (
                <p className="text-sm font-bold lowercase tracking-wide italic">{guideText}</p>
              )}
            </div>
            <div className="absolute bottom-[-6px] left-1/2 -translate-x-1/2 w-3 h-3 bg-[#1A1A1A] rotate-45 border-r border-b border-white/10" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dictionary Modal */}
      <AnimatePresence>
        {isDictionaryOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDictionaryOpen(false)}
              className="absolute inset-0 bg-[#1A1A1A]/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-lg rounded-[40px] shadow-2xl relative overflow-hidden flex flex-col max-h-[80vh] border border-[#E6E2D3]"
            >
              <div className="px-8 py-6 border-b border-[#E6E2D3] flex items-center justify-between bg-[#F9F8F3]">
                <div className="flex items-center gap-2 text-[#5A5A40]">
                  <BookOpen size={20} />
                  <h3 className="font-bold text-lg">Local Dictionary</h3>
                </div>
                <button 
                  onClick={() => setIsDictionaryOpen(false)}
                  className="w-10 h-10 rounded-full hover:bg-[#F0EEE4] flex items-center justify-center text-[#706B5C] transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 border-b border-[#E6E2D3]">
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#A8A494]" size={18} />
                  <input 
                    type="text"
                    placeholder="Search words..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-[#F9F8F3] border border-[#E6E2D3] rounded-2xl outline-none focus:border-[#5A5A40] transition-colors font-medium text-sm"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-3 custom-scrollbar">
                {sortedWords.length > 0 ? (
                  sortedWords.map(([mm, en]) => (
                    <div 
                      key={mm} 
                      className="group flex items-center justify-between p-4 bg-[#FDFCF8] border border-[#E6E2D3] rounded-2xl hover:bg-[#F9F8F3] transition-all"
                    >
                      <div className="flex flex-col">
                        <span className="font-bold text-[#1A1A1A]">{mm}</span>
                        <span className="text-sm italic text-[#5A5A40] font-medium lowercase tracking-wide">{en}</span>
                      </div>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteWord(mm);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-2 text-[#706B5C] hover:text-red-500 hover:bg-red-50/50 rounded-xl transition-all"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="py-20 text-center opacity-20">
                    <BookOpen size={48} className="mx-auto mb-4" />
                    <p className="font-bold">No words found</p>
                  </div>
                )}
              </div>

              <div className="p-6 bg-[#F9F8F3] border-t border-[#E6E2D3] text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#A8A494]">
                  {sortedWords.length} items listed
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Header */}
      <header className="fixed top-0 w-full bg-[#FDFCF8]/80 backdrop-blur-md border-b border-[#E6E2D3] z-50">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[#5A5A40] rounded-lg flex items-center justify-center text-white">
              <Languages size={18} />
            </div>
            <span className="font-bold text-lg tracking-tight">Myan-Myanglish</span>
          </div>

          <div className="flex items-center gap-4">
            <div className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors",
              isOnline ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"
            )}>
              {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
              {isOnline ? "Online" : "Offline Mode"}
            </div>
            <div 
              onPointerDown={startLongPress}
              onPointerUp={endLongPress}
              onPointerLeave={endLongPress}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0EEE4] text-[#706B5C] text-[11px] font-bold uppercase tracking-wider cursor-help select-none active:scale-95 transition-all"
              title="Long press to view dictionary"
            >
              <BookOpen size={12} />
              {Object.keys(dictionary).length} Words
            </div>
            
            {user ? (
              <div className="flex items-center gap-3">
                <div className="flex flex-col items-end hidden sm:flex">
                  <span className="text-[10px] font-bold text-[#1A1A1A] leading-tight">{user.displayName}</span>
                  <button 
                    onClick={handleLogout}
                    className="text-[9px] font-bold text-[#A8A494] hover:text-[#5A5A40] transition-colors flex items-center gap-1"
                  >
                    Logout <LogOut size={10} />
                  </button>
                </div>
                {user.photoURL ? (
                  <img src={user.photoURL} alt="Profile" className="w-8 h-8 rounded-full border border-[#E6E2D3]" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#F0EEE4] flex items-center justify-center text-[#706B5C]">
                    <UserIcon size={16} />
                  </div>
                )}
              </div>
            ) : (
              <button 
                onClick={handleLogin}
                className="flex items-center gap-2 px-4 py-1.5 bg-[#5A5A40] text-white rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-[#444430] transition-all"
              >
                <LogIn size={14} />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="pt-24 pb-12 px-6 max-w-4xl mx-auto">
        <div className="space-y-8">
          {/* Hero Section */}
          <section className="text-center space-y-3">
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              Myanmar to Myanglish <span className="text-[#5A5A40]">Converter</span>
            </h1>
            <p className="text-[#706B5C] text-sm md:text-base max-w-lg mx-auto leading-relaxed">
              Fast, phonetic conversion using AI when online, or your growing local dictionary when offline.
            </p>
          </section>

          {/* Converter Core */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative">
            {/* Input Card */}
            <div className="bg-white border boundary-[#E6E2D3] rounded-3xl shadow-sm overflow-hidden flex flex-col h-[100px]">
              <div className="px-5 py-2 border-b border-[#E6E2D3] bg-[#F9F8F3] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-[#706B5C]">Input</span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); startListening(); }}
                    className={cn(
                      "p-1.5 rounded-lg transition-all",
                      isListening ? "bg-red-100 text-red-600 animate-pulse" : "text-[#706B5C] hover:bg-[#F0EEE4] hover:text-[#5A5A40]"
                    )}
                    title={isListening ? "Listening..." : "Voice Input"}
                  >
                    {isListening ? <MicOff size={12} /> : <Mic size={12} />}
                  </button>
                </div>
                <button onClick={handleReset} className="text-[#706B5C] hover:text-[#1A1A1A] transition-colors">
                  <RotateCcw size={12} />
                </button>
              </div>
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="မင်္ဂလာပါ..."
                className="flex-1 px-5 py-3 outline-none resize-none bg-transparent text-sm leading-relaxed placeholder:opacity-30 overflow-y-auto custom-scrollbar"
              />
            </div>

            {/* Output Card */}
            <div className="bg-white border border-[#E6E2D3] rounded-3xl shadow-sm overflow-hidden flex flex-col h-[100px]">
              <div className="px-5 py-2 border-b border-[#E6E2D3] bg-[#F9F8F3] flex items-center justify-between">
                <span className="text-[9px] font-bold uppercase tracking-widest text-[#706B5C]">Output</span>
                <button 
                  onClick={(e) => { e.stopPropagation(); handleCopy(); }}
                  disabled={!output}
                  className="flex items-center gap-1.5 text-[#5A5A40] font-bold text-[9px] uppercase tracking-wider hover:opacity-70 transition-all disabled:opacity-30"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="flex-1 px-5 py-3 overflow-y-auto bg-transparent prose prose-neutral max-w-none flex items-start">
                {isConverting ? (
                  <div className="h-full flex items-center justify-center opacity-30 w-full">
                    <Sparkles size={16} className="animate-pulse" />
                  </div>
                ) : output ? (
                  <p className="text-sm leading-relaxed font-bold flex flex-wrap gap-x-1.5">
                    {output.split(/(\s+)/).map((segment, i) => {
                      if (!segment.trim()) return <span key={i}>{segment}</span>;
                      return (
                        <span 
                          key={i} 
                          onClick={(e) => handleWordClick(e, segment)}
                          className="hover:text-[#5A5A40] decoration-[#5A5A40] hover:underline underline-offset-4 cursor-help transition-all"
                        >
                          {segment}
                        </span>
                      );
                    })}
                  </p>
                ) : (
                  <p className="text-sm leading-relaxed text-[#D2D0C5] italic">Result will appear here...</p>
                )}
              </div>
            </div>
          </div>

          {/* Word suggestions hidden by removal of manual buttons */}

          <AnimatePresence>
            {newWords.length > 0 && (
              <motion.section 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="bg-[#F0EEE4] rounded-[32px] p-8 border border-[#E6E2D3]"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#5A5A40]">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold">New mappings identified</h3>
                    <p className="text-xs text-[#706B5C] font-medium">These will be added to your local dictionary on copy.</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {newWords.map((word, i) => (
                    <div key={i} className="bg-white px-4 py-3 rounded-2xl border border-[#E6E2D3] shadow-sm flex flex-col gap-1">
                      <span className="text-xs font-bold text-[#706B5C] truncate">{word.mm}</span>
                      <span className="text-sm font-black text-[#1A1A1A] truncate lowercase italic">{word.en}</span>
                    </div>
                  ))}
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Info Section */}
          {!output && !isConverting && (
            <motion.section 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              <div className="p-6 rounded-[28px] border border-[#E6E2D3] bg-white/50 space-y-3">
                <div className="w-9 h-9 rounded-full bg-[#5A5A40]/10 text-[#5A5A40] flex items-center justify-center">
                  <Wifi size={18} />
                </div>
                <h4 className="font-bold text-sm">Online Intelligence</h4>
                <p className="text-xs text-[#706B5C] leading-relaxed">
                  Uses Gemini AI to understand context and provide the most natural Myanglish conversion.
                </p>
              </div>
              <div className="p-6 rounded-[28px] border border-[#E6E2D3] bg-white/50 space-y-3">
                <div className="w-9 h-9 rounded-full bg-[#5A5A40]/10 text-[#5A5A40] flex items-center justify-center">
                  <WifiOff size={18} />
                </div>
                <h4 className="font-bold text-sm">Offline Capability</h4>
                <p className="text-xs text-[#706B5C] leading-relaxed">
                  Automatically falls back to your local word dictionary when internet is unavailable.
                </p>
              </div>
              <div className="p-6 rounded-[28px] border border-[#E6E2D3] bg-white/50 space-y-3">
                <div className="w-9 h-9 rounded-full bg-[#5A5A40]/10 text-[#5A5A40] flex items-center justify-center">
                  <Hash size={18} />
                </div>
                <h4 className="font-bold text-sm">Persistent Learning</h4>
                <p className="text-xs text-[#706B5C] leading-relaxed">
                  Every time you copy a result, the app learns the new words to improve future conversions.
                </p>
              </div>
            </motion.section>
          )}
        </div>
      </main>

      <footer className="py-12 border-t border-[#E6E2D3] text-center">
        <div className="flex items-center justify-center gap-6 mb-4">
          <button className="text-[#706B5C] hover:text-[#1A1A1A] transition-colors"><Info size={18}/></button>
          <button className="text-[#706B5C] hover:text-[#1A1A1A] transition-colors"><HelpCircle size={18}/></button>
        </div>
        <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#A8A494]">
          &copy; 2026 Myan-Myanglish Logic Engine
        </p>
      </footer>
    </div>
  );
}
