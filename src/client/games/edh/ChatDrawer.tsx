import { useState } from 'react';
import { MessageSquare, ScrollText, Send, X } from 'lucide-react';
import type { GameLogEntry } from '../../../shared/games/edh/types.ts';
import type { ChatMessage } from '../../../shared/platform/types.ts';

const REACTION_EMOJIS = ['🔥', 'GG', '😮', '💀', '👏', '🛡️'];

export function ChatDrawer({
  open,
  onClose,
  chat,
  log,
  onSendChat,
  onSendReaction,
}: {
  open: boolean;
  onClose: () => void;
  chat: ChatMessage[];
  log: GameLogEntry[];
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
}) {
  const [tab, setTab] = useState<'log' | 'chat'>('log');
  const [draft, setDraft] = useState('');

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendChat(draft);
    setDraft('');
  };

  const kindColor: Record<GameLogEntry['kind'], string> = {
    info: 'text-slate-300',
    action: 'text-slate-200',
    combat: 'text-rose-300',
    commander: 'text-amber-300',
    warning: 'text-yellow-300',
    system: 'text-sky-300',
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-slate-700 bg-slate-950/95 shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              tab === 'log' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" /> Log
          </button>
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              tab === 'chat' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" /> Chat ({chat.length})
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Quick reactions */}
      <div className="flex items-center justify-between gap-1 border-b border-slate-800/80 px-3 py-2">
        {REACTION_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSendReaction(emoji)}
            className="flex-1 rounded-lg bg-slate-900 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            {emoji}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
        {tab === 'log' ? (
          [...log].reverse().map((entry) => (
            <div
              key={entry.id}
              className="rounded-lg border border-slate-800/80 bg-slate-900/70 px-2.5 py-1.5"
            >
              <span className={kindColor[entry.kind]}>{entry.text}</span>
            </div>
          ))
        ) : chat.length === 0 ? (
          <p className="py-6 text-center text-slate-500">Nenhuma mensagem ainda.</p>
        ) : (
          chat.map((m) => (
            <div key={m.id} className="rounded-lg bg-slate-900/80 px-3 py-2">
              <span className="font-semibold text-amber-300">{m.senderName}: </span>
              <span className="text-slate-200">{m.text}</span>
            </div>
          ))
        )}
      </div>

      <form onSubmit={submit} className="flex gap-2 border-t border-slate-800 p-3">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Enviar mensagem..."
          className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
