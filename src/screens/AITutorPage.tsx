import { useState, useCallback, useEffect } from 'react';
import { Bot, ChevronRight, RotateCcw } from 'lucide-react';
import ChatContainer from '../components/ai-tutor/ChatContainer';
import ChatInput from '../components/ai-tutor/ChatInput';
import ContextPanel from '../components/ai-tutor/ContextPanel';
import { useChatStore, WELCOME_MESSAGE_ID } from '../stores/useChatStore';
import { useAuthStore } from '../stores/useAuthStore';
import { askStudentTutor, getStudent } from '../lib/tauri/commands';
import { speak, stopSpeaking } from '../lib/tts/marthaVoice';

/** How many earlier messages are sent with each question. Small models slow down on long histories. */
const HISTORY_LIMIT = 8;

export default function AITutorPage() {
  const { messages, isTyping, addMessage, setTyping, currentSubject, currentTopic, setContext, clearMessages } =
    useChatStore();
  const user = useAuthStore((s) => s.user);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [level, setLevel] = useState('');
  const [readAloud, setReadAloud] = useState(false);

  const isStudent = user?.role === 'student';

  // A student's class is known; a teacher picks one (or leaves it open).
  useEffect(() => {
    if (!user?.student_id) return;
    let cancelled = false;
    getStudent(user.student_id)
      .then((s) => { if (!cancelled) setLevel(s.class_level); })
      .catch(() => { /* leave the level unset */ });
    return () => { cancelled = true; };
  }, [user?.student_id]);

  // Never leave Martha talking after the page is closed or read-aloud is switched off.
  useEffect(() => {
    if (!readAloud) void stopSpeaking();
    return () => { void stopSpeaking(); };
  }, [readAloud]);

  const handleSend = useCallback(
    async (content: string) => {
      const earlier = useChatStore
        .getState()
        .messages.filter((m) => m.id !== WELCOME_MESSAGE_ID)
        .slice(-HISTORY_LIMIT)
        .map((m): [string, string] => [m.role, m.content]);

      addMessage('user', content);
      setTyping(true);
      try {
        const reply = await askStudentTutor({
          messages: [...earlier, ['user', content]],
          subject: currentSubject || 'General',
          topic: currentTopic || 'General questions',
          classLevel: level || 'any class level',
        });
        addMessage('assistant', reply);
        if (readAloud) void speak(reply.replace(/[*#_`]/g, ''));
      } catch (err) {
        const detail = typeof err === 'string' ? err : err instanceof Error ? err.message : '';
        addMessage(
          'assistant',
          `Sorry, I couldn't answer just now.${detail ? `\n\n${detail}` : ''}\n\nPlease try again in a moment.`
        );
      } finally {
        setTyping(false);
      }
    },
    [addMessage, setTyping, currentSubject, currentTopic, level, readAloud]
  );

  const handleTopicSelect = useCallback(
    (topic: string) => {
      setContext(currentSubject, topic);
      void handleSend(`Can you help me understand ${topic}?`);
      setDrawerOpen(false);
    },
    [handleSend, setContext, currentSubject]
  );

  const handleSubjectChange = useCallback(
    (subject: string) => {
      setContext(subject || null, null);
    },
    [setContext]
  );

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center justify-between bg-white px-4 py-3 border-b border-gray-200 rounded-t-xl shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Ask Martha</h1>
            <p className="text-xs text-text-muted">Your AI tutor, always ready to help</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={clearMessages}
            disabled={isTyping || messages.length <= 1}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-text-secondary rounded-lg hover:bg-bg-secondary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-4 h-4" />
            New chat
          </button>

          {/* Mobile drawer toggle */}
          <button
            onClick={() => setDrawerOpen(!drawerOpen)}
            className="md:hidden flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-primary bg-primary/10 rounded-lg"
          >
            Options
            <ChevronRight
              className={`w-4 h-4 transition-transform duration-200 ${drawerOpen ? 'rotate-90' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* Chat area */}
        <div className="flex flex-col flex-1 md:w-[70%]">
          <ChatContainer messages={messages} isTyping={isTyping} />
          <ChatInput onSend={handleSend} disabled={isTyping} />
        </div>

        {/* Context panel - desktop */}
        <div className="hidden md:block w-[30%] border-l border-gray-200">
          <ContextPanel
            onTopicSelect={handleTopicSelect}
            currentSubject={currentSubject}
            onSubjectChange={handleSubjectChange}
            currentLevel={level}
            onLevelChange={setLevel}
            lockLevel={isStudent}
            readAloud={readAloud}
            onReadAloudChange={setReadAloud}
            quizPath={isStudent ? '/student/quizzes' : '/assess'}
          />
        </div>

        {/* Context panel - mobile drawer */}
        {drawerOpen && (
          <>
            <div
              className="md:hidden fixed inset-0 bg-black/30 z-40"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="md:hidden fixed right-0 top-0 bottom-0 w-[80%] max-w-sm z-50 shadow-xl">
              <ContextPanel
                onTopicSelect={handleTopicSelect}
                currentSubject={currentSubject}
                onSubjectChange={handleSubjectChange}
                currentLevel={level}
                onLevelChange={setLevel}
                lockLevel={isStudent}
                readAloud={readAloud}
                onReadAloudChange={setReadAloud}
                quizPath={isStudent ? '/student/quizzes' : '/assess'}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
