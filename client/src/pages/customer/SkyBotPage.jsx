import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import mascot from '../../assets/branding/skybot.png';
import { Send, MapPin, FileText, Shield, CreditCard, Compass, ArrowLeft } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';


const QUICK_TOPICS = [
  { label: 'Popular Destinations', icon: MapPin },
  { label: 'Visa Requirements', icon: FileText },
  { label: 'Travel Insurance', icon: Shield },
  { label: 'Payment Options', icon: CreditCard },
  { label: 'Custom Tour', icon: Compass },
];

const STARTER_PROMPTS = [
  'I want a beach vacation in 5 days under ₱20k',
  'What documents do I need for Japan?',
  'How do installment payments work?',
];


export default function SkyBotPage() {
  const [messages, setMessages] = useState([
    { from: 'bot', text: "Hi! I'm SkyBot 👋 I can help you plan your next adventure. What are you looking for today?" },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, typing]);

  const sendMessage = async (text) => {
    if (!text.trim() || typing) return;

    setMessages((prev) => [...prev, { from: 'user', text }]);
    setInput('');
    setTyping(true);

    try {
      const { reply } = await apiRequest('/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });
      setMessages((prev) => [...prev, { from: 'bot', text: reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { from: 'bot', text: "Sorry, I'm having trouble connecting right now — please try again in a moment." },
      ]);
    } finally {
      setTyping(false);
    }
  };

  return (
    <div className="chat-page bg-cloud-50 flex">

      <aside className="hidden md:flex w-64 bg-navy-main flex-col p-4">

        <Link to="/" className="flex items-center gap-2 text-cyan-light hover:text-white text-sm mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to Explore
        </Link>

        <h2 className="text-lg font-semibold text-white mb-3">Quick topics</h2>

        <div className="space-y-1">
          {QUICK_TOPICS.map(({ label, icon: Icon }) => (
            <button
              key={label}
              onClick={() => sendMessage(label)}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-cyan-pale hover:bg-navy-deep hover:text-white text-left transition-colors"
            >
              <Icon className="w-4 h-4 text-cyan-light" />
              {label}
            </button>
          ))}
        </div>

      </aside>

      <div className="chat-column flex-1 flex flex-col min-w-0">
        <header className="chat-heading">
          <img src={mascot} alt="" className="bot-avatar" />
          <h1>SkyBot</h1>
          <span>Travel assistant</span>
        </header>

        <div role="log" aria-label="SkyBot conversation" ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-8 space-y-4">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.from === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`conversation-message px-4 py-3 rounded-2xl ${
                  msg.from === 'user'
                    ? 'bg-sky-primary text-white rounded-br-sm'
                    : 'bg-white border border-cloud-200 text-navy-main rounded-bl-sm'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {typing && (
            <div className="flex justify-start" role="status">
              <span className="sr-only">SkyBot is typing</span>
              <div className="bg-white border border-cyan-pale px-4 py-3 rounded-2xl rounded-bl-sm flex gap-1 shadow-soft">
                <span className="w-1.5 h-1.5 rounded-full bg-ink-muted animate-bounce [animation-delay:-0.3s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-ink-muted animate-bounce [animation-delay:-0.15s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-ink-muted animate-bounce" />
              </div>
            </div>
          )}

          {messages.length === 1 && (
            <div className="starter-questions space-y-2">
              <p className="text-xs text-ink-muted text-center">Try asking</p>
              {STARTER_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => sendMessage(p)}
                  className="block w-full text-left px-4 py-2.5 rounded-xl bg-white border border-cyan-pale text-sm text-ink-secondary hover:border-sky-primary hover:text-navy-main transition-colors shadow-soft"
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); sendMessage(input); }}
          className="p-4 border-t border-cyan-pale bg-white"
        >
          <div className="relative">
            <input
              aria-label="Message to SkyBot" value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask SkyBot about your trip…"
              disabled={typing}
              className="w-full pl-4 pr-12 py-3 rounded-full bg-cloud-50 border border-cyan-pale text-navy-main placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary text-sm disabled:opacity-60"
            />
            <button
              aria-label="Send message" type="submit"
              disabled={typing}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-sky-primary hover:bg-sky-deep text-white transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}