// Boya Chinese Master - Main Application Logic
// Complete 30 Lessons from Peking University Press Boya Chinese Elementary Starter 1

(function() {
  'use strict';

  // --- LOCAL STORAGE KEYS ---
  const STORAGE_KEY_LEARNED = 'boya_master_learned_v2';
  const STORAGE_KEY_LESSON = 'boya_master_lesson_v2';
  const STORAGE_KEY_RATE = 'boya_master_rate_v2';
  const STORAGE_KEY_PINYIN = 'boya_master_dlg_pinyin_v2';
  const STORAGE_KEY_VI = 'boya_master_dlg_vi_v2';
  const STORAGE_KEY_HANZI = 'boya_master_dlg_hanzi_v2';
  const STORAGE_KEY_VOICE_URI = 'boya_master_voice_uri_v2';
  const STORAGE_KEY_AUDIO_MODE = 'boya_master_audio_mode_v2';
  const STORAGE_KEY_BOOK = 'boya_master_active_book_v2';

  // --- APPLICATION STATE ---
  let state = {
    activeTab: 'roadmap', // 'roadmap' | 'dialogue' | 'speaking' | 'notebook' | 'flashcard' | 'sentences' | 'quiz'
    currentBook: localStorage.getItem(STORAGE_KEY_BOOK) || 'boya1', // 'boya1' | 'boya2'
    selectedLessonId: Number(localStorage.getItem(STORAGE_KEY_LESSON)) || 1,
    learnedWords: new Set(JSON.parse(localStorage.getItem(STORAGE_KEY_LEARNED) || '["w1_1", "w1_2"]')),
    speechRate: Number(localStorage.getItem(STORAGE_KEY_RATE)) || 0.85,

    // Audio & Speech Synthesis Engine State
    audioSourceMode: localStorage.getItem(STORAGE_KEY_AUDIO_MODE) || 'auto', // 'auto' | 'speech_synthesis' | 'online_hd'
    preferredVoiceURI: localStorage.getItem(STORAGE_KEY_VOICE_URI) || '',
    isVoiceModalOpen: false,

    // Dialogue Shadowing & Reading State
    showDialoguePinyin: localStorage.getItem(STORAGE_KEY_PINYIN) !== 'false',
    showDialogueVi: localStorage.getItem(STORAGE_KEY_VI) !== 'false',
    showDialogueHanzi: localStorage.getItem(STORAGE_KEY_HANZI) !== 'false',
    playingDialogueIndex: null, // index of active playing line
    isAutoPlayingDialogue: false,
    activeDialogueLineSpeakingIdx: null,
    dialogueSpeakingScores: {},
    dialogueSpokenTexts: {},
    dialogueRecordedAudios: {},
    isShadowingModeActive: false,

    // Speaking Practice State
    activeDrillId: null,
    isRecognizingSpeech: false,
    liveSpokenText: '',
    recognizedSpokenText: {},
    speakingScore: {},
    isRecordingAudio: false,
    recordedAudioUrls: {},

    // Notebook filters
    notebookSearch: '',
    notebookFilter: 'all', // 'all' | 'learned' | 'unlearned'
    notebookLessonFilter: 'current', // 'current' | 'all'

    // Flashcard
    fcMode: 'lesson', // 'lesson' | 'all' | 'unlearned'
    fcIndex: 0,
    fcFlipped: false,
    fcAutoPlay: true,
    fcDeck: [],
    fcSpeakingWordId: null,
    fcRecognizedText: {},
    fcSpeakingScore: {},
    fcRecordedAudioUrls: {},

    // Quiz
    quizMode: 'lesson', // 'lesson' | 'comprehensive'
    quizIndex: 0,
    quizSelectedAnswer: null,
    quizSubmitted: false,
    quizScore: 0,
    quizFinished: false,
    quizQuestions: [],

    // Hanzi Radical & Stroke Writing Modal
    hanziModalWord: null,
    hanziModalCharIdx: 0,
    hanziWritingMode: 'animate', // 'animate' | 'quiz'
    hanziStrokeCount: null,
    hanziQuizStatus: ''
  };

  // --- SAVE STATE ---
  function saveState() {
    localStorage.setItem(STORAGE_KEY_LESSON, String(state.selectedLessonId));
    localStorage.setItem(STORAGE_KEY_LEARNED, JSON.stringify(Array.from(state.learnedWords)));
    localStorage.setItem(STORAGE_KEY_RATE, String(state.speechRate));
    localStorage.setItem(STORAGE_KEY_PINYIN, String(state.showDialoguePinyin));
    localStorage.setItem(STORAGE_KEY_VI, String(state.showDialogueVi));
    localStorage.setItem(STORAGE_KEY_HANZI, String(state.showDialogueHanzi));
    localStorage.setItem(STORAGE_KEY_VOICE_URI, state.preferredVoiceURI);
    localStorage.setItem(STORAGE_KEY_AUDIO_MODE, state.audioSourceMode);
    localStorage.setItem(STORAGE_KEY_BOOK, state.currentBook);
  }

  // --- AUDIO & WEB SPEECH SYNTHESIS ENGINE ---
  let speechVoices = [];
  let currentAudioPlayer = null;

  function loadSpeechVoices() {
    if ('speechSynthesis' in window) {
      speechVoices = window.speechSynthesis.getVoices() || [];
    }
  }

  if ('speechSynthesis' in window) {
    loadSpeechVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      loadSpeechVoices();
      renderVoiceIndicator();
    };
  }

  function getChineseVoices() {
    loadSpeechVoices();
    const voices = speechVoices.length > 0 ? speechVoices : (window.speechSynthesis ? window.speechSynthesis.getVoices() : []);
    return voices.filter(v => {
      const lang = (v.lang || '').toLowerCase().replace('_', '-');
      const name = (v.name || '').toLowerCase();
      return lang.startsWith('zh') ||
             lang.startsWith('cmn') ||
             lang.startsWith('zho') ||
             name.includes('chinese') ||
             name.includes('mandarin') ||
             name.includes('xiaoxiao') ||
             name.includes('yunxi') ||
             name.includes('huihui') ||
             name.includes('yaoyao') ||
             name.includes('tingting') ||
             name.includes('kangkang') ||
             name.includes('zhiwei') ||
             name.includes('普通话') ||
             name.includes('國語') ||
             name.includes('国语');
    });
  }

  function getBestChineseVoice() {
    const chVoices = getChineseVoices();
    if (chVoices.length === 0) return null;

    if (state.preferredVoiceURI) {
      const match = chVoices.find(v => v.voiceURI === state.preferredVoiceURI || v.name === state.preferredVoiceURI);
      if (match) return match;
    }

    const naturalMainland = chVoices.find(v => {
      const lang = (v.lang || '').toLowerCase().replace('_', '-');
      const name = v.name || '';
      return (lang === 'zh-cn' || lang === 'zh-cmn-hans-cn') &&
             (name.includes('Online') || name.includes('Natural') || name.includes('Google') || name.includes('Xiaoxiao') || name.includes('Yunxi'));
    });
    if (naturalMainland) return naturalMainland;

    const standardMainland = chVoices.find(v => {
      const lang = (v.lang || '').toLowerCase().replace('_', '-');
      return lang === 'zh-cn' || lang === 'zh-cmn-hans-cn';
    });
    if (standardMainland) return standardMainland;

    return chVoices[0];
  }

  function cleanChineseText(text) {
    if (!text) return '';
    return text
      .replace(/[\(\)（）\[\]【】]/g, ' ')
      .replace(/[A-Za-z0-9_]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function playAudio(text, rate = state.speechRate, onEndCallback = null) {
    const cleanText = cleanChineseText(text);
    if (!cleanText) {
      if (onEndCallback) onEndCallback();
      return;
    }

    stopAudio(false);

    const chVoice = getBestChineseVoice();
    const shouldUseSpeechSynthesis = (state.audioSourceMode === 'speech_synthesis') || 
                                     (state.audioSourceMode === 'auto' && chVoice !== null);

    if (shouldUseSpeechSynthesis && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'zh-CN';
      utterance.rate = rate;
      utterance.pitch = 1.0;

      if (chVoice) {
        utterance.voice = chVoice;
      }

      let hasFinished = false;
      const finish = () => {
        if (!hasFinished) {
          hasFinished = true;
          if (onEndCallback) onEndCallback();
        }
      };

      utterance.onend = finish;
      utterance.onerror = (e) => {
        console.warn('SpeechSynthesis error, falling back to Online HD Audio:', e);
        playOnlineAudio(cleanText, rate, finish);
      };

      window.speechSynthesis.speak(utterance);
    } else {
      playOnlineAudio(cleanText, rate, onEndCallback);
    }
  }

  function playOnlineAudio(cleanText, rate, onEndCallback) {
    try {
      const audioUrl = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(cleanText)}&le=zh`;
      const audio = new Audio(audioUrl);
      audio.playsInline = true;
      audio.volume = 1.0;
      currentAudioPlayer = audio;
      audio.playbackRate = rate;

      let hasEnded = false;
      const handleEnd = () => {
        if (!hasEnded) {
          hasEnded = true;
          currentAudioPlayer = null;
          if (onEndCallback) onEndCallback();
        }
      };

      audio.onended = handleEnd;
      audio.onerror = () => {
        const googleUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=zh-CN&client=tw-ob&q=${encodeURIComponent(cleanText)}`;
        const gAudio = new Audio(googleUrl);
        gAudio.playsInline = true;
        gAudio.volume = 1.0;
        currentAudioPlayer = gAudio;
        gAudio.playbackRate = rate;
        gAudio.onended = handleEnd;
        gAudio.onerror = handleEnd;
        gAudio.play().catch(() => handleEnd());
      };

      audio.play().catch((err) => {
        console.warn('Audio playback prevented:', err);
        handleEnd();
      });
    } catch(err) {
      console.error('Play audio error:', err);
      if (onEndCallback) onEndCallback();
    }
  }

  function stopAudio(updateUI = true) {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (currentAudioPlayer) {
      currentAudioPlayer.pause();
      currentAudioPlayer = null;
    }
    if (updateUI) {
      state.isAutoPlayingDialogue = false;
      state.playingDialogueIndex = null;
      render();
    }
  }

  // --- SPEECH RECOGNITION & RECORDING (ZH-CN) ---
  let speechRecognizer = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let isSpeakingActive = false;
  let speakingTimerInterval = null;
  let speakingSeconds = 0;
  let activeSpeakingTarget = '';
  let activeSpeakingDrillId = null;
  let accumulatedSessionText = '';
  let currentInterimText = '';
  let activeMediaStream = null;

  function initSpeechRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return null;
    const rec = new SpeechRec();
    rec.lang = 'zh-CN';
    // Continuous = true allows student to speak naturally with pauses without premature cutoff
    rec.continuous = true;
    // InterimResults = true streams live speech updates directly to the UI
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    return rec;
  }

  function calculatePronunciationScore(spoken, target) {
    if (!spoken || !target) return 0;
    const cleanSpoken = spoken.replace(/[^\u4e00-\u9fa5]/g, '');
    const cleanTarget = target.replace(/[^\u4e00-\u9fa5]/g, '');
    if (!cleanSpoken || !cleanTarget) return 0;

    let targetFreq = {};
    for (let c of cleanTarget) {
      targetFreq[c] = (targetFreq[c] || 0) + 1;
    }
    let matched = 0;
    for (let c of cleanSpoken) {
      if (targetFreq[c] && targetFreq[c] > 0) {
        matched++;
        targetFreq[c]--;
      }
    }
    const baseScore = Math.round((matched / cleanTarget.length) * 100);
    const lengthPenalty = Math.max(0, cleanSpoken.length - cleanTarget.length) * 4;
    return Math.max(0, Math.min(100, baseScore - lengthPenalty));
  }

  // --- SVG ICONS ---
  const ICONS = {
    compass: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/></svg>`,
    chat: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>`,
    mic: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"/></svg>`,
    book: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>`,
    layers: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/></svg>`,
    message: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"/></svg>`,
    award: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/></svg>`,
    volume: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"/></svg>`,
    check: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`,
    play: `<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`,
    pause: `<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`,
    refresh: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>`,
    chevronLeft: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>`,
    chevronRight: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>`,
    search: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>`,
    eye: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>`,
    eyeOff: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"/></svg>`,
    settings: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>`,
    close: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>`
  };

  const SPEAKER_COLORS = {
    '大卫': { bg: 'bg-blue-900/60', text: 'text-blue-300', border: 'border-blue-600/50' },
    '玛丽': { bg: 'bg-pink-900/60', text: 'text-pink-300', border: 'border-pink-600/50' },
    '李军': { bg: 'bg-emerald-900/60', text: 'text-emerald-300', border: 'border-emerald-600/50' },
    '张红': { bg: 'bg-amber-900/60', text: 'text-amber-300', border: 'border-amber-600/50' },
    '王老师': { bg: 'bg-purple-900/60', text: 'text-purple-300', border: 'border-purple-600/50' },
    '刘老师': { bg: 'bg-purple-900/60', text: 'text-purple-300', border: 'border-purple-600/50' },
    '中村': { bg: 'bg-teal-900/60', text: 'text-teal-300', border: 'border-teal-600/50' },
    '售货员': { bg: 'bg-orange-900/60', text: 'text-orange-300', border: 'border-orange-600/50' }
  };

  function getSpeakerStyle(speaker) {
    return SPEAKER_COLORS[speaker] || { bg: 'bg-slate-800', text: 'text-slate-300', border: 'border-slate-700' };
  }

  function getActiveCourseData() {
    if (state.currentBook === 'boya2' && window.BOYA_DATA_2) {
      return window.BOYA_DATA_2;
    }
    return window.BOYA_DATA || { lessons: [], units: [] };
  }

  function getCurrentLesson() {
    const course = getActiveCourseData();
    return course.lessons.find(l => l.id === state.selectedLessonId) || course.lessons[0] || {};
  }

  function getTotalWordsCount() {
    return getActiveCourseData().lessons.reduce((acc, l) => acc + (l.words ? l.words.length : 0), 0);
  }

  function getTotalLessonsCount() {
    const course = getActiveCourseData();
    return course && course.lessons ? course.lessons.length : (state.currentBook === 'boya2' ? 25 : 30);
  }

  // --- ACTIONS (EXPOSED TO WINDOW) ---
  window.switchBook = function(bookId) {
    if (state.currentBook === bookId) return;
    state.currentBook = bookId;
    state.selectedLessonId = 1;
    saveState();
    if (typeof isSpeakingActive !== 'undefined' && isSpeakingActive) {
      if (window.stopDialogueSpeaking) window.stopDialogueSpeaking();
      if (window.stopFlashcardSpeaking) window.stopFlashcardSpeaking();
      if (window.stopSpeakingPractice) window.stopSpeakingPractice();
    }
    if (state.activeTab === 'flashcard') {
      buildFlashcardDeck();
    } else if (state.activeTab === 'quiz') {
      buildQuizQuestions();
    }
    render();
  };

  window.switchTab = function(tabName) {
    if (isSpeakingActive) {
      if (window.stopDialogueSpeaking) window.stopDialogueSpeaking();
      if (window.stopFlashcardSpeaking) window.stopFlashcardSpeaking();
      if (window.stopSpeakingPractice) window.stopSpeakingPractice();
    }
    state.activeTab = tabName;
    if (tabName === 'flashcard') {
      buildFlashcardDeck();
    } else if (tabName === 'quiz') {
      buildQuizQuestions();
    }
    render();
    if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  let fcTouchStartX = 0;
  let fcTouchStartY = 0;
  window.handleFcTouchStart = function(e) {
    if (e.changedTouches && e.changedTouches.length > 0) {
      fcTouchStartX = e.changedTouches[0].clientX;
      fcTouchStartY = e.changedTouches[0].clientY;
    }
  };
  window.handleFcTouchEnd = function(e) {
    if (!e.changedTouches || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - fcTouchStartX;
    const dy = e.changedTouches[0].clientY - fcTouchStartY;
    // Chỉ xử lý vuốt ngang rõ ràng (tránh nhầm với cuộn dọc)
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0 && window.nextFlashcard) {
        window.nextFlashcard();
      } else if (dx > 0 && window.prevFlashcard) {
        window.prevFlashcard();
      }
    }
  };

  window.selectLesson = function(lessonId) {
    if (isSpeakingActive) {
      if (window.stopDialogueSpeaking) window.stopDialogueSpeaking();
      if (window.stopFlashcardSpeaking) window.stopFlashcardSpeaking();
      if (window.stopSpeakingPractice) window.stopSpeakingPractice();
    }
    state.selectedLessonId = Number(lessonId);
    state.fcIndex = 0;
    state.fcFlipped = false;
    state.quizIndex = 0;
    state.quizFinished = false;
    state.quizScore = 0;
    state.quizSubmitted = false;
    state.playingDialogueIndex = null;
    state.isAutoPlayingDialogue = false;
    state.activeDrillId = null;
    state.isRecognizingSpeech = false;
    saveState();
    if (state.activeTab === 'flashcard') buildFlashcardDeck();
    if (state.activeTab === 'quiz') buildQuizQuestions();
    render();
  };

  window.prevLesson = function() {
    if (state.selectedLessonId > 1) {
      window.selectLesson(state.selectedLessonId - 1);
    }
  };

  window.nextLesson = function() {
    if (state.selectedLessonId < getTotalLessonsCount()) {
      window.selectLesson(state.selectedLessonId + 1);
    }
  };

  window.toggleWordLearned = function(wordId) {
    if (state.learnedWords.has(wordId)) {
      state.learnedWords.delete(wordId);
    } else {
      state.learnedWords.add(wordId);
    }
    saveState();
    render();
  };

  window.setSpeechRate = function(rate) {
    state.speechRate = Number(rate);
    saveState();
    render();
  };

  window.playSpeech = function(text, rate) {
    playAudio(text, rate || state.speechRate);
  };

  // --- VOICE SETTINGS ACTIONS ---
  window.openVoiceModal = function() {
    state.isVoiceModalOpen = true;
    render();
  };

  window.closeVoiceModal = function() {
    state.isVoiceModalOpen = false;
    render();
  };

  window.setAudioSourceMode = function(mode) {
    state.audioSourceMode = mode;
    saveState();
    render();
  };

  window.setPreferredVoice = function(voiceURI) {
    state.preferredVoiceURI = voiceURI;
    saveState();
    render();
  };

  window.testChineseVoice = function() {
    playAudio('你好！欢迎使用博雅汉语学习系统。', state.speechRate);
  };

  // --- DIALOGUE ACTIONS ---
  window.toggleDialoguePinyin = function() {
    state.showDialoguePinyin = !state.showDialoguePinyin;
    saveState();
    render();
  };

  window.toggleDialogueVi = function() {
    state.showDialogueVi = !state.showDialogueVi;
    saveState();
    render();
  };

  window.toggleDialogueHanzi = function() {
    state.showDialogueHanzi = !state.showDialogueHanzi;
    saveState();
    render();
  };

  window.toggleShadowingMode = function() {
    state.isShadowingModeActive = !state.isShadowingModeActive;
    render();
  };

  // --- DIALOGUE SPEAKING & SHADOWING ACTIONS ---
  window.startDialogueSpeaking = function(globalIdx, targetHanzi) {
    if (isSpeakingActive) {
      if (window.stopDialogueSpeaking) window.stopDialogueSpeaking();
      if (window.stopFlashcardSpeaking) window.stopFlashcardSpeaking();
      if (window.stopSpeakingPractice) window.stopSpeakingPractice();
    }

    speechRecognizer = initSpeechRecognition();
    if (!speechRecognizer) {
      alert('Trình duyệt của bạn chưa hỗ trợ Web Speech Recognition. Bạn hãy mở trên Google Chrome hoặc Microsoft Edge để nhận diện giọng nói và chấm điểm phát âm tiếng Trung!');
      return;
    }

    isSpeakingActive = true;
    state.activeDialogueLineSpeakingIdx = globalIdx;
    activeSpeakingTarget = targetHanzi;
    accumulatedSessionText = '';
    currentInterimText = '';
    state.liveSpokenText = '';
    speakingSeconds = 0;
    render();

    // Start timer
    if (speakingTimerInterval) clearInterval(speakingTimerInterval);
    speakingTimerInterval = setInterval(() => {
      speakingSeconds++;
      const m = String(Math.floor(speakingSeconds / 60)).padStart(2, '0');
      const s = String(speakingSeconds % 60).padStart(2, '0');
      const timerEl = document.getElementById(`dlg-recording-timer-${globalIdx}`);
      if (timerEl) timerEl.textContent = `${m}:${s}`;
    }, 1000);

    // Start MediaRecorder to capture audio
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        if (!isSpeakingActive) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        activeMediaStream = stream;
        audioChunks = [];
        try {
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = e => {
            if (e.data.size > 0) audioChunks.push(e.data);
          };
          mediaRecorder.onstop = () => {
            const mimeType = (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm';
            const audioBlob = new Blob(audioChunks, { type: mimeType });
            const audioUrl = URL.createObjectURL(audioBlob);
            state.dialogueRecordedAudios[globalIdx] = audioUrl;
            if (activeMediaStream) {
              activeMediaStream.getTracks().forEach(t => t.stop());
              activeMediaStream = null;
            }
            render();
          };
          mediaRecorder.start();
        } catch(err) {
          console.warn('MediaRecorder error:', err);
        }
      }).catch(err => {
        console.warn('Mic error:', err);
      });
    }

    // Start Speech Recognition
    speechRecognizer.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += text;
        } else {
          interimChunk += text;
        }
      }

      if (finalChunk) accumulatedSessionText += finalChunk;
      currentInterimText = interimChunk;
      const combined = (accumulatedSessionText + currentInterimText).trim();
      state.liveSpokenText = combined;

      const liveElem = document.getElementById(`dlg-live-speech-${globalIdx}`);
      if (liveElem) {
        liveElem.textContent = combined || 'Đang ghi âm... Hãy đọc nhại theo câu thoại';
      }
    };

    speechRecognizer.onerror = (event) => {
      console.warn('Speech error:', event.error);
      if (event.error === 'not-allowed') {
        alert('Vui lòng cấp quyền Microphone trên trình duyệt để luyện nói và Shadowing!');
        window.stopDialogueSpeaking();
      }
    };

    // Auto-restart keep-alive: NEVER auto stop until user clicks stop
    speechRecognizer.onend = () => {
      if (isSpeakingActive && state.activeDialogueLineSpeakingIdx === globalIdx) {
        try {
          speechRecognizer.start();
        } catch(e) {
          setTimeout(() => {
            if (isSpeakingActive) {
              try { speechRecognizer.start(); } catch(err) {}
            }
          }, 150);
        }
      }
    };

    try {
      speechRecognizer.start();
    } catch(e) {
      console.warn('Recognition start exception:', e);
    }
  };

  window.stopDialogueSpeaking = function() {
    if (!isSpeakingActive && !state.activeDialogueLineSpeakingIdx) return;

    isSpeakingActive = false;
    const globalIdx = state.activeDialogueLineSpeakingIdx;
    const target = activeSpeakingTarget;

    if (speakingTimerInterval) {
      clearInterval(speakingTimerInterval);
      speakingTimerInterval = null;
    }

    if (speechRecognizer) {
      try { speechRecognizer.stop(); } catch(e) {}
      speechRecognizer = null;
    }

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch(e) {}
    }

    const fullText = (accumulatedSessionText + currentInterimText).trim() || state.liveSpokenText;

    if (globalIdx) {
      if (fullText) {
        state.dialogueSpokenTexts[globalIdx] = fullText;
        state.dialogueSpeakingScores[globalIdx] = calculatePronunciationScore(fullText, target);
      } else if (!state.dialogueSpokenTexts[globalIdx]) {
        state.dialogueSpokenTexts[globalIdx] = '（Chưa ghi nhận rõ âm thanh. Hãy thử phát âm lại gần micro hơn）';
        state.dialogueSpeakingScores[globalIdx] = 0;
      }
    }

    state.activeDialogueLineSpeakingIdx = null;
    state.liveSpokenText = '';
    render();
  };

  window.playDialogueRecordedAudio = function(globalIdx) {
    const url = state.dialogueRecordedAudios[globalIdx];
    if (url) {
      const a = new Audio(url);
      a.play();
    }
  };

  window.autoShadowDialogueLine = function(text, globalIdx) {
    state.playingDialogueIndex = globalIdx;
    render();
    playAudio(text, state.speechRate, () => {
      state.playingDialogueIndex = null;
      render();
      setTimeout(() => {
        window.startDialogueSpeaking(globalIdx, text);
      }, 300);
    });
  };

  window.playDialogueLine = function(text, globalIndex) {
    state.playingDialogueIndex = globalIndex;
    render();
    playAudio(text, state.speechRate, () => {
      if (state.playingDialogueIndex === globalIndex) {
        state.playingDialogueIndex = null;
        render();
      }
    });
  };

  window.startAutoPlayDialogue = function() {
    const curLesson = getCurrentLesson();
    if (!curLesson.dialogues || curLesson.dialogues.length === 0) return;

    let allLines = [];
    curLesson.dialogues.forEach((d, dIdx) => {
      d.lines.forEach((line, lIdx) => {
        allLines.push({ ...line, globalIdx: `${dIdx}_${lIdx}` });
      });
    });

    if (allLines.length === 0) return;

    state.isAutoPlayingDialogue = true;
    let currentLineIdx = 0;

    function playNext() {
      if (!state.isAutoPlayingDialogue) return;
      if (currentLineIdx >= allLines.length) {
        state.isAutoPlayingDialogue = false;
        state.playingDialogueIndex = null;
        render();
        return;
      }

      const item = allLines[currentLineIdx];
      state.playingDialogueIndex = item.globalIdx;
      render();

      playAudio(item.hanzi, state.speechRate, () => {
        if (!state.isAutoPlayingDialogue) return;
        currentLineIdx++;
        setTimeout(playNext, 600);
      });
    }

    playNext();
  };

  window.stopAutoPlayDialogue = function() {
    stopAudio(true);
  };

  // --- SPEAKING PRACTICE ACTIONS (CHỈ DỪNG KHI NGƯỜI DÙNG BẤM NÚT) ---
  window.startSpeakingPractice = function(drillId, targetSample) {
    // Nếu phiên trước đang chạy thì kết thúc an toàn
    if (isSpeakingActive) {
      window.stopSpeakingPractice();
    }

    // 1. Kiểm tra hỗ trợ Web Speech Recognition
    speechRecognizer = initSpeechRecognition();
    if (!speechRecognizer) {
      alert('Trình duyệt của bạn chưa hỗ trợ Web Speech Recognition. Bạn hãy mở trang web trên Google Chrome hoặc Microsoft Edge để nhận diện giọng nói và chấm điểm phát âm tiếng Trung!');
      state.isRecognizingSpeech = false;
      render();
      return;
    }

    // Khởi tạo trạng thái phiên thu âm
    isSpeakingActive = true;
    state.activeDrillId = drillId;
    activeSpeakingDrillId = drillId;
    activeSpeakingTarget = targetSample;
    accumulatedSessionText = '';
    currentInterimText = '';
    state.liveSpokenText = '';
    state.isRecognizingSpeech = true;
    speakingSeconds = 0;
    render();

    // Khởi chạy đồng hồ đếm thời gian thực ghi âm
    if (speakingTimerInterval) clearInterval(speakingTimerInterval);
    speakingTimerInterval = setInterval(() => {
      speakingSeconds++;
      const m = String(Math.floor(speakingSeconds / 60)).padStart(2, '0');
      const s = String(speakingSeconds % 60).padStart(2, '0');
      const timerEl = document.getElementById(`recording-timer-${drillId}`);
      if (timerEl) {
        timerEl.textContent = `${m}:${s}`;
      }
    }, 1000);

    // Đồng thời kích hoạt ghi âm giọng người học qua MediaRecorder (để có thể nghe lại chính mình)
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        if (!isSpeakingActive) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        activeMediaStream = stream;
        audioChunks = [];
        try {
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = e => {
            if (e.data.size > 0) audioChunks.push(e.data);
          };
          mediaRecorder.onstop = () => {
            const mimeType = (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm';
            const audioBlob = new Blob(audioChunks, { type: mimeType });
            const audioUrl = URL.createObjectURL(audioBlob);
            state.recordedAudioUrls[drillId] = audioUrl;
            if (activeMediaStream) {
              activeMediaStream.getTracks().forEach(t => t.stop());
              activeMediaStream = null;
            }
            render();
          };
          mediaRecorder.start();
        } catch(err) {
          console.warn('MediaRecorder init note:', err);
        }
      }).catch(err => {
        console.warn('Microphone stream access note:', err);
      });
    }

    // Xử lý nhận dạng lời nói tiếng Trung
    speechRecognizer.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += text;
        } else {
          interimChunk += text;
        }
      }

      if (finalChunk) {
        accumulatedSessionText += finalChunk;
      }
      currentInterimText = interimChunk;
      const combined = (accumulatedSessionText + currentInterimText).trim();
      state.liveSpokenText = combined;

      // Cập nhật giao diện tức thì
      const liveElem = document.getElementById(`live-speech-${drillId}`);
      if (liveElem) {
        liveElem.textContent = combined || 'Đang ghi âm liên tục... Hãy nói to rõ vào Micro';
      }
    };

    speechRecognizer.onerror = (event) => {
      console.warn('Speech recognition status:', event.error);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        alert('Vui lòng cấp quyền truy cập Microphone trên trình duyệt để luyện nói tiếng Trung!');
        window.stopSpeakingPractice();
      }
      // Không tự ngắt với các cảnh báo tạm thời
    };

    // QUAN TRỌNG NHẤT: Trình duyệt tự đóng kết nối do ngưng nói -> TỰ ĐỘNG KHỞI CHẠY LẠI
    // Tuyệt đối KHÔNG tự dừng cho đến khi người dùng bấm nút Dừng!
    speechRecognizer.onend = () => {
      if (isSpeakingActive && state.activeDrillId === drillId) {
        try {
          speechRecognizer.start();
        } catch(e) {
          setTimeout(() => {
            if (isSpeakingActive) {
              try { speechRecognizer.start(); } catch(err) {}
            }
          }, 150);
        }
      }
    };

    try {
      speechRecognizer.start();
    } catch(e) {
      console.warn('Recognition start exception:', e);
    }
  };

  window.stopSpeakingPractice = function() {
    if (!isSpeakingActive && !state.isRecognizingSpeech) return;
    
    // Đánh dấu người dùng đã chủ động bấm dừng
    isSpeakingActive = false;

    // Tắt bộ đếm giây
    if (speakingTimerInterval) {
      clearInterval(speakingTimerInterval);
      speakingTimerInterval = null;
    }

    // Dừng nhận diện AI
    if (speechRecognizer) {
      try { speechRecognizer.stop(); } catch(e) {}
      speechRecognizer = null;
    }

    // Dừng thu âm file âm thanh
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch(e) {}
    }

    const drillId = state.activeDrillId || activeSpeakingDrillId;
    const target = activeSpeakingTarget;
    const fullText = (accumulatedSessionText + currentInterimText).trim() || state.liveSpokenText;

    if (drillId) {
      if (fullText) {
        state.recognizedSpokenText[drillId] = fullText;
        state.speakingScore[drillId] = calculatePronunciationScore(fullText, target);
      } else if (!state.recognizedSpokenText[drillId]) {
        state.recognizedSpokenText[drillId] = '（Chưa ghi nhận rõ âm thanh. Hãy thử nói lại gần micro hơn）';
        state.speakingScore[drillId] = 0;
      }
    }

    state.isRecognizingSpeech = false;
    state.liveSpokenText = '';
    render();
  };

  window.startRecordingSelf = function(drillId) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert('Trình duyệt chưa hỗ trợ ghi âm qua mediaDevices.');
      return;
    }

    navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      activeMediaStream = stream;
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = e => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };
      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
        const audioUrl = URL.createObjectURL(audioBlob);
        state.recordedAudioUrls[drillId] = audioUrl;
        state.isRecordingAudio = false;
        if (activeMediaStream) {
          activeMediaStream.getTracks().forEach(t => t.stop());
          activeMediaStream = null;
        }
        render();
      };
      mediaRecorder.start();
      state.isRecordingAudio = true;
      state.activeDrillId = drillId;
      render();
    }).catch(err => {
      console.error('Mic access error:', err);
      alert('Không thể kết nối Micro. Hãy kiểm tra cài đặt Micro trên máy tính!');
    });
  };

  window.stopRecordingSelf = function() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
  };

  window.playRecordedAudio = function(drillId) {
    const url = state.recordedAudioUrls[drillId];
    if (url) {
      const a = new Audio(url);
      a.play();
    }
  };

  // --- NOTEBOOK ACTIONS ---
  window.setNotebookSearch = function(q) {
    state.notebookSearch = q;
    render();
  };

  window.setNotebookFilter = function(filter) {
    state.notebookFilter = filter;
    render();
  };

  window.setNotebookLessonFilter = function(mode) {
    state.notebookLessonFilter = mode;
    render();
  };

  // --- FLASHCARD ACTIONS ---
  function buildFlashcardDeck() {
    let deck = [];
    if (state.fcMode === 'lesson') {
      const curLesson = getCurrentLesson();
      deck = (curLesson.words || []).map(w => ({ ...w, lessonId: curLesson.id, lessonTitle: curLesson.title }));
    } else if (state.fcMode === 'all') {
      getActiveCourseData().lessons.forEach(l => {
        if (l.words) {
          l.words.forEach(w => deck.push({ ...w, lessonId: l.id, lessonTitle: l.title }));
        }
      });
    } else if (state.fcMode === 'unlearned') {
      getActiveCourseData().lessons.forEach(l => {
        if (l.words) {
          l.words.forEach(w => {
            if (!state.learnedWords.has(w.id)) {
              deck.push({ ...w, lessonId: l.id, lessonTitle: l.title });
            }
          });
        }
      });
    }
    state.fcDeck = deck;
    state.fcIndex = 0;
    state.fcFlipped = false;
  }

  window.setFlashcardMode = function(mode) {
    if (isSpeakingActive) window.stopFlashcardSpeaking();
    state.fcMode = mode;
    buildFlashcardDeck();
    render();
  };

  window.flipFlashcard = function() {
    state.fcFlipped = !state.fcFlipped;
    render();
  };

  window.prevFlashcard = function() {
    if (isSpeakingActive) window.stopFlashcardSpeaking();
    if (state.fcDeck.length === 0) return;
    state.fcIndex = (state.fcIndex - 1 + state.fcDeck.length) % state.fcDeck.length;
    state.fcFlipped = false;
    render();
    if (state.fcAutoPlay && state.fcDeck[state.fcIndex]) {
      playAudio(state.fcDeck[state.fcIndex].hanzi);
    }
  };

  window.nextFlashcard = function() {
    if (isSpeakingActive) window.stopFlashcardSpeaking();
    if (state.fcDeck.length === 0) return;
    state.fcIndex = (state.fcIndex + 1) % state.fcDeck.length;
    state.fcFlipped = false;
    render();
    if (state.fcAutoPlay && state.fcDeck[state.fcIndex]) {
      playAudio(state.fcDeck[state.fcIndex].hanzi);
    }
  };

  window.toggleFcAutoPlay = function() {
    state.fcAutoPlay = !state.fcAutoPlay;
    render();
  };

  window.toggleFlashcardLearned = function(wordId) {
    window.toggleWordLearned(wordId);
  };

  // --- FLASHCARD SPEAKING PRACTICE (LUYỆN NÓI TỪNG TỪ VỰNG) ---
  window.startFlashcardSpeaking = function(wordId, targetHanzi) {
    if (isSpeakingActive) {
      window.stopFlashcardSpeaking();
      window.stopSpeakingPractice();
    }

    speechRecognizer = initSpeechRecognition();
    if (!speechRecognizer) {
      alert('Trình duyệt của bạn chưa hỗ trợ Web Speech Recognition. Bạn hãy mở trên Google Chrome hoặc Microsoft Edge để nhận diện giọng nói và chấm điểm phát âm tiếng Trung!');
      return;
    }

    isSpeakingActive = true;
    state.fcSpeakingWordId = wordId;
    activeSpeakingTarget = targetHanzi;
    accumulatedSessionText = '';
    currentInterimText = '';
    state.liveSpokenText = '';
    speakingSeconds = 0;
    render();

    // Start timer
    if (speakingTimerInterval) clearInterval(speakingTimerInterval);
    speakingTimerInterval = setInterval(() => {
      speakingSeconds++;
      const m = String(Math.floor(speakingSeconds / 60)).padStart(2, '0');
      const s = String(speakingSeconds % 60).padStart(2, '0');
      const timerEl = document.getElementById(`fc-recording-timer-${wordId}`);
      if (timerEl) timerEl.textContent = `${m}:${s}`;
    }, 1000);

    // Start MediaRecorder to record audio file
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        if (!isSpeakingActive) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        activeMediaStream = stream;
        audioChunks = [];
        try {
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = e => {
            if (e.data.size > 0) audioChunks.push(e.data);
          };
          mediaRecorder.onstop = () => {
            const mimeType = (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm';
            const audioBlob = new Blob(audioChunks, { type: mimeType });
            const audioUrl = URL.createObjectURL(audioBlob);
            state.fcRecordedAudioUrls[wordId] = audioUrl;
            if (activeMediaStream) {
              activeMediaStream.getTracks().forEach(t => t.stop());
              activeMediaStream = null;
            }
            render();
          };
          mediaRecorder.start();
        } catch(err) {
          console.warn('MediaRecorder error:', err);
        }
      }).catch(err => {
        console.warn('Mic stream error:', err);
      });
    }

    // Start Speech Recognition
    speechRecognizer.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += text;
        } else {
          interimChunk += text;
        }
      }

      if (finalChunk) accumulatedSessionText += finalChunk;
      currentInterimText = interimChunk;
      const combined = (accumulatedSessionText + currentInterimText).trim();
      state.liveSpokenText = combined;

      const liveElem = document.getElementById(`fc-live-speech-${wordId}`);
      if (liveElem) {
        liveElem.textContent = combined || 'Đang ghi âm... Hãy phát âm từ này vào Micro';
      }
    };

    speechRecognizer.onerror = (event) => {
      console.warn('Speech error:', event.error);
      if (event.error === 'not-allowed') {
        alert('Vui lòng cấp quyền Microphone trên trình duyệt để luyện phát âm từ vựng!');
        window.stopFlashcardSpeaking();
      }
    };

    // Auto-restart keep-alive: NEVER auto stop until user clicks stop
    speechRecognizer.onend = () => {
      if (isSpeakingActive && state.fcSpeakingWordId === wordId) {
        try {
          speechRecognizer.start();
        } catch(e) {
          setTimeout(() => {
            if (isSpeakingActive) {
              try { speechRecognizer.start(); } catch(err) {}
            }
          }, 150);
        }
      }
    };

    try {
      speechRecognizer.start();
    } catch(e) {
      console.warn('Recognition start exception:', e);
    }
  };

  window.stopFlashcardSpeaking = function() {
    if (!isSpeakingActive && !state.fcSpeakingWordId) return;

    isSpeakingActive = false;
    const wordId = state.fcSpeakingWordId;
    const target = activeSpeakingTarget;

    if (speakingTimerInterval) {
      clearInterval(speakingTimerInterval);
      speakingTimerInterval = null;
    }

    if (speechRecognizer) {
      try { speechRecognizer.stop(); } catch(e) {}
      speechRecognizer = null;
    }

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch(e) {}
    }

    const fullText = (accumulatedSessionText + currentInterimText).trim() || state.liveSpokenText;

    if (wordId) {
      if (fullText) {
        state.fcRecognizedText[wordId] = fullText;
        state.fcSpeakingScore[wordId] = calculatePronunciationScore(fullText, target);
      } else if (!state.fcRecognizedText[wordId]) {
        state.fcRecognizedText[wordId] = '（Chưa ghi nhận rõ âm thanh. Hãy thử phát âm lại gần micro hơn）';
        state.fcSpeakingScore[wordId] = 0;
      }
    }

    state.fcSpeakingWordId = null;
    state.liveSpokenText = '';
    render();
  };

  window.playFcRecordedAudio = function(wordId) {
    const url = state.fcRecordedAudioUrls[wordId];
    if (url) {
      const a = new Audio(url);
      a.play();
    }
  };

  // --- QUIZ ACTIONS ---
  function buildQuizQuestions() {
    let questions = [];
    if (state.quizMode === 'lesson') {
      const curLesson = getCurrentLesson();
      questions = curLesson.quiz ? [...curLesson.quiz] : [];
      if (questions.length < 5 && curLesson.words && curLesson.words.length >= 4) {
        curLesson.words.slice(0, 5).forEach((w) => {
          if (!questions.some(q => q.id === `gen_${w.id}`)) {
            const wrongOptions = curLesson.words
              .filter(ow => ow.id !== w.id)
              .sort(() => Math.random() - 0.5)
              .slice(0, 3)
              .map(ow => ow.meaning);
            const allOptions = [...wrongOptions, w.meaning].sort(() => Math.random() - 0.5);
            questions.push({
              id: `gen_${w.id}`,
              type: 'hanzi_to_vi',
              question: `Nghĩa của từ "${w.hanzi}" (${w.pinyin}) là:`,
              options: allOptions,
              answer: allOptions.indexOf(w.meaning),
              explanation: `Từ "${w.hanzi}" nghĩa là "${w.meaning}" (Âm Hán Việt: ${w.hanviet}).`
            });
          }
        });
      }
    } else {
      getActiveCourseData().lessons.forEach(l => {
        if (l.quiz) questions.push(...l.quiz);
      });
      questions = questions.sort(() => Math.random() - 0.5).slice(0, 15);
    }

    state.quizQuestions = questions;
    state.quizIndex = 0;
    state.quizSelectedAnswer = null;
    state.quizSubmitted = false;
    state.quizScore = 0;
    state.quizFinished = false;
  }

  window.setQuizMode = function(mode) {
    state.quizMode = mode;
    buildQuizQuestions();
    render();
  };

  window.selectQuizOption = function(optIdx) {
    if (state.quizSubmitted) return;
    state.quizSelectedAnswer = optIdx;
    render();
  };

  window.submitQuizAnswer = function() {
    if (state.quizSelectedAnswer === null || state.quizSubmitted) return;
    state.quizSubmitted = true;
    const q = state.quizQuestions[state.quizIndex];
    if (state.quizSelectedAnswer === q.answer) {
      state.quizScore++;
    }
    render();
  };

  window.nextQuizQuestion = function() {
    if (state.quizIndex + 1 < state.quizQuestions.length) {
      state.quizIndex++;
      state.quizSelectedAnswer = null;
      state.quizSubmitted = false;
    } else {
      state.quizFinished = true;
    }
    render();
  };

  window.restartQuiz = function() {
    buildQuizQuestions();
    render();
  };

  function renderVoiceIndicator() {
    const el = document.getElementById('voice-status-indicator');
    if (!el) return;
    const chVoice = getBestChineseVoice();
    if (chVoice) {
      el.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span class="truncate max-w-[130px]">zh-CN: ${chVoice.name.split('-')[0].trim()}</span>`;
    } else {
      el.innerHTML = `<span class="w-2 h-2 rounded-full bg-cyan-400"></span><span>zh-CN (Bản xứ HD)</span>`;
    }
  }

  // --- RENDER APPLICATION ---
  function render() {
    const root = document.getElementById('root');
    if (!root) return;

    const totalWords = getTotalWordsCount();
    const learnedCount = state.learnedWords.size;
    const progressPercent = totalWords > 0 ? Math.round((learnedCount / totalWords) * 100) : 0;
    const curLesson = getCurrentLesson();
    const chVoice = getBestChineseVoice();
    const voiceLabel = chVoice ? `zh-CN: ${chVoice.name.split(' ')[0]}` : 'zh-CN (Bản xứ HD)';

    root.innerHTML = `
      ${window.location.protocol === 'file:' ? `
        <!-- File Protocol Reminder Banner -->
        <div class="bg-amber-950/90 border-b border-amber-500/40 px-4 py-2 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-[60]">
          <div class="flex items-center gap-2">
            <span class="text-base">💡</span>
            <span><strong>Ghi nhớ quyền Micro vĩnh viễn:</strong> Bạn đang mở dưới dạng file trực tiếp (<code class="bg-amber-900/60 px-1 py-0.5 rounded text-amber-100 font-mono">file://</code>), trình duyệt sẽ hỏi quyền mỗi lần do chính sách bảo mật file. Hãy chạy file <strong>mo_ung_dung.bat</strong> để ứng dụng chạy trên <strong>http://localhost:8088</strong> và quyền Micro sẽ được ghi nhớ vĩnh viễn, không bao giờ hỏi lại!</span>
          </div>
          <div class="flex items-center gap-2">
            <a href="http://localhost:8088" class="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow">
              Chuyển sang Localhost:8088
            </a>
          </div>
        </div>
      ` : ''}

      <!-- TOP NAVIGATION BAR -->
      <header class="sticky ${window.location.protocol === 'file:' ? 'top-[41px]' : 'top-0'} z-50 bg-[#0c1222]/95 backdrop-blur-md border-b border-slate-800">
        <div class="max-w-7xl mx-auto px-3 sm:px-6">
          <!-- Row 1 (Desktop: Single Row | Mobile: Brand + Book Switcher + Progress) -->
          <div class="flex flex-wrap items-center justify-between gap-y-2 py-2.5 sm:py-0 sm:h-16">
            
            <!-- Brand / Logo + Book Switcher -->
            <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div class="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white font-bold text-lg sm:text-xl shadow-lg shadow-emerald-500/20">
                博
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h1 class="text-sm sm:text-lg font-bold text-white tracking-tight hidden xs:block sm:block">
                    ${state.currentBook === 'boya2' ? 'Boya 2' : 'Boya 1'}
                  </h1>
                  <!-- Course Level Switcher (Book 1 / Book 2) -->
                  <div class="inline-flex items-center p-0.5 bg-slate-900 border border-slate-700/80 rounded-xl shadow-inner">
                    <button onclick="window.switchBook('boya1')" class="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all ${state.currentBook === 'boya1' ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-500/30' : 'text-slate-400 hover:text-slate-200'}">
                      <span>📘</span>
                      <span>SC 1</span>
                      <span class="hidden sm:inline text-[9px] px-1 py-0.2 rounded-full ${state.currentBook === 'boya1' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'}">30 Bài</span>
                    </button>
                    <button onclick="window.switchBook('boya2')" class="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all ${state.currentBook === 'boya2' ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-sm shadow-orange-500/30' : 'text-slate-400 hover:text-slate-200'}">
                      <span>📙</span>
                      <span>SC 2</span>
                      <span class="hidden sm:inline text-[9px] px-1 py-0.2 rounded-full ${state.currentBook === 'boya2' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'}">25 Bài</span>
                    </button>
                  </div>
                </div>
                <p class="text-xs text-slate-400 hidden md:block font-medium text-emerald-300/80">
                  ${state.currentBook === 'boya2' ? '博雅汉语 初级起步篇 2 (25 Bài) - NXB Đại học Bắc Kinh' : '博雅汉语 初级起步篇 1 (30 Bài) - NXB Đại học Bắc Kinh'}
                </p>
              </div>
            </div>

            <!-- Mobile Progress Badge (Visible only on small mobile) -->
            <div class="flex sm:hidden items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-[11px] font-medium">
              <div class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></div>
              <span class="text-slate-300"><strong class="text-emerald-400 font-bold">${learnedCount}</strong>/${totalWords}</span>
              <span class="text-slate-500 font-mono">(${progressPercent}%)</span>
            </div>

            <!-- Global Controls & Progress (Full-width row 2 on mobile, inline right on desktop) -->
            <div class="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
              
              <!-- Quick Lesson Jump Dropdown -->
              <div class="relative flex-1 sm:flex-initial min-w-0">
                <select onchange="window.selectLesson(this.value)" class="w-full sm:w-auto max-w-full truncate bg-slate-900 text-xs sm:text-sm text-slate-200 border border-slate-700 rounded-xl px-2.5 sm:px-3 py-1.5 focus:outline-none focus:border-emerald-500 cursor-pointer font-medium">
                  ${getActiveCourseData().lessons.map(l => `
                    <option value="${l.id}" ${l.id === state.selectedLessonId ? 'selected' : ''}>
                      Bài ${l.id}: ${l.title} (${l.meaning})
                    </option>
                  `).join('')}
                </select>
              </div>

              <!-- Speed Selector (Now accessible on mobile & desktop!) -->
              <div class="flex items-center gap-0.5 sm:gap-1 bg-slate-900 border border-slate-800 rounded-xl px-1.5 sm:px-2 py-1 text-xs shrink-0">
                <span class="text-slate-400 text-[11px] hidden lg:inline">Tốc độ:</span>
                ${[0.7, 0.85, 1.0].map(r => `
                  <button onclick="window.setSpeechRate(${r})" class="px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors ${state.speechRate === r ? 'bg-emerald-500 text-white font-bold' : 'text-slate-400 hover:text-white'}">
                    ${r}x
                  </button>
                `).join('')}
              </div>

              <!-- Voice Config Button (zh-CN) -->
              <button onclick="window.openVoiceModal()" class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 transition-colors shrink-0" title="Cài đặt phát âm giọng zh-CN">
                <span class="text-emerald-400">${ICONS.volume}</span>
                <span id="voice-status-indicator" class="hidden md:inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span>${voiceLabel}</span>
                </span>
                <span class="text-slate-500 hover:text-slate-300">${ICONS.settings}</span>
              </button>

              <!-- Learned Counter Badge (Desktop/Tablet) -->
              <div class="hidden sm:flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-medium shrink-0">
                <div class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
                <span class="text-slate-300"><strong class="text-emerald-400 font-bold">${learnedCount}</strong> / ${totalWords}</span>
                <span class="text-slate-500 text-[11px] font-mono">(${progressPercent}%)</span>
              </div>
            </div>

          </div>

          <!-- TAB NAVIGATION STRIP -->
          <div class="flex items-center space-x-1 sm:space-x-2 overflow-x-auto py-2.5 no-scrollbar border-t border-slate-800/60">
            
            <button onclick="window.switchTab('roadmap')" class="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${state.activeTab === 'roadmap' ? 'bg-slate-800 text-white shadow-lg ring-1 ring-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-900'}">
              <span class="${state.activeTab === 'roadmap' ? 'text-emerald-400' : 'text-slate-400'}">${ICONS.compass}</span>
              <span>Lộ trình (${getTotalLessonsCount()} Bài)</span>
            </button>

            <button onclick="window.switchTab('dialogue')" class="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${state.activeTab === 'dialogue' ? 'bg-slate-800 text-white shadow-lg ring-1 ring-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-900'}">
              <span class="${state.activeTab === 'dialogue' ? 'text-emerald-400' : 'text-slate-400'}">${ICONS.chat}</span>
              <span>Luyện đọc Hội thoại</span>
            </button>

            <!-- SPEAKING TAB (NEW) -->
            <button onclick="window.switchTab('speaking')" class="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${state.activeTab === 'speaking' ? 'bg-rose-950/80 text-rose-300 ring-1 ring-rose-500/50 shadow-lg shadow-rose-950/50' : 'text-slate-400 hover:text-white hover:bg-slate-900'}">
              <span class="${state.activeTab === 'speaking' ? 'text-rose-400' : 'text-slate-400'}">${ICONS.mic}</span>
              <span>Luyện nói (${getTotalLessonsCount()} Bài)</span>
              <span class="text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-400 font-bold">Mic AI</span>
            </button>

            <button onclick="window.switchTab('notebook')" class="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${state.activeTab === 'notebook' ? 'bg-slate-800 text-white shadow-lg ring-1 ring-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-900'}">
              <span class="${state.activeTab === 'notebook' ? 'text-cyan-400' : 'text-slate-400'}">${ICONS.book}</span>
              <span>Sổ tay từ (${curLesson.words ? curLesson.words.length : 0})</span>
            </button>

            <button onclick="window.switchTab('flashcard')" class="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${state.activeTab === 'flashcard' ? 'bg-slate-800 text-white shadow-lg ring-1 ring-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-900'}">
              <span class="${state.activeTab === 'flashcard' ? 'text-teal-400' : 'text-slate-400'}">${ICONS.layers}</span>
              <span>Thẻ Flashcard</span>
              <span class="hidden lg:inline text-[9px] font-mono px-1 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800">Space lật</span>
            </button>

            <button onclick="window.switchTab('sentences')" class="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${state.activeTab === 'sentences' ? 'bg-slate-800 text-white shadow-lg ring-1 ring-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-900'}">
              <span class="${state.activeTab === 'sentences' ? 'text-indigo-400' : 'text-slate-400'}">${ICONS.message}</span>
              <span>Ngữ pháp (${getTotalLessonsCount()} Bài)</span>
            </button>

            <button onclick="window.switchTab('quiz')" class="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${state.activeTab === 'quiz' ? 'bg-slate-800 text-white shadow-lg ring-1 ring-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-900'}">
              <span class="${state.activeTab === 'quiz' ? 'text-amber-400' : 'text-slate-400'}">${ICONS.award}</span>
              <span>Kiểm tra</span>
            </button>

          </div>
        </div>
      </header>

      <!-- MAIN TAB CONTENT CONTAINER -->
      <main class="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-8 pb-24 md:pb-8">
        ${renderCurrentTab()}
      </main>

      <!-- FOOTER -->
      <footer class="mt-auto border-t border-slate-800/80 bg-[#060a12] py-4 pb-20 md:pb-4 text-center text-xs text-slate-500">
        <p>Boya Chinese Master &bull; Chuẩn âm Hán ngữ Phổ thông zh-CN &bull; Đầy đủ ${getTotalLessonsCount()} bài Luyện nói, Đọc hội thoại & Từ vựng</p>
      </footer>

      <!-- MOBILE BOTTOM NAVIGATION BAR (Hiển thị trên điện thoại) -->
      <nav class="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0c1222]/95 backdrop-blur-lg border-t border-slate-800 pb-safe">
        <div class="grid grid-cols-5 h-16">
          <button onclick="window.switchTab('roadmap')" class="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${state.activeTab === 'roadmap' ? 'text-emerald-400' : 'text-slate-400'}">
            <span>${ICONS.compass}</span>
            <span>Lộ trình</span>
          </button>
          <button onclick="window.switchTab('dialogue')" class="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${state.activeTab === 'dialogue' ? 'text-emerald-400' : 'text-slate-400'}">
            <span>${ICONS.chat}</span>
            <span>Hội thoại</span>
          </button>
          <button onclick="window.switchTab('speaking')" class="flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors ${state.activeTab === 'speaking' ? 'text-rose-400' : 'text-slate-300'}">
            <span class="p-1.5 rounded-full ${state.activeTab === 'speaking' ? 'bg-rose-500/20 ring-1 ring-rose-500/50' : 'bg-slate-800/80'}">${ICONS.mic}</span>
            <span>Luyện nói</span>
          </button>
          <button onclick="window.switchTab('flashcard')" class="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${state.activeTab === 'flashcard' ? 'text-teal-400' : 'text-slate-400'}">
            <span>${ICONS.layers}</span>
            <span>Flashcard</span>
          </button>
          <button onclick="window.switchTab('sentences')" class="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${state.activeTab === 'sentences' ? 'text-indigo-400' : 'text-slate-400'}">
            <span>${ICONS.message}</span>
            <span>Ngữ pháp</span>
          </button>
        </div>
      </nav>

      <!-- VOICE SETTINGS MODAL -->
      ${state.isVoiceModalOpen ? renderVoiceModal() : ''}

      <!-- HANZI RADICAL & WRITING MODAL -->
      ${state.hanziModalWord ? renderHanziModal() : ''}
    `;
    if (state.hanziModalWord) {
      setTimeout(initHanziWriterInstance, 30);
    }
  }

  // ==========================================
  // VOICE SETTINGS MODAL (ZH-CN CONFIG)
  // ==========================================
  function renderVoiceModal() {
    const chVoices = getChineseVoices();
    const bestVoice = getBestChineseVoice();

    return `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in" onclick="if(event.target === this) window.closeVoiceModal()">
        <div class="w-full max-w-lg rounded-3xl bg-[#111827] border border-slate-700 p-6 shadow-2xl space-y-5">
          
          <div class="flex items-center justify-between pb-3 border-b border-slate-800">
            <div class="flex items-center gap-2">
              <span class="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">${ICONS.volume}</span>
              <div>
                <h3 class="text-base font-bold text-white">Cấu hình Phát âm Tiếng Trung (zh-CN)</h3>
                <p class="text-xs text-slate-400">Đảm bảo phát âm chuẩn xác ngữ điệu Hán ngữ phổ thông</p>
              </div>
            </div>
            <button onclick="window.closeVoiceModal()" class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
              ${ICONS.close}
            </button>
          </div>

          <!-- Mode Selection -->
          <div class="space-y-3">
            <label class="text-xs font-semibold uppercase tracking-wider text-slate-400">Chế độ nguồn phát âm:</label>
            
            <div class="space-y-2">
              <label class="flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${state.audioSourceMode === 'auto' ? 'border-emerald-500 bg-emerald-950/20 ring-1 ring-emerald-500/40' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'}">
                <input type="radio" name="audioMode" value="auto" ${state.audioSourceMode === 'auto' ? 'checked' : ''} onchange="window.setAudioSourceMode('auto')" class="mt-1 text-emerald-500 focus:ring-0">
                <div>
                  <div class="text-sm font-bold text-slate-100 flex items-center gap-2">
                    Tự động tối ưu (Khuyên dùng)
                    <span class="text-[10px] px-2 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Chuẩn zh-CN</span>
                  </div>
                  <p class="text-xs text-slate-400 mt-0.5">Ưu tiên giọng Web Speech zh-CN nếu có. Nếu hệ thống không cài giọng Trung, tự động dùng luồng âm thanh bản xứ HD để tuyệt đối không bị lẫn giọng tiếng Anh.</p>
                </div>
              </label>

              <label class="flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${state.audioSourceMode === 'online_hd' ? 'border-emerald-500 bg-emerald-950/20 ring-1 ring-emerald-500/40' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'}">
                <input type="radio" name="audioMode" value="online_hd" ${state.audioSourceMode === 'online_hd' ? 'checked' : ''} onchange="window.setAudioSourceMode('online_hd')" class="mt-1 text-emerald-500 focus:ring-0">
                <div>
                  <div class="text-sm font-bold text-slate-100">Giọng Bản xứ Trực tuyến HD (Hán ngữ Phổ thông)</div>
                  <p class="text-xs text-slate-400 mt-0.5">Giọng nữ đọc phát âm chuẩn ngữ điệu Bắc Kinh 100%, rõ ràng, không phụ thuộc vào thiết bị.</p>
                </div>
              </label>

              <label class="flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${state.audioSourceMode === 'speech_synthesis' ? 'border-emerald-500 bg-emerald-950/20 ring-1 ring-emerald-500/40' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'}">
                <input type="radio" name="audioMode" value="speech_synthesis" ${state.audioSourceMode === 'speech_synthesis' ? 'checked' : ''} onchange="window.setAudioSourceMode('speech_synthesis')" class="mt-1 text-emerald-500 focus:ring-0">
                <div>
                  <div class="text-sm font-bold text-slate-100">Chỉ dùng Web Speech API (speechSynthesis)</div>
                  <p class="text-xs text-slate-400 mt-0.5">Sử dụng trực tiếp bộ tổng hợp âm thanh SpeechSynthesis của trình duyệt.</p>
                </div>
              </label>
            </div>
          </div>

          <!-- Detected System Voices Dropdown -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="text-xs font-semibold uppercase tracking-wider text-slate-400">Giọng zh-CN phát hiện trong máy:</label>
              <span class="text-xs text-slate-400 font-mono">Tìm thấy: <strong class="text-emerald-400">${chVoices.length}</strong> giọng</span>
            </div>

            ${chVoices.length > 0 ? `
              <select onchange="window.setPreferredVoice(this.value)" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500">
                <option value="">-- Mặc định giọng zh-CN tốt nhất (${bestVoice ? bestVoice.name : ''}) --</option>
                ${chVoices.map(v => `
                  <option value="${v.voiceURI || v.name}" ${(state.preferredVoiceURI === v.voiceURI || state.preferredVoiceURI === v.name) ? 'selected' : ''}>
                    ${v.name} (${v.lang})
                  </option>
                `).join('')}
              </select>
            ` : `
              <div class="p-3 rounded-xl bg-amber-950/30 border border-amber-600/30 text-xs text-amber-200 space-y-1">
                <p class="font-bold">⚠️ Trình duyệt/Hệ điều hành chưa có sẵn gói giọng đọc tiếng Trung Offline.</p>
                <p class="text-slate-400">Hệ thống đã tự động kích hoạt chế độ <strong>Phát âm Bản xứ HD</strong> để đọc chuẩn tiếng Trung 100%.</p>
              </div>
            `}
          </div>

          <!-- Test Voice Button -->
          <div class="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
            <button onclick="window.testChineseVoice()" class="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-all">
              <span>${ICONS.volume}</span> Nghe thử giọng phát âm (你好，世界！)
            </button>
            <button onclick="window.closeVoiceModal()" class="py-2.5 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition-colors">
              Đóng
            </button>
          </div>

        </div>
      </div>
    `;
  }

  // --- RENDER TAB ROUTER ---
  function renderCurrentTab() {
    switch(state.activeTab) {
      case 'roadmap': return renderRoadmapTab();
      case 'dialogue': return renderDialogueTab();
      case 'speaking': return renderSpeakingTab();
      case 'notebook': return renderNotebookTab();
      case 'flashcard': return renderFlashcardTab();
      case 'sentences': return renderSentencesTab();
      case 'quiz': return renderQuizTab();
      default: return renderRoadmapTab();
    }
  }

  // ==========================================
  // TAB 1: ROADMAP (LỘ TRÌNH 30 BÀI)
  // ==========================================
  function renderRoadmapTab() {
    const totalWords = getTotalWordsCount();
    const learnedCount = state.learnedWords.size;
    const percentOverall = totalWords > 0 ? Math.round((learnedCount / totalWords) * 100) : 0;

    return `
      <div class="space-y-8 animate-fade-in">
        
        <!-- Welcome Hero Banner -->
        <div class="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-950/70 via-slate-900 to-slate-900 border border-emerald-500/20 p-6 sm:p-8">
          <div class="max-w-2xl">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 mb-3">
              🏆 Khóa học đầy đủ 30 bài & 585 từ vựng chuẩn
            </span>
            <h2 class="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Lộ trình Chinh phục Boya Sơ cấp 1
            </h2>
            <p class="mt-2 text-sm text-slate-300 leading-relaxed">
              Trang bị toàn diện vốn từ vựng, ngữ pháp trọng điểm, luyện đọc hội thoại và phản xạ giao tiếp theo giáo trình chính quy của Đại học Bắc Kinh.
            </p>

            <!-- Overall Progress Bar -->
            <div class="mt-6 space-y-2">
              <div class="flex justify-between text-xs font-medium text-slate-300">
                <span>Tiến độ học tập toàn khóa: <strong>${learnedCount}/${totalWords} từ vựng</strong></span>
                <span class="text-emerald-400 font-bold">${percentOverall}% Hoàn thành</span>
              </div>
              <div class="w-full h-3 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                <div class="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500" style="width: ${percentOverall}%"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 6 Units Grid -->
        <div class="space-y-8">
          ${getActiveCourseData().units.map(unit => {
            const unitLessons = getActiveCourseData().lessons.filter(l => unit.lessons.includes(l.id));
            const unitWordsCount = unitLessons.reduce((acc, l) => acc + (l.words ? l.words.length : 0), 0);
            const unitLearnedCount = unitLessons.reduce((acc, l) => {
              const learnedInLesson = (l.words || []).filter(w => state.learnedWords.has(w.id)).length;
              return acc + learnedInLesson;
            }, 0);
            const unitPercent = unitWordsCount > 0 ? Math.round((unitLearnedCount / unitWordsCount) * 100) : 0;

            return `
              <div class="space-y-4">
                <!-- Unit Header -->
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h3 class="text-lg font-bold text-white flex items-center gap-2">
                      <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                      ${unit.name}
                    </h3>
                    <p class="text-xs text-slate-400 mt-0.5">${unit.desc}</p>
                  </div>
                  <div class="text-xs font-mono text-slate-400 flex items-center gap-2">
                    <span>Đã nhớ: <strong class="text-emerald-400">${unitLearnedCount}/${unitWordsCount}</strong></span>
                    <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">${unitPercent}%</span>
                  </div>
                </div>

                <!-- Lessons in Unit -->
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  ${unitLessons.map(lesson => {
                    const isSelected = lesson.id === state.selectedLessonId;
                    const wordsCount = lesson.words ? lesson.words.length : 0;
                    const learnedInLesson = (lesson.words || []).filter(w => state.learnedWords.has(w.id)).length;
                    const lPercent = wordsCount > 0 ? Math.round((learnedInLesson / wordsCount) * 100) : 0;
                    const isCompleted = wordsCount > 0 && learnedInLesson === wordsCount;

                    return `
                      <div class="group relative rounded-2xl bg-[#111827] border transition-all duration-200 p-5 flex flex-col justify-between ${isSelected ? 'border-emerald-500/70 ring-2 ring-emerald-500/20 bg-slate-900/90 shadow-xl' : 'border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'}">
                        
                        <div>
                          <div class="flex items-center justify-between text-xs mb-2">
                            <span class="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                              Bài ${lesson.id}
                            </span>
                            <div class="flex items-center gap-1.5">
                              ${isCompleted ? `<span class="text-emerald-400 flex items-center text-[11px] font-medium gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">${ICONS.check} Hoàn thành</span>` : ''}
                              <span class="text-slate-400 font-mono text-[11px]">${wordsCount} từ</span>
                            </div>
                          </div>

                          <h4 class="text-xl font-bold font-chinese text-white group-hover:text-emerald-400 transition-colors">
                            ${lesson.title}
                          </h4>
                          <p class="text-xs text-emerald-400/90 font-mono mt-0.5">${lesson.pinyin}</p>
                          <p class="text-sm font-semibold text-slate-200 mt-1">${lesson.meaning}</p>
                          <p class="text-xs text-slate-400 mt-2 line-clamp-2 leading-relaxed">${lesson.desc}</p>
                        </div>

                        <!-- Progress & Action buttons -->
                        <div class="mt-5 pt-3 border-t border-slate-800/80 space-y-3">
                          <div class="space-y-1">
                            <div class="flex justify-between text-[11px] text-slate-400 font-mono">
                              <span>${learnedInLesson}/${wordsCount} từ đã thuộc</span>
                              <span>${lPercent}%</span>
                            </div>
                            <div class="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
                              <div class="h-full bg-emerald-500 rounded-full transition-all" style="width: ${lPercent}%"></div>
                            </div>
                          </div>

                          <div class="grid grid-cols-3 gap-1.5 pt-1">
                            <button onclick="window.selectLesson(${lesson.id}); window.switchTab('speaking');" class="py-1.5 px-2 rounded-xl text-xs font-semibold bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white border border-rose-500/30 transition-all flex items-center justify-center gap-1">
                              <span>${ICONS.mic}</span> Nói
                            </button>
                            <button onclick="window.selectLesson(${lesson.id}); window.switchTab('dialogue');" class="py-1.5 px-2 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white border border-emerald-500/30 transition-all flex items-center justify-center gap-1">
                              <span>${ICONS.chat}</span> Đọc
                            </button>
                            <button onclick="window.selectLesson(${lesson.id}); window.switchTab('flashcard');" class="py-1.5 px-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700 transition-all flex items-center justify-center gap-1">
                              <span>${ICONS.layers}</span> Từ
                            </button>
                          </div>
                        </div>

                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>

      </div>
    `;
  }

  // ==========================================
  // TAB 2: DIALOGUE READING (LUYỆN ĐỌC HỘI THOẠI)
  // ==========================================
  function renderDialogueTab() {
    const curLesson = getCurrentLesson();
    const dialogues = curLesson.dialogues || [];

    return `
      <div class="max-w-4xl mx-auto space-y-6 animate-fade-in">
        
        <!-- Lesson Dialogue Header Banner -->
        <div class="rounded-3xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-500/30 p-6 sm:p-7">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  BÀI ${curLesson.id} / ${getTotalLessonsCount()}
                </span>
                <span class="text-xs text-slate-400">Đơn vị: Phần ${curLesson.unit}</span>
              </div>
              <h2 class="text-2xl sm:text-3xl font-bold font-chinese text-white mt-1.5 flex items-center gap-3">
                ${curLesson.title}
                <button onclick="window.playSpeech('${curLesson.title}')" class="p-1.5 rounded-full bg-slate-800 text-slate-300 hover:text-emerald-400 hover:bg-slate-700 transition-all" title="Phát âm chuẩn zh-CN tiêu đề">
                  ${ICONS.volume}
                </button>
              </h2>
              <p class="text-sm font-mono text-emerald-400">${curLesson.pinyin}</p>
              <p class="text-base font-semibold text-slate-200 mt-0.5">${curLesson.meaning}</p>
            </div>

            <div class="flex items-center gap-2 self-start sm:self-auto">
              <button onclick="window.prevLesson()" ${curLesson.id === 1 ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-800 hover:text-white"'} class="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-colors" title="Bài trước">
                ${ICONS.chevronLeft}
              </button>
              <span class="text-xs font-mono font-bold text-slate-300 px-2">Bài ${curLesson.id}</span>
              <button onclick="window.nextLesson()" ${curLesson.id === getTotalLessonsCount() ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-800 hover:text-white"'} class="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-colors" title="Bài tiếp">
                ${ICONS.chevronRight}
              </button>
            </div>
          </div>

          <div class="mt-6 pt-5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            
            <div class="flex items-center gap-2">
              ${state.isAutoPlayingDialogue ? `
                <button onclick="window.stopAutoPlayDialogue()" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs flex items-center gap-2 shadow-lg shadow-rose-900/30 transition-all">
                  <span>${ICONS.pause}</span> Dừng phát
                </button>
              ` : `
                <button onclick="window.startAutoPlayDialogue()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-2 shadow-lg shadow-emerald-900/30 transition-all">
                  <span>${ICONS.play}</span> Phát toàn bộ bài thoại
                </button>
              `}
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button onclick="window.toggleDialogueHanzi()" class="px-3 py-1.5 rounded-xl border text-xs font-medium transition-all flex items-center gap-1.5 ${state.showDialogueHanzi ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-950 border-slate-800 text-slate-500'}">
                <span>${state.showDialogueHanzi ? ICONS.eye : ICONS.eyeOff}</span>
                <span>🇨🇳 Chữ Hán: ${state.showDialogueHanzi ? 'Hiện' : 'Ẩn'}</span>
              </button>

              <button onclick="window.toggleDialoguePinyin()" class="px-3 py-1.5 rounded-xl border text-xs font-medium transition-all flex items-center gap-1.5 ${state.showDialoguePinyin ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-950 border-slate-800 text-slate-500'}">
                <span>${state.showDialoguePinyin ? ICONS.eye : ICONS.eyeOff}</span>
                <span>🔤 Pinyin: ${state.showDialoguePinyin ? 'Hiện' : 'Ẩn'}</span>
              </button>

              <button onclick="window.toggleDialogueVi()" class="px-3 py-1.5 rounded-xl border text-xs font-medium transition-all flex items-center gap-1.5 ${state.showDialogueVi ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-950 border-slate-800 text-slate-500'}">
                <span>${state.showDialogueVi ? ICONS.eye : ICONS.eyeOff}</span>
                <span>🇻🇳 Tiếng Việt: ${state.showDialogueVi ? 'Hiện' : 'Ẩn'}</span>
              </button>
            </div>

          </div>

          <!-- Shadowing Quick Guide Tip -->
          <div class="mt-4 p-3 rounded-2xl bg-teal-950/40 border border-teal-500/30 flex items-start gap-3">
            <span class="text-teal-400 text-base mt-0.5">💡</span>
            <div class="text-xs text-teal-200/90 leading-relaxed">
              <strong class="text-teal-300">Phương pháp Luyện nói & Shadowing:</strong> Bấm <strong class="text-teal-300">🔄 Shadowing</strong> để nghe phát âm mẫu chuẩn, sau đó hệ thống sẽ tự động bật Micro để bạn nhại lại câu thoại. Hoặc bạn có thể bấm <strong class="text-rose-300">🎙️ Luyện nói</strong> để chủ động thu âm. Khi nói xong hãy nhấn nút <strong class="text-white">⏹ Dừng</strong> để hệ thống chấm điểm và lưu giọng nói!
            </div>
          </div>
        </div>

        <div class="space-y-6">
          ${dialogues.length === 0 ? `
            <div class="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-400">
              Chưa có dữ liệu bài thoại cho bài này.
            </div>
          ` : dialogues.map((d, dIdx) => `
            <div class="rounded-3xl bg-[#111827] border border-slate-800 overflow-hidden shadow-xl">
              
              <div class="bg-slate-900/80 px-6 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h3 class="text-sm font-bold text-slate-200 flex items-center gap-2">
                  <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
                  ${d.title}
                </h3>
                <span class="text-xs text-slate-400 font-mono">${d.lines.length} lượt lời</span>
              </div>

              <div class="p-4 sm:p-6 space-y-4">
                ${d.lines.map((line, lIdx) => {
                  const globalIdx = `${dIdx}_${lIdx}`;
                  const isPlaying = state.playingDialogueIndex === globalIdx;
                  const isCurrentSpeaking = isSpeakingActive && state.activeDialogueLineSpeakingIdx === globalIdx;
                  const spokenText = state.dialogueSpokenTexts[globalIdx];
                  const score = state.dialogueSpeakingScores[globalIdx];
                  const hasAudio = !!state.dialogueRecordedAudios[globalIdx];
                  const escapedHanzi = line.hanzi.replace(/'/g, "\\'");
                  const spkStyle = getSpeakerStyle(line.speaker);

                  return `
                    <div class="rounded-2xl border p-4 sm:p-5 transition-all duration-200 ${isPlaying ? 'dialogue-active-line' : isCurrentSpeaking ? 'bg-rose-950/20 border-rose-500/50' : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700/80'}">
                      
                      <div class="flex items-start justify-between gap-3">
                        
                        <div class="flex items-center gap-2.5">
                          <span class="px-2.5 py-1 rounded-xl text-xs font-bold border ${spkStyle.bg} ${spkStyle.text} ${spkStyle.border}">
                            ${line.speaker}
                          </span>
                          <span class="text-xs text-slate-400">(${line.role})</span>
                        </div>

                        <!-- Top Right Quick Play Button -->
                        <button onclick="window.playDialogueLine('${escapedHanzi}', '${globalIdx}')" class="p-2 rounded-xl transition-all ${isPlaying ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 animate-speaking' : 'bg-slate-800 text-slate-300 hover:text-emerald-400 hover:bg-slate-700'}" title="Nghe câu phát âm chuẩn">
                          ${ICONS.volume}
                        </button>

                      </div>

                      <!-- Hanzi text (Toggleable) -->
                      <div class="mt-2.5">
                        ${state.showDialogueHanzi ? `
                          <p class="text-lg sm:text-xl font-chinese font-medium text-white tracking-wide leading-relaxed">
                            ${line.hanzi}
                          </p>
                        ` : `
                          <button onclick="window.toggleDialogueHanzi()" class="py-1 px-3 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs font-mono border border-dashed border-slate-700 flex items-center gap-1.5 transition-colors">
                            <span>🙈 Chữ Hán đang ẩn (Bấm để hiện)</span>
                          </button>
                        `}
                      </div>

                      <!-- Pinyin (Toggleable) -->
                      ${state.showDialoguePinyin ? `
                        <div class="mt-1">
                          <p class="text-xs sm:text-sm font-mono text-emerald-400/90 leading-relaxed">
                            ${line.pinyin}
                          </p>
                        </div>
                      ` : ''}

                      <!-- Vietnamese Meaning (Toggleable) -->
                      ${state.showDialogueVi ? `
                        <div class="mt-2 pt-2 border-t border-slate-800/60">
                          <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">
                            ${line.meaning}
                          </p>
                        </div>
                      ` : ''}

                      <!-- Dialogue Line Practice Toolbar: Nghe mẫu, Shadowing, Luyện nói, Nghe lại -->
                      <div class="flex flex-wrap items-center gap-2 mt-3.5 pt-3 border-t border-slate-800/70">
                        <button onclick="window.playDialogueLine('${escapedHanzi}', '${globalIdx}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${isPlaying ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 animate-speaking' : 'bg-slate-800 text-slate-300 hover:text-emerald-400 hover:bg-slate-700'}">
                          <span>${ICONS.volume}</span>
                          <span>Nghe mẫu</span>
                        </button>

                        <button onclick="window.autoShadowDialogueLine('${escapedHanzi}', '${globalIdx}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-500/15 text-teal-300 hover:bg-teal-500 hover:text-white border border-teal-500/30 transition-all flex items-center gap-1.5 shadow-sm" title="Nghe mẫu phát âm chuẩn xong tự động mở micro nhại lại">
                          <span>🔄</span>
                          <span>Shadowing</span>
                        </button>

                        ${isCurrentSpeaking ? `
                          <button onclick="window.stopDialogueSpeaking()" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white border border-rose-500 flex items-center gap-1.5 animate-pulse shadow-lg shadow-rose-900/40">
                            <span>⏹</span>
                            <span>Dừng & Chấm điểm</span>
                          </button>
                        ` : `
                          <button onclick="window.startDialogueSpeaking('${globalIdx}', '${escapedHanzi}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-300 hover:bg-rose-500 hover:text-white border border-rose-500/30 transition-all flex items-center gap-1.5">
                            <span>${ICONS.mic}</span>
                            <span>Luyện nói</span>
                          </button>
                        `}

                        ${hasAudio ? `
                          <button onclick="window.playDialogueRecordedAudio('${globalIdx}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500 hover:text-white border border-indigo-500/30 transition-all flex items-center gap-1.5">
                            <span>▶️</span>
                            <span>Nghe lại bạn nói</span>
                          </button>
                        ` : ''}

                        ${score !== undefined && !isCurrentSpeaking ? `
                          <span class="ml-auto px-2.5 py-1 rounded-full text-xs font-mono font-bold flex items-center gap-1 border ${
                            score >= 85 ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' :
                            score >= 65 ? 'bg-teal-500/20 text-teal-300 border-teal-500/40' :
                            score >= 45 ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' :
                            'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          }">
                            <span>🎯 Điểm: ${score}/100</span>
                          </span>
                        ` : ''}
                      </div>

                      <!-- Realtime Recording Visualizer when speaking this line -->
                      ${isCurrentSpeaking ? `
                        <div class="mt-3 p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/40 space-y-2 animate-fade-in">
                          <div class="flex items-center justify-between text-xs">
                            <div class="flex items-center gap-2 text-rose-300 font-semibold">
                              <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
                              <span>Đang ghi âm câu thoại... Hãy đọc to, rõ ràng</span>
                            </div>
                            <span id="dlg-recording-timer-${globalIdx}" class="font-mono text-rose-300 font-bold bg-rose-900/50 px-2 py-0.5 rounded border border-rose-500/30">00:00</span>
                          </div>
                          <div id="dlg-live-speech-${globalIdx}" class="text-sm font-chinese text-white bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 min-h-[38px] flex items-center">
                            ${state.liveSpokenText || 'Đang lắng nghe giọng đọc của bạn...'}
                          </div>
                          <div class="flex justify-end pt-1">
                            <button onclick="window.stopDialogueSpeaking()" class="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md">
                              <span>⏹</span>
                              <span>Đã nói xong - Bấm để dừng ghi âm & xem điểm</span>
                            </button>
                          </div>
                        </div>
                      ` : ''}

                      <!-- Score Result Box -->
                      ${!isCurrentSpeaking && spokenText ? `
                        <div class="mt-3 p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 space-y-1.5 text-xs">
                          <div class="flex items-center justify-between text-slate-400 font-mono">
                            <span>Giọng bạn đọc được nhận diện:</span>
                            <span class="font-bold ${score >= 70 ? 'text-emerald-400' : 'text-amber-400'}">Độ chuẩn xác: ${score}%</span>
                          </div>
                          <p class="text-sm font-chinese text-slate-200">
                            ${spokenText}
                          </p>
                        </div>
                      ` : ''}

                    </div>
                  `;
                }).join('')}
              </div>

            </div>
          `).join('')}
        </div>

      </div>
    `;
  }

  // ==========================================
  // TAB 3: SPEAKING PRACTICE (LUYỆN NÓI GIAO TIẾP 30 BÀI)
  // ==========================================
  function renderSpeakingTab() {
    const curLesson = getCurrentLesson();
    const speakingData = curLesson.speaking || {
      topic: `Luyện nói Bài ${curLesson.id}`,
      scenario: `Thực hành đối đáp giao tiếp theo chủ đề bài ${curLesson.id}.`,
      drills: []
    };

    return `
      <div class="max-w-4xl mx-auto space-y-6 animate-fade-in">
        
        <!-- Header Banner -->
        <div class="rounded-3xl bg-gradient-to-r from-rose-950/60 via-slate-900 to-slate-900 border border-rose-500/30 p-6 sm:p-7">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  LUYỆN NÓI &bull; BÀI ${curLesson.id} / ${getTotalLessonsCount()}
                </span>
                <span class="text-xs text-slate-400">${curLesson.title} (${curLesson.pinyin})</span>
              </div>
              <h2 class="text-2xl sm:text-3xl font-bold text-white mt-1.5 flex items-center gap-3">
                ${speakingData.topic}
              </h2>
              <p class="text-sm text-slate-300 mt-2 leading-relaxed bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
                <strong>💡 Tình huống giao tiếp:</strong> ${speakingData.scenario}
              </p>
            </div>

            <div class="flex items-center gap-2 self-start sm:self-auto">
              <button onclick="window.prevLesson()" ${curLesson.id === 1 ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-800 hover:text-white"'} class="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-colors" title="Bài trước">
                ${ICONS.chevronLeft}
              </button>
              <span class="text-xs font-mono font-bold text-slate-300 px-2">Bài ${curLesson.id}</span>
              <button onclick="window.nextLesson()" ${curLesson.id === getTotalLessonsCount() ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-800 hover:text-white"'} class="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-colors" title="Bài tiếp">
                ${ICONS.chevronRight}
              </button>
            </div>
          </div>
        </div>

        <!-- Drills List -->
        <div class="space-y-6">
          ${speakingData.drills.length === 0 ? `
            <div class="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-400">
              Đang hoàn thiện các tình huống luyện nói cho bài này.
            </div>
          ` : speakingData.drills.map((drill, idx) => {
            const isCurrentRecognizing = state.isRecognizingSpeech && state.activeDrillId === drill.id;
            const isCurrentRecording = state.isRecordingAudio && state.activeDrillId === drill.id;
            const recognized = state.recognizedSpokenText[drill.id];
            const score = state.speakingScore[drill.id];
            const hasRecordedAudio = state.recordedAudioUrls[drill.id];

            const promptStr = drill.prompt || '';
            const promptPinyin = drill.promptPinyin || '';
            const promptVi = drill.promptVi || (drill.role ? `Vai thực hành: ${drill.role}` : '');
            const sampleAnswer = drill.sampleAnswer || drill.targetHanzi || drill.sampleAudioText || '';
            const samplePinyin = drill.samplePinyin || drill.targetPinyin || '';
            const sampleVi = drill.sampleVi || drill.targetMeaning || '';
            const safeSampleAnswer = sampleAnswer.replace(/'/g, "\\'");
            const safePromptStr = promptStr.replace(/'/g, "\\'");
            const keywords = drill.keywords || [];

            return `
              <div class="rounded-3xl bg-[#111827] border border-slate-800 overflow-hidden shadow-xl p-5 sm:p-7 space-y-5">
                
                <!-- Drill Header -->
                <div class="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div class="flex items-center gap-2">
                    <span class="w-7 h-7 rounded-full bg-rose-500/20 text-rose-400 font-bold font-mono text-xs flex items-center justify-center">
                      ${idx + 1}
                    </span>
                    <h3 class="text-sm font-bold text-slate-200">
                      ${drill.role ? `Tình huống luyện nói ${idx + 1} (${drill.role})` : `Bài tập đối đáp phản xạ ${idx + 1}`}
                    </h3>
                  </div>

                  <!-- Keyword Tags -->
                  <div class="hidden sm:flex items-center gap-1.5 text-[11px]">
                    ${keywords.length > 0 ? `
                      <span class="text-slate-500">Từ gợi ý:</span>
                      ${keywords.map(k => `
                        <span class="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-chinese">${k}</span>
                      `).join('')}
                    ` : (drill.tip ? `
                      <span class="text-amber-400/90 text-xs font-medium">💡 ${drill.tip}</span>
                    ` : '')}
                  </div>
                </div>

                <!-- 1. PROMPT / QUESTION -->
                <div class="bg-slate-900/60 rounded-2xl border border-slate-800 p-4 space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      ${drill.role ? `❓ Yêu cầu giao tiếp (${drill.role}):` : `❓ Câu hỏi / Đối phương nói:`}
                    </span>
                    ${promptPinyin ? `
                      <button onclick="window.playSpeech('${safePromptStr}')" class="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-emerald-400 transition-colors" title="Nghe câu hỏi">
                        ${ICONS.volume}
                      </button>
                    ` : ''}
                  </div>
                  <p class="${promptPinyin ? 'text-lg sm:text-xl font-chinese font-semibold text-white' : 'text-sm sm:text-base font-medium text-slate-200 leading-relaxed'}">
                    ${promptStr}
                  </p>
                  ${promptPinyin ? `<p class="text-xs font-mono text-emerald-400/90">${promptPinyin}</p>` : ''}
                  ${promptVi && promptVi !== promptStr ? `<p class="text-xs text-slate-300">${promptVi}</p>` : ''}
                </div>

                <!-- 2. MODEL ANSWER -->
                <div class="bg-emerald-950/20 rounded-2xl border border-emerald-500/30 p-4 space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-400">💡 Câu trả lời mục tiêu (Target Utterance):</span>
                    <button onclick="window.playSpeech('${safeSampleAnswer}')" class="p-1.5 rounded-lg bg-emerald-900/40 text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors" title="Nghe câu mẫu">
                      ${ICONS.volume}
                    </button>
                  </div>
                  <p class="text-lg sm:text-xl font-chinese font-semibold text-emerald-200">${sampleAnswer}</p>
                  ${samplePinyin ? `<p class="text-xs font-mono text-emerald-400/80">${samplePinyin}</p>` : ''}
                  ${sampleVi ? `<p class="text-xs text-slate-300">${sampleVi}</p>` : ''}
                  ${drill.tip ? `<p class="text-[11px] text-amber-300/80 pt-1">💡 <em>Mẹo phát âm: ${drill.tip}</em></p>` : ''}
                </div>

                <!-- 3. INTERACTIVE SPEAKING & RECOGNITION -->
                <div class="pt-3 space-y-3">
                  
                  <div class="flex flex-wrap items-center gap-3">
                    ${isCurrentRecognizing ? `
                      <button onclick="window.stopSpeakingPractice()" class="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-extrabold text-sm sm:text-base flex items-center gap-3 shadow-xl shadow-rose-950/60 ring-2 ring-rose-400/50 animate-pulse transition-all">
                        <span class="w-3 h-3 rounded-full bg-white animate-ping"></span>
                        <svg class="w-5 h-5 fill-current" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>
                        <span>NÓI XONG - BẤM VÀO ĐÂY ĐỂ DỪNG (<span id="recording-timer-${drill.id}" class="font-mono">00:00</span>)</span>
                      </button>
                    ` : `
                      <button onclick="window.startSpeakingPractice('${drill.id}', '${safeSampleAnswer}')" class="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm sm:text-base flex items-center gap-2.5 shadow-lg shadow-emerald-950/50 transition-all">
                        <span class="w-3 h-3 rounded-full bg-rose-500 animate-pulse"></span>
                        <span>🎙️ Bấm để Bắt đầu Ghi âm Luyện nói</span>
                      </button>
                    `}

                    ${hasRecordedAudio ? `
                      <button onclick="window.playRecordedAudio('${drill.id}')" class="px-4 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 text-xs sm:text-sm font-semibold transition-all flex items-center gap-2">
                        ${ICONS.play} <span>Nghe lại bản thu của bạn</span>
                      </button>
                    ` : ''}
                  </div>

                  <!-- Live Recording Banner when active -->
                  ${isCurrentRecognizing ? `
                    <div class="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/50 space-y-2.5">
                      <div class="flex items-center justify-between text-xs text-rose-300">
                        <span class="flex items-center gap-2 font-bold uppercase tracking-wider">
                          <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
                          ĐANG GHI ÂM LIÊN TỤC (KHÔNG TỰ DỪNG)
                        </span>
                        <span class="text-[11px] text-slate-400 font-medium">Bấm nút đỏ ở trên khi bạn nói xong</span>
                      </div>
                      <div class="p-3.5 rounded-xl bg-slate-950/80 border border-rose-900/50">
                        <p class="text-xs text-slate-400 mb-1">Chữ Hán nhận diện trực tiếp qua micro:</p>
                        <p id="live-speech-${drill.id}" class="text-lg font-chinese font-bold text-rose-100 min-h-[1.75rem]">
                          ${state.liveSpokenText || 'Micro đang mở... Bạn hãy nói câu tiếng Trung thật to rõ ràng'}
                        </p>
                      </div>
                      <p class="text-xs text-rose-200/90 font-medium flex items-center gap-1.5">
                        👉 <span>Micro sẽ tiếp tục mở và ghi âm cả câu dài. <b>Nói xong hãy bấm nút đỏ "NÓI XONG - BẤM VÀO ĐÂY ĐỂ DỪNG"</b> để xem điểm số.</span>
                      </p>
                    </div>
                  ` : `
                    <p class="text-xs text-slate-400">
                      💡 <b>Hướng dẫn luyện nói:</b> Bấm <b>"Bấm để Bắt đầu Ghi âm"</b>, nói trọn vẹn cả câu tiếng Trung (hệ thống sẽ giữ micro liên tục không tự ngắt). Sau khi nói xong, bấm nút để dừng và nhận kết quả chấm điểm AI.
                    </p>
                  `}

                </div>

                <!-- 4. RECOGNITION RESULT & SCORE -->
                ${recognized ? `
                  <div class="p-4 rounded-2xl ${score >= 80 ? 'bg-emerald-950/40 border border-emerald-500/40 text-emerald-200' : (score >= 50 ? 'bg-amber-950/40 border border-amber-500/40 text-amber-200' : 'bg-rose-950/40 border border-rose-500/40 text-rose-200')} space-y-3">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold uppercase tracking-wider">Kết quả phát âm AI ghi nhận:</span>
                      <span class="text-xs font-bold font-mono px-3 py-1 rounded-full bg-slate-900 border border-current">
                        Độ chuẩn xác: ${score}%
                      </span>
                    </div>

                    <div class="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                      <p class="text-xs text-slate-400 mb-1">Câu bạn vừa nói:</p>
                      <p class="text-lg font-chinese font-bold text-white">
                        "${recognized}"
                      </p>
                    </div>

                    <div class="text-xs text-slate-300 pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span>${score >= 80 ? '🌟 Tuyệt vời! Bạn phát âm trọn vẹn và rất chuẩn xác.' : (score >= 50 ? '👍 Rất tốt! Bạn đã nói được phần lớn câu, hãy chú ý các thanh điệu rõ hơn.' : '💪 Bạn đã cố gắng rất tốt! Hãy bấm nghe lại câu mẫu rồi thử nói lại lần nữa.')}</span>
                      <div class="flex items-center gap-2">
                        <button onclick="window.playSpeech('${drill.sampleAnswer.replace(/'/g, "\\'")}')" class="text-xs underline text-emerald-400 hover:text-emerald-300 flex items-center gap-1">
                          ${ICONS.volume} Nghe câu chuẩn
                        </button>
                        <button onclick="window.startSpeakingPractice('${drill.id}', '${drill.sampleAnswer.replace(/'/g, "\\'")}')" class="text-xs font-bold text-rose-400 hover:text-rose-300 ml-2">
                          🔄 Nói lại
                        </button>
                      </div>
                    </div>
                  </div>
                ` : ''}

              </div>
            `;
          }).join('')}
        </div>

      </div>
    `;
  }

  // ==========================================
  // TAB 4: NOTEBOOK (SỔ TAY TỪ VỰNG ĐẦY ĐỦ)
  // ==========================================
  function renderNotebookTab() {
    let allWords = [];
    getActiveCourseData().lessons.forEach(l => {
      if (l.words) {
        l.words.forEach(w => {
          allWords.push({ ...w, lessonId: l.id, lessonTitle: l.title });
        });
      }
    });

    const curLesson = getCurrentLesson();

    let filtered = state.notebookLessonFilter === 'current' 
      ? allWords.filter(w => w.lessonId === state.selectedLessonId)
      : allWords;

    if (state.notebookSearch.trim()) {
      const q = state.notebookSearch.trim().toLowerCase();
      filtered = filtered.filter(w => 
        w.hanzi.toLowerCase().includes(q) ||
        w.pinyin.toLowerCase().includes(q) ||
        w.hanviet.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q)
      );
    }

    if (state.notebookFilter === 'learned') {
      filtered = filtered.filter(w => state.learnedWords.has(w.id));
    } else if (state.notebookFilter === 'unlearned') {
      filtered = filtered.filter(w => !state.learnedWords.has(w.id));
    }

    return `
      <div class="space-y-6 animate-fade-in">
        
        <!-- Notebook Filter Bar -->
        <div class="rounded-3xl bg-[#111827] border border-slate-800 p-5 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            
            <div class="relative flex-1 max-w-md">
              <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                ${ICONS.search}
              </span>
              <input type="text" value="${state.notebookSearch}" oninput="window.setNotebookSearch(this.value)" placeholder="Tìm kiếm chữ Hán, Pinyin, Hán Việt, dịch nghĩa..." class="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500">
            </div>

            <div class="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
              <button onclick="window.setNotebookLessonFilter('current')" class="px-3 py-1.5 rounded-lg transition-all ${state.notebookLessonFilter === 'current' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'}">
                Bài hiện tại (${curLesson.id})
              </button>
              <button onclick="window.setNotebookLessonFilter('all')" class="px-3 py-1.5 rounded-lg transition-all ${state.notebookLessonFilter === 'all' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'}">
                Toàn bộ ${getTotalLessonsCount()} bài (${allWords.length} từ)
              </button>
            </div>

          </div>

          <div class="flex items-center gap-2 pt-2 border-t border-slate-800/80 text-xs">
            <span class="text-slate-400">Trạng thái:</span>
            ${[
              { id: 'all', label: 'Tất cả' },
              { id: 'unlearned', label: 'Chưa nhớ' },
              { id: 'learned', label: 'Đã nhớ' }
            ].map(f => `
              <button onclick="window.setNotebookFilter('${f.id}')" class="px-3 py-1 rounded-lg border transition-all ${state.notebookFilter === f.id ? 'bg-slate-800 border-cyan-500/50 text-cyan-300 font-bold' : 'border-slate-800 text-slate-400 hover:text-slate-200'}">
                ${f.label}
              </button>
            `).join('')}
            <span class="ml-auto text-xs text-slate-400 font-mono">Hiển thị: <strong>${filtered.length}</strong> từ</span>
          </div>
        </div>

        <!-- Word List -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${filtered.length === 0 ? `
            <div class="col-span-full p-12 text-center text-slate-500 bg-slate-900/40 rounded-2xl border border-slate-800">
              Không tìm thấy từ vựng nào phù hợp với bộ lọc.
            </div>
          ` : filtered.map(w => {
            const isLearned = state.learnedWords.has(w.id);
            return `
              <div class="rounded-2xl bg-[#111827] border transition-all duration-200 p-5 flex flex-col justify-between ${isLearned ? 'border-emerald-500/30 bg-emerald-950/10' : 'border-slate-800 hover:border-slate-700'}">
                
                <div>
                  <div class="flex items-start justify-between gap-3">
                    <div>
                      <div class="flex items-baseline gap-2">
                        <button onclick="window.openHanziModal('${w.hanzi.replace(/'/g, "\\'")}', '${(w.pinyin || '').replace(/'/g, "\\'")}', '${(w.hanviet || '').replace(/'/g, "\\'")}', '${(w.meaning || '').replace(/'/g, "\\'")}')" class="text-2xl font-bold font-chinese text-white hover:text-emerald-400 tracking-wide transition-colors text-left" title="Xem bộ thủ, cách nhớ & tập viết">${w.hanzi}</button>
                        <span class="text-sm font-mono text-cyan-400 font-semibold">${w.pinyin}</span>
                      </div>
                      <div class="flex items-center gap-2 text-xs text-slate-400 mt-1">
                        <span>Âm HV: <strong class="text-slate-300 font-medium">${w.hanviet}</strong></span>
                        <span class="text-slate-600">&bull;</span>
                        <span class="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 font-mono text-[11px]">${w.type}</span>
                        ${state.notebookLessonFilter === 'all' ? `
                          <span class="text-slate-600">&bull;</span>
                          <span class="text-cyan-400/80">Bài ${w.lessonId}</span>
                        ` : ''}
                      </div>
                    </div>

                    <div class="flex items-center gap-1.5">
                      <button onclick="window.openHanziModal('${w.hanzi.replace(/'/g, "\\'")}', '${(w.pinyin || '').replace(/'/g, "\\'")}', '${(w.hanviet || '').replace(/'/g, "\\'")}', '${(w.meaning || '').replace(/'/g, "\\'")}')" class="px-2.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold transition-colors" title="Phân tích bộ thủ & Tập viết">
                        ✍️ Chiết tự
                      </button>
                      <button onclick="window.playSpeech('${w.hanzi}')" class="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-700 transition-colors" title="Nghe phát âm">
                        ${ICONS.volume}
                      </button>
                      <button onclick="window.toggleWordLearned('${w.id}')" class="p-2 rounded-xl transition-colors ${isLearned ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' : 'bg-slate-800 text-slate-400 hover:text-white'}" title="${isLearned ? 'Đã nhớ' : 'Chưa nhớ'}">
                        ${ICONS.check}
                      </button>
                    </div>
                  </div>

                  <p class="text-sm font-semibold text-slate-200 mt-2">${w.meaning}</p>

                  ${w.example ? `
                    <div class="mt-3 pt-3 border-t border-slate-800/80 text-xs space-y-1 bg-slate-900/60 p-3 rounded-xl">
                      <div class="flex items-center justify-between">
                        <p class="font-chinese text-sm text-slate-200">${w.example}</p>
                        <button onclick="window.playSpeech('${w.example}')" class="text-slate-400 hover:text-cyan-400 transition-colors" title="Nghe câu">
                          ${ICONS.volume}
                        </button>
                      </div>
                      <p class="font-mono text-cyan-400/90 text-[11px]">${w.examplePinyin || ''}</p>
                      <p class="text-slate-400 text-[11px]">${w.exampleMeaning || ''}</p>
                    </div>
                  ` : ''}
                </div>

              </div>
            `;
          }).join('')}
        </div>

      </div>
    `;
  }

  // ==========================================
  // TAB 5: FLASHCARD 3D & LUYỆN PHÁT ÂM TỪ VỰNG
  // ==========================================
  function renderFlashcardTab() {
    if (state.fcDeck.length === 0) {
      buildFlashcardDeck();
    }

    const deck = state.fcDeck;
    const card = deck[state.fcIndex];
    const isLearned = card ? state.learnedWords.has(card.id) : false;
    const isFcRecording = isSpeakingActive && state.fcSpeakingWordId === (card ? card.id : null);
    const fcSpoken = card ? state.fcRecognizedText[card.id] : null;
    const fcScore = card ? state.fcSpeakingScore[card.id] : null;
    const hasFcAudio = card ? !!state.fcRecordedAudioUrls[card.id] : false;

    return `
      <div class="max-w-2xl mx-auto space-y-6 animate-fade-in">
        
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div class="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button onclick="window.setFlashcardMode('lesson')" class="px-3 py-1.5 rounded-lg transition-all ${state.fcMode === 'lesson' ? 'bg-teal-600 text-white font-bold' : 'text-slate-400 hover:text-white'}">
              Bài hiện tại (${getCurrentLesson().id})
            </button>
            <button onclick="window.setFlashcardMode('unlearned')" class="px-3 py-1.5 rounded-lg transition-all ${state.fcMode === 'unlearned' ? 'bg-teal-600 text-white font-bold' : 'text-slate-400 hover:text-white'}">
              Từ chưa thuộc
            </button>
            <button onclick="window.setFlashcardMode('all')" class="px-3 py-1.5 rounded-lg transition-all ${state.fcMode === 'all' ? 'bg-teal-600 text-white font-bold' : 'text-slate-400 hover:text-white'}">
              Tất cả ${getTotalLessonsCount()} bài
            </button>
          </div>

          <div class="text-xs text-slate-400 font-mono">
            Thẻ: <strong class="text-teal-400 text-sm">${deck.length > 0 ? state.fcIndex + 1 : 0}</strong> / ${deck.length}
          </div>
        </div>

        ${!card ? `
          <div class="h-96 rounded-3xl bg-slate-900/60 border border-slate-800 flex flex-col items-center justify-center p-8 text-center">
            <div class="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4">
              ${ICONS.award}
            </div>
            <h3 class="text-lg font-bold text-white">Xuất sắc! Bạn không có từ nào trong danh sách này.</h3>
            <p class="text-xs text-slate-400 mt-1">Chọn chế độ "Bài hiện tại" hoặc "Tất cả ${getTotalLessonsCount()} bài" để tiếp tục ôn tập.</p>
          </div>
        ` : `
          <div class="perspective-container h-[400px] sm:h-[420px] w-full cursor-pointer select-none" onclick="window.flipFlashcard()" ontouchstart="window.handleFcTouchStart(event)" ontouchend="window.handleFcTouchEnd(event)">
            <div class="flashcard-inner ${state.fcFlipped ? 'is-flipped' : ''}">
              
              <!-- FRONT FACE -->
              <div class="flashcard-face flashcard-front">
                <div class="flex items-center justify-between text-xs text-slate-400">
                  <span class="font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700">Bài ${card.lessonId}</span>
                  <span class="text-[11px] text-teal-400 font-medium hidden sm:inline">Nhấn chuột hoặc phím Space để lật thẻ</span>
                  <span class="text-[11px] text-teal-400 font-medium sm:hidden">Chạm để lật • Vuốt đổi thẻ</span>
                </div>

                <div class="text-center my-auto">
                  <div class="text-6xl sm:text-7xl font-bold font-chinese text-white tracking-widest drop-shadow-md">
                    ${card.hanzi}
                  </div>
                  <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
                    <button onclick="event.stopPropagation(); window.playSpeech('${card.hanzi}')" class="px-3.5 py-2 rounded-full bg-slate-800/90 hover:bg-teal-500 hover:text-white text-slate-300 text-xs font-semibold border border-slate-700 transition-all inline-flex items-center gap-1.5 shadow">
                      ${ICONS.volume} <span>Nghe mẫu</span>
                    </button>
                    <button onclick="event.stopPropagation(); window.openHanziModal('${card.hanzi.replace(/'/g, "\\'")}', '${(card.pinyin || '').replace(/'/g, "\\'")}', '${(card.hanviet || '').replace(/'/g, "\\'")}', '${(card.meaning || '').replace(/'/g, "\\'")}')" class="px-3.5 py-2 rounded-full bg-indigo-600/90 hover:bg-indigo-500 text-white text-xs font-semibold border border-indigo-400/40 transition-all inline-flex items-center gap-1.5 shadow">
                      <span>✍️ Bộ thủ & Viết</span>
                    </button>
                    ${isFcRecording ? `
                      <button onclick="event.stopPropagation(); window.stopFlashcardSpeaking()" class="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg shadow-rose-950/60 ring-2 ring-rose-400 animate-pulse transition-all inline-flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full bg-white animate-ping"></span>
                        <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>
                        <span>Dừng thu (<span id="fc-recording-timer-front-${card.id}" class="font-mono">00:00</span>)</span>
                      </button>
                    ` : `
                      <button onclick="event.stopPropagation(); window.startFlashcardSpeaking('${card.id}', '${card.hanzi.replace(/'/g, "\\'")}')" class="px-4 py-2 rounded-full bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white text-xs font-semibold shadow-md shadow-rose-950/40 transition-all inline-flex items-center gap-1.5">
                        <span>${ICONS.mic}</span>
                        <span>Luyện nói phát âm</span>
                      </button>
                    `}
                  </div>
                </div>

                <div class="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-800/60">
                  <span>Loại từ: <strong class="text-slate-400 font-mono">${card.type}</strong></span>
                  <span>Âm Hán Việt: <strong class="text-slate-300">${card.hanviet}</strong></span>
                </div>
              </div>

              <!-- BACK FACE -->
              <div class="flashcard-face flashcard-back">
                <div class="flex items-center justify-between text-xs text-slate-400">
                  <span class="font-mono px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/30">Giải nghĩa chi tiết</span>
                  <button onclick="event.stopPropagation(); window.playSpeech('${card.hanzi}')" class="p-1.5 rounded-lg bg-emerald-900/40 text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors">
                    ${ICONS.volume}
                  </button>
                </div>

                <div class="text-center my-auto space-y-3">
                  <h3 class="text-3xl sm:text-4xl font-bold font-chinese text-white">${card.hanzi}</h3>
                  <p class="text-xl font-mono text-emerald-400 font-bold">${card.pinyin}</p>
                  <p class="text-xs text-slate-400">Âm Hán Việt: <strong class="text-slate-200">${card.hanviet}</strong></p>
                  <p class="text-lg font-semibold text-slate-100 px-4">${card.meaning}</p>
                  
                  ${card.example ? `
                    <div class="mt-4 p-3 rounded-2xl bg-slate-900/80 border border-slate-800 text-left text-xs space-y-1">
                      <div class="flex items-center justify-between">
                        <span class="font-chinese text-slate-200">${card.example}</span>
                        <button onclick="event.stopPropagation(); window.playSpeech('${card.example}')" class="text-slate-400 hover:text-emerald-400 transition-colors">
                          ${ICONS.volume}
                        </button>
                      </div>
                      <p class="text-[11px] font-mono text-emerald-400/90">${card.examplePinyin || ''}</p>
                      <p class="text-[11px] text-slate-400">${card.exampleMeaning || ''}</p>
                    </div>
                  ` : ''}
                </div>

                <div class="flex items-center justify-between text-xs text-slate-400 pt-3 border-t border-slate-800/60">
                  <span>Trạng thái: <strong class="${isLearned ? 'text-emerald-400' : 'text-amber-400'}">${isLearned ? 'Đã thuộc' : 'Chưa thuộc'}</strong></span>
                  <span class="text-slate-500 text-[11px]">Bấm lại để lật về trước</span>
                </div>
              </div>

            </div>
          </div>

          <!-- VOCABULARY PRONUNCIATION PRACTICE MODULE -->
          <div class="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 space-y-3.5 shadow-xl">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center font-bold">
                  ${ICONS.mic}
                </div>
                <div>
                  <h4 class="text-sm font-bold text-white flex items-center gap-2">
                    Luyện phát âm từ:
                    <span class="text-base font-chinese text-teal-300 font-extrabold">${card.hanzi}</span>
                    <span class="text-xs font-mono text-emerald-400 font-normal">(${card.pinyin})</span>
                  </h4>
                  <p class="text-xs text-slate-400">${card.meaning}</p>
                </div>
              </div>
              
              <button onclick="window.playSpeech('${card.hanzi}')" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-300 text-xs font-medium border border-slate-700 transition-all flex items-center gap-1.5" title="Nghe giọng đọc chuẩn bản xứ">
                ${ICONS.volume} <span>Nghe mẫu</span>
              </button>
            </div>

            <!-- Action Buttons -->
            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              ${isFcRecording ? `
                <button onclick="window.stopFlashcardSpeaking()" class="px-6 py-3 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-extrabold text-xs sm:text-sm flex items-center gap-2.5 shadow-xl shadow-rose-950/60 ring-2 ring-rose-400 animate-pulse transition-all">
                  <span class="w-2.5 h-2.5 rounded-full bg-white animate-ping"></span>
                  <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>
                  <span>NÓI XONG - BẤM VÀO ĐÂY ĐỂ DỪNG (<span id="fc-recording-timer-${card.id}" class="font-mono">00:00</span>)</span>
                </button>
              ` : `
                <button onclick="window.startFlashcardSpeaking('${card.id}', '${card.hanzi.replace(/'/g, "\\'")}')" class="px-5 py-3 rounded-2xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-rose-950/50 transition-all">
                  <span class="w-2 h-2 rounded-full bg-rose-300 animate-pulse"></span>
                  <span>${ICONS.mic}</span>
                  <span>Bắt đầu Thu âm phát âm</span>
                </button>
              `}

              ${hasFcAudio ? `
                <button onclick="window.playFcRecordedAudio('${card.id}')" class="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-all flex items-center gap-2">
                  ${ICONS.play} <span>Nghe lại giọng bạn</span>
                </button>
              ` : ''}
            </div>

            <!-- Live Recording Box -->
            ${isFcRecording ? `
              <div class="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/50 space-y-2">
                <div class="flex items-center justify-between text-xs text-rose-300">
                  <span class="flex items-center gap-2 font-bold uppercase tracking-wider">
                    <span class="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                    Đang mở Micro ghi âm...
                  </span>
                  <span class="text-[11px] text-slate-400">Micro KHÔNG tự ngắt, bạn nói xong bấm nút đỏ</span>
                </div>
                <div class="p-3 rounded-xl bg-slate-950/80 border border-rose-900/50">
                  <p class="text-xs text-slate-400 mb-0.5">Âm thanh AI đang nhận diện:</p>
                  <p id="fc-live-speech-${card.id}" class="text-base font-chinese font-bold text-rose-100 min-h-[1.5rem]">
                    ${state.liveSpokenText || 'Hãy phát âm từ "' + card.hanzi + '" vào micro...'}
                  </p>
                </div>
              </div>
            ` : ''}

            <!-- AI Pronunciation Score & Comparison -->
            ${fcSpoken ? `
              <div class="p-4 rounded-2xl ${fcScore >= 80 ? 'bg-emerald-950/40 border border-emerald-500/40 text-emerald-200' : (fcScore >= 50 ? 'bg-amber-950/40 border border-amber-500/40 text-amber-200' : 'bg-rose-950/40 border border-rose-500/40 text-rose-200')} space-y-2.5">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold uppercase tracking-wider">Kết quả chấm điểm AI:</span>
                  <span class="text-xs font-bold font-mono px-3 py-1 rounded-full bg-slate-900 border border-current">
                    Độ chuẩn: ${fcScore}%
                  </span>
                </div>

                <div class="flex items-center justify-between flex-wrap gap-2 text-sm">
                  <div>
                    <span class="text-xs text-slate-400">Từ bạn nói: </span>
                    <strong class="font-chinese text-base text-white">"${fcSpoken}"</strong>
                  </div>
                  <div>
                    <span class="text-xs text-slate-400">Từ chuẩn: </span>
                    <strong class="font-chinese text-base text-emerald-300">${card.hanzi}</strong>
                  </div>
                </div>

                <div class="text-xs text-slate-300 pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-slate-800/60">
                  <span>${fcScore >= 80 ? '🌟 Phát âm rất chuẩn xác! Đúng thanh điệu.' : (fcScore >= 50 ? '👍 Khá tốt! Hãy chú ý phát âm rõ thanh điệu hơn.' : '💪 Hãy nghe lại mẫu và thử phát âm lại nhé.')}</span>
                  
                  <div class="flex items-center gap-2">
                    ${fcScore >= 80 && !isLearned ? `
                      <button onclick="window.toggleFlashcardLearned('${card.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-all flex items-center gap-1">
                        ${ICONS.check} Đánh dấu Đã nhớ
                      </button>
                    ` : ''}
                    <button onclick="window.startFlashcardSpeaking('${card.id}', '${card.hanzi.replace(/'/g, "\\'")}')" class="text-xs font-semibold text-rose-400 hover:text-rose-300">
                      🔄 Luyện lại
                    </button>
                  </div>
                </div>
              </div>
            ` : ''}

          </div>

          <div class="flex items-center justify-between gap-3">
            <button onclick="window.prevFlashcard()" class="flex-1 py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs transition-all flex items-center justify-center gap-2">
              ${ICONS.chevronLeft} Thẻ trước
            </button>

            <button onclick="window.toggleFlashcardLearned('${card.id}')" class="px-5 py-3 rounded-2xl font-semibold text-xs transition-all flex items-center justify-center gap-2 border ${isLearned ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-500 hover:text-emerald-400'}">
              ${ICONS.check}
              <span>${isLearned ? 'Đã nhớ từ này' : 'Đánh dấu Đã nhớ'}</span>
            </button>

            <button onclick="window.nextFlashcard()" class="flex-1 py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs transition-all flex items-center justify-center gap-2">
              Thẻ sau ${ICONS.chevronRight}
            </button>
          </div>
        `}

      </div>
    `;
  }

  // ==========================================
  // TAB 6: SENTENCES (NGỮ PHÁP & MẪU CÂU TRỌNG ĐIỂM)
  // ==========================================
  function renderSentencesTab() {
    const curLesson = getCurrentLesson();
    const grammarPoints = curLesson.grammarPoints || [];
    const sentences = curLesson.sentences || [];

    return `
      <div class="max-w-4xl mx-auto space-y-6 animate-fade-in">
        
        <!-- Header Card -->
        <div class="rounded-3xl bg-[#111827] border border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Bài ${curLesson.id}: ${curLesson.title}
              </span>
              <span class="text-xs text-slate-400 font-mono">(${grammarPoints.length} Điểm ngữ pháp trọng tâm)</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-bold text-white tracking-tight">Ngữ pháp & Mẫu câu trọng điểm</h2>
            <p class="text-xs text-slate-400 mt-1">Phân tích chi tiết quy tắc, công thức cấu trúc, lưu ý ngữ dụng và ví dụ thực tế</p>
          </div>

          <div class="flex items-center gap-2">
            <button onclick="window.prevLesson()" ${curLesson.id === 1 ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-800 hover:text-white"'} class="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-colors" title="Bài trước">
              ${ICONS.chevronLeft}
            </button>
            <span class="text-xs font-mono text-slate-300 font-bold px-2">Bài ${curLesson.id} / ${getTotalLessonsCount()}</span>
            <button onclick="window.nextLesson()" ${curLesson.id === getTotalLessonsCount() ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-800 hover:text-white"'} class="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-colors" title="Bài sau">
              ${ICONS.chevronRight}
            </button>
          </div>
        </div>

        <!-- Grammar Points Detailed Cards -->
        <div class="space-y-6">
          ${grammarPoints.length > 0 ? grammarPoints.map((gp, gIdx) => `
            <div class="rounded-3xl bg-[#111827] border border-slate-800 hover:border-indigo-500/40 p-6 sm:p-7 space-y-4 shadow-xl transition-all">
              
              <!-- Grammar Point Title -->
              <div class="flex items-start justify-between gap-3 border-b border-slate-800/80 pb-3">
                <div class="space-y-1">
                  <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-md bg-indigo-950/80 text-indigo-400 font-bold text-xs border border-indigo-500/30 font-mono">
                      NGỮ PHÁP ${gIdx + 1}
                    </span>
                  </div>
                  <h3 class="text-lg sm:text-xl font-bold text-white tracking-wide">
                    ${gp.title}
                  </h3>
                </div>
              </div>

              <!-- Formula Box -->
              <div class="rounded-2xl bg-slate-950/80 border border-indigo-900/40 p-4 space-y-1.5">
                <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
                  Cấu trúc công thức:
                </span>
                <pre class="text-xs sm:text-sm font-mono text-emerald-300 whitespace-pre-wrap leading-relaxed">${gp.structure}</pre>
              </div>

              <!-- Explanation -->
              <div class="space-y-2 text-sm text-slate-300 leading-relaxed">
                <p>${gp.explanation}</p>
                
                ${gp.notes ? `
                  <div class="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200/90 space-y-1">
                    <div class="font-bold flex items-center gap-1.5 text-amber-400 uppercase tracking-wider text-[11px]">
                      <span>💡</span> <span>Lưu ý quan trọng & Lỗi thường gặp:</span>
                    </div>
                    <p class="whitespace-pre-line leading-relaxed">${gp.notes}</p>
                  </div>
                ` : ''}
              </div>

              <!-- Examples Section -->
              <div class="pt-2 space-y-2.5">
                <span class="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <span>📌</span> <span>Câu ví dụ thực tế:</span>
                </span>
                
                <div class="space-y-2">
                  ${(gp.examples || []).map((ex, eIdx) => `
                    <div class="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 flex items-start justify-between gap-3 transition-colors">
                      <div class="space-y-1">
                        <p class="text-base sm:text-lg font-chinese font-semibold text-white tracking-wide">
                          ${ex.hanzi}
                        </p>
                        <p class="text-xs font-mono text-indigo-400">
                          ${ex.pinyin}
                        </p>
                        <p class="text-xs sm:text-sm text-slate-300">
                          ${ex.meaning}
                        </p>
                      </div>

                      <button onclick="window.playSpeech('${ex.hanzi.replace(/'/g, "\\'")}')" class="p-2 rounded-xl bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition-all shrink-0" title="Nghe phát âm">
                        ${ICONS.volume}
                      </button>
                    </div>
                  `).join('')}
                </div>
              </div>

            </div>
          `).join('') : `
            <!-- Fallback if grammarPoints not loaded -->
            <div class="space-y-4">
              ${sentences.map((s, idx) => `
                <div class="rounded-2xl bg-[#111827] border border-slate-800 p-6 space-y-3">
                  <div class="flex items-start justify-between gap-4">
                    <span class="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs font-bold font-mono">
                      ${idx + 1}
                    </span>
                    <button onclick="window.playSpeech('${s.hanzi.replace(/'/g, "\\'")}')" class="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-indigo-400 hover:bg-slate-700 transition-colors">
                      ${ICONS.volume}
                    </button>
                  </div>
                  <div>
                    <p class="text-xl sm:text-2xl font-chinese font-semibold text-white">${s.hanzi}</p>
                    <p class="text-sm font-mono text-indigo-400 mt-1">${s.pinyin}</p>
                    <p class="text-base text-slate-300 mt-2">${s.meaning}</p>
                  </div>
                  ${s.grammar ? `<div class="mt-3 pt-3 border-t border-slate-800 text-xs text-slate-400">${s.grammar}</div>` : ''}
                </div>
              `).join('')}
            </div>
          `}
        </div>

      </div>
    `;
  }

  // ==========================================
  // TAB 7: QUIZ (KIỂM TRA TRẮC NGHIỆM)
  // ==========================================
  function renderQuizTab() {
    if (state.quizQuestions.length === 0) {
      buildQuizQuestions();
    }

    const curLesson = getCurrentLesson();
    const questions = state.quizQuestions;
    const q = questions[state.quizIndex];

    return `
      <div class="max-w-2xl mx-auto space-y-6 animate-fade-in">
        
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div class="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button onclick="window.setQuizMode('lesson')" class="px-3 py-1.5 rounded-lg transition-all ${state.quizMode === 'lesson' ? 'bg-amber-600 text-white font-bold' : 'text-slate-400 hover:text-white'}">
              Bài hiện tại (${curLesson.id})
            </button>
            <button onclick="window.setQuizMode('comprehensive')" class="px-3 py-1.5 rounded-lg transition-all ${state.quizMode === 'comprehensive' ? 'bg-amber-600 text-white font-bold' : 'text-slate-400 hover:text-white'}">
              Tổng hợp ${getTotalLessonsCount()} bài
            </button>
          </div>

          <div class="text-xs text-slate-400 font-mono">
            Câu: <strong class="text-amber-400 text-sm">${questions.length > 0 ? state.quizIndex + 1 : 0}</strong> / ${questions.length}
          </div>
        </div>

        ${state.quizFinished ? `
          <div class="rounded-3xl bg-[#111827] border border-slate-800 p-8 text-center space-y-6">
            <div class="w-20 h-20 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto text-3xl">
              🏆
            </div>
            <div>
              <h3 class="text-2xl font-bold text-white">Hoàn thành bài kiểm tra!</h3>
              <p class="text-sm text-slate-400 mt-1">Kết quả kiểm tra kiến thức của bạn:</p>
            </div>

            <div class="text-5xl font-extrabold text-amber-400 font-mono">
              ${state.quizScore} / ${questions.length}
            </div>

            <p class="text-sm text-slate-300">
              ${state.quizScore === questions.length ? 'Xuất sắc! Bạn đã nắm vững 100% nội dung.' : 'Luyện tập thêm qua Tab Flashcard, Luyện nói và Luyện đọc Hội thoại để đạt kết quả tối đa nhé!'}
            </p>

            <div class="pt-4 flex justify-center gap-3">
              <button onclick="window.restartQuiz()" class="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-all flex items-center gap-2">
                ${ICONS.refresh} Làm lại bài thi
              </button>
            </div>
          </div>
        ` : !q ? `
          <div class="p-12 text-center text-slate-500 bg-slate-900/40 rounded-2xl border border-slate-800">
            Chưa có câu hỏi trắc nghiệm cho bài này.
          </div>
        ` : `
          <div class="rounded-3xl bg-[#111827] border border-slate-800 p-6 sm:p-8 space-y-6">
            
            <div class="space-y-2">
              <span class="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Câu hỏi ${state.quizIndex + 1}
              </span>
              <h3 class="text-lg sm:text-xl font-bold text-white leading-relaxed">
                ${q.question}
              </h3>
            </div>

            <div class="space-y-3">
              ${q.options.map((opt, optIdx) => {
                const isSelected = state.quizSelectedAnswer === optIdx;
                let optStyle = 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700';

                if (state.quizSubmitted) {
                  if (optIdx === q.answer) {
                    optStyle = 'border-emerald-500 bg-emerald-950/40 text-emerald-300 ring-1 ring-emerald-500/50';
                  } else if (isSelected && isSelected !== q.answer) {
                    optStyle = 'border-rose-500 bg-rose-950/40 text-rose-300 ring-1 ring-rose-500/50';
                  }
                } else if (isSelected) {
                  optStyle = 'border-amber-500 bg-amber-950/30 text-amber-200 ring-1 ring-amber-500/50';
                }

                return `
                  <button onclick="window.selectQuizOption(${optIdx})" ${state.quizSubmitted ? 'disabled' : ''} class="w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between ${optStyle}">
                    <span class="text-sm font-medium">${opt}</span>
                    <span class="w-6 h-6 rounded-full border border-current/40 flex items-center justify-center text-xs font-mono">
                      ${['A', 'B', 'C', 'D'][optIdx] || optIdx + 1}
                    </span>
                  </button>
                `;
              }).join('')}
            </div>

            ${state.quizSubmitted ? `
              <div class="p-4 rounded-2xl ${state.quizSelectedAnswer === q.answer ? 'bg-emerald-950/40 border border-emerald-500/40 text-emerald-200' : 'bg-rose-950/40 border border-rose-500/40 text-rose-200'} text-xs space-y-1">
                <p class="font-bold">${state.quizSelectedAnswer === q.answer ? '✓ Chính xác!' : '✗ Chưa chính xác!'}</p>
                <p class="text-slate-300">${q.explanation || ''}</p>
              </div>
            ` : ''}

            <div class="pt-4 border-t border-slate-800/80 flex items-center justify-between">
              <span class="text-xs text-slate-400 font-mono">Điểm hiện tại: <strong class="text-amber-400 font-bold">${state.quizScore}</strong></span>

              ${!state.quizSubmitted ? `
                <button onclick="window.submitQuizAnswer()" ${state.quizSelectedAnswer === null ? 'disabled class="opacity-50 cursor-not-allowed"' : ''} class="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all">
                  Xác nhận câu trả lời
                </button>
              ` : `
                <button onclick="window.nextQuizQuestion()" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs transition-all flex items-center gap-2">
                  ${state.quizIndex + 1 < questions.length ? 'Câu tiếp theo' : 'Xem kết quả'} ${ICONS.chevronRight}
                </button>
              `}
            </div>

          </div>
        `}

      </div>
    `;
  }

  // ==========================================
  // HANZI RADICAL, MNEMONIC & WRITING MODAL
  // ==========================================
  let hanziWriterInstance = null;

  function extractChineseChars(str) {
    if (!str) return [];
    return Array.from(str).filter(ch => /[\u4e00-\u9fff]/.test(ch));
  }

  window.openHanziModal = function(hanzi, pinyin, hanviet, meaning) {
    const chars = extractChineseChars(hanzi);
    if (chars.length === 0) return;
    state.hanziModalWord = { hanzi, pinyin, hanviet, meaning, chars };
    state.hanziModalCharIdx = 0;
    state.hanziWritingMode = 'animate';
    state.hanziStrokeCount = null;
    state.hanziQuizStatus = '';
    render();
  };

  window.closeHanziModal = function() {
    state.hanziModalWord = null;
    hanziWriterInstance = null;
    render();
  };

  window.selectHanziChar = function(idx) {
    state.hanziModalCharIdx = idx;
    state.hanziWritingMode = 'animate';
    state.hanziStrokeCount = null;
    state.hanziQuizStatus = '';
    render();
  };

  window.animateHanziStroke = function() {
    state.hanziWritingMode = 'animate';
    state.hanziQuizStatus = '';
    if (hanziWriterInstance) {
      hanziWriterInstance.cancelQuiz();
      hanziWriterInstance.showCharacter();
      hanziWriterInstance.animateCharacter();
    } else {
      render();
    }
  };

  window.startHanziQuiz = function() {
    state.hanziWritingMode = 'quiz';
    state.hanziQuizStatus = '✍️ Hãy dùng tay hoặc chuột viết từng nét theo thứ tự chuẩn!';
    const statusEl = document.getElementById('hanzi-quiz-status');
    if (statusEl) statusEl.textContent = state.hanziQuizStatus;

    if (hanziWriterInstance) {
      hanziWriterInstance.quiz({
        onMistake: function(strokeData) {
          const el = document.getElementById('hanzi-quiz-status');
          if (el) {
            el.textContent = `⚠️ Nét số ${strokeData.strokeNum + 1} chưa đúng hướng/vị trí, hãy thử lại!`;
            el.className = 'text-xs font-medium text-amber-400 text-center min-h-[1.25rem]';
          }
        },
        onCorrectStroke: function(strokeData) {
          const el = document.getElementById('hanzi-quiz-status');
          if (el) {
            el.textContent = `✓ Chuẩn! Còn ${strokeData.strokesRemaining} nét nữa...`;
            el.className = 'text-xs font-medium text-emerald-400 text-center min-h-[1.25rem]';
          }
        },
        onComplete: function(summaryData) {
          const el = document.getElementById('hanzi-quiz-status');
          if (el) {
            el.textContent = `🎉 Tuyệt vời! Hoàn thành chữ "${summaryData.character}" (sai ${summaryData.totalMistakes} lần).`;
            el.className = 'text-xs font-bold text-emerald-300 text-center min-h-[1.25rem]';
          }
        }
      });
    }
  };

  function initHanziWriterInstance() {
    if (!state.hanziModalWord) return;
    const container = document.getElementById('hanzi-writer-target');
    if (!container) return;
    container.innerHTML = '';

    const ch = state.hanziModalWord.chars[state.hanziModalCharIdx] || state.hanziModalWord.chars[0];
    if (typeof HanziWriter === 'undefined') {
      container.innerHTML = `<div class="w-full h-full flex items-center justify-center text-7xl font-chinese font-bold text-white">${ch}</div>`;
      return;
    }

    try {
      const size = window.innerWidth < 400 ? 190 : 220;
      HanziWriter.loadCharacterData(ch).then(charData => {
        const countEl = document.getElementById('hanzi-stroke-count');
        if (countEl && charData && charData.strokes) {
          countEl.textContent = `${charData.strokes.length} nét`;
        }
      }).catch(() => {});

      hanziWriterInstance = HanziWriter.create(container, ch, {
        width: size,
        height: size,
        padding: 12,
        strokeAnimationSpeed: 1.1,
        delayBetweenStrokes: 220,
        strokeColor: '#f8fafc',
        radicalColor: '#10b981',
        outlineColor: '#334155',
        drawingColor: '#38bdf8',
        drawingWidth: 16,
        showOutline: true,
        showHintAfterMisses: 2,
        highlightOnComplete: true
      });

      if (state.hanziWritingMode === 'quiz') {
        window.startHanziQuiz();
      } else {
        hanziWriterInstance.animateCharacter();
      }
    } catch (e) {
      container.innerHTML = `<div class="w-full h-full flex items-center justify-center text-7xl font-chinese font-bold text-white">${ch}</div>`;
    }
  }

  function renderHanziModal() {
    const w = state.hanziModalWord;
    if (!w) return '';
    const ch = w.chars[state.hanziModalCharIdx] || w.chars[0];
    const db = window.HANZI_DB || { radicals: {}, chars: {}, context: {} };
    const charInfo = db.chars[ch] || null;
    const radInfo = charInfo && db.radicals[charInfo.rad] ? db.radicals[charInfo.rad] : null;
    const ctxInfo = db.context[ch] || {};

    return `
      <div class="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in" onclick="if(event.target === this) window.closeHanziModal()">
        <div class="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#111827] border border-slate-700 shadow-2xl p-4 sm:p-6 space-y-5">
          
          <!-- Modal Header -->
          <div class="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold uppercase tracking-wider">
                  Chiết tự &amp; Tập viết
                </span>
                <span class="text-sm font-mono text-cyan-400 font-bold">${w.pinyin}</span>
                ${w.hanviet ? `<span class="text-xs text-slate-400">(HV: <strong class="text-slate-200">${w.hanviet}</strong>)</span>` : ''}
              </div>
              <h3 class="text-lg sm:text-xl font-bold text-white mt-1.5 flex items-center gap-2">
                <span class="font-chinese text-2xl text-emerald-300">${w.hanzi}</span>
                <span class="text-slate-400 text-sm font-normal">&mdash; ${w.meaning}</span>
              </h3>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <button onclick="window.playSpeech('${ch}')" class="p-2 rounded-xl bg-slate-800 hover:bg-emerald-600 text-slate-200 transition-colors" title="Nghe phát âm chữ ${ch}">
                ${ICONS.volume}
              </button>
              <button onclick="window.closeHanziModal()" class="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors" title="Đóng">
                ${ICONS.x}
              </button>
            </div>
          </div>

          <!-- Character Selector if multi-char word -->
          ${w.chars.length > 1 ? `
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs text-slate-400 font-medium">Chọn chữ để phân tích:</span>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${w.chars.map((c, idx) => `
                  <button onclick="window.selectHanziChar(${idx})" class="w-10 h-10 rounded-xl font-chinese text-xl font-bold transition-all border ${idx === state.hanziModalCharIdx ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-500/25 scale-105' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'}">
                    ${c}
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <!-- Main Body: Writing Canvas + Radical Analysis -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            
            <!-- Left: Interactive Stroke Order & Writing Pad -->
            <div class="md:col-span-5 flex flex-col items-center space-y-3 bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
              <div class="w-full flex items-center justify-between text-xs">
                <span class="text-slate-400 font-medium">Chữ: <strong class="text-white font-chinese text-base">${ch}</strong></span>
                <span id="hanzi-stroke-count" class="px-2 py-0.5 rounded-md bg-slate-800 text-cyan-300 font-mono text-[11px] border border-slate-700">Đang tải nét...</span>
              </div>

              <div id="hanzi-writer-target" class="mizige-box w-[190px] h-[190px] sm:w-[220px] sm:h-[220px] flex items-center justify-center shadow-inner"></div>

              <p id="hanzi-quiz-status" class="text-xs font-medium text-slate-400 text-center min-h-[1.25rem]">
                ${state.hanziQuizStatus || 'Màu xanh lá là nét của Bộ thủ chính'}
              </p>

              <div class="grid grid-cols-2 gap-2 w-full">
                <button onclick="window.animateHanziStroke()" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1.5">
                  <span>▶</span> <span>Xem nét viết</span>
                </button>
                <button onclick="window.startHanziQuiz()" class="px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow">
                  <span>✍️</span> <span>Tự tập viết</span>
                </button>
              </div>
            </div>

            <!-- Right: Radical, Structure, Mnemonic & Stroke Rule -->
            <div class="md:col-span-7 space-y-3.5">
              
              <!-- 1. Bộ thủ & Kết cấu -->
              <div class="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                <h4 class="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <span>🧩 Phân tích Bộ thủ &amp; Kết cấu</span>
                </h4>
                ${charInfo ? `
                  <div class="flex flex-wrap items-center gap-2">
                    <div class="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center gap-2">
                      <span class="text-xl font-chinese font-bold text-emerald-300">${charInfo.rad}</span>
                      <div class="text-xs leading-tight">
                        <div class="font-bold text-emerald-200">Bộ ${radInfo ? radInfo.name : charInfo.rad}</div>
                        ${radInfo ? `<div class="text-[11px] text-emerald-400/80">${radInfo.meaning}</div>` : ''}
                      </div>
                    </div>
                    <span class="px-2.5 py-1 rounded-xl bg-slate-800 text-slate-300 border border-slate-700 text-xs font-medium">
                      Kết cấu: <strong class="text-white">${charInfo.struct}</strong>
                    </span>
                  </div>
                  <div class="pt-1 space-y-1">
                    <p class="text-[11px] text-slate-400 font-semibold uppercase">Chiết tự thành phần:</p>
                    <ul class="space-y-1">
                      ${charInfo.parts.map(p => `
                        <li class="text-xs text-slate-200 flex items-center gap-2">
                          <span class="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0"></span>
                          <span>${p}</span>
                        </li>
                      `).join('')}
                    </ul>
                  </div>
                ` : `
                  <p class="text-xs text-slate-300 leading-relaxed">
                    Chữ <strong class="text-white font-chinese text-base">${ch}</strong>
                    ${ctxInfo.hanviet ? ` (Âm Hán Việt: <strong class="text-cyan-300">${ctxInfo.hanviet}</strong>)` : ''}.
                    ${ctxInfo.meaning ? `<br><span class="text-slate-400">${ctxInfo.meaning}</span>` : ''}
                  </p>
                  <p class="text-xs text-emerald-300/90 bg-emerald-950/30 border border-emerald-500/20 rounded-xl p-2.5">
                    💡 Các nét được tô <strong class="text-emerald-400">màu xanh lá</strong> ở khung bên cạnh chính là <strong>Bộ thủ gốc</strong> tạo nên ý nghĩa cốt lõi của chữ <strong>${ch}</strong>.
                  </p>
                `}
              </div>

              <!-- 2. Gợi ý cách ghi nhớ -->
              <div class="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30 space-y-1.5">
                <h4 class="text-xs font-bold uppercase tracking-wider text-amber-400">
                  💡 Gợi ý cách ghi nhớ nhanh
                </h4>
                <p class="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
                  ${charInfo ? charInfo.mnemonic : `Hãy quan sát phần bộ thủ tô màu xanh ở ô tập viết, liên kết với âm Hán Việt${ctxInfo.hanviet ? ' <b>' + ctxInfo.hanviet + '</b>' : ''} và tự viết lại 2–3 lần để ghi nhớ mặt chữ <b>${ch}</b> lâu nhất!`}
                </p>
              </div>

              <!-- 3. Quy tắc viết chuẩn -->
              <div class="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-1.5">
                <h4 class="text-xs font-bold uppercase tracking-wider text-cyan-400">
                  ✍️ Quy tắc bút thuận (Thứ tự nét)
                </h4>
                <p class="text-xs text-slate-300 leading-relaxed">
                  ${charInfo ? charInfo.strokeRule : 'Tuân thủ quy tắc bút thuận chuẩn: Ngang trước sổ sau, Phẩy trước mác sau, Từ trên xuống dưới, Từ trái sang phải, Ngoài trước trong sau (vào nhà trước, đóng cửa sau).'}
                </p>
              </div>

            </div>

          </div>
        </div>
      </div>
    `;
  }

  // --- KEYBOARD SHORTCUTS ---
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

    if (state.activeTab === 'flashcard') {
      if (e.code === 'Space') {
        e.preventDefault();
        window.flipFlashcard();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        window.nextFlashcard();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        window.prevFlashcard();
      }
    }
  });

  // --- INITIALIZE APPLICATION ---
  window.addEventListener('DOMContentLoaded', () => {
    render();
  });

})();
