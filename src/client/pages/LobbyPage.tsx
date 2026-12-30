import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Crown,
  Play,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { FanContentFooter } from '../components/FanContentFooter.tsx';
import {
  EDH_BUILTIN_DECK_META,
  GUNDAM_BUILTIN_DECK_META,
  LORCANA_BUILTIN_DECK_META,
  OP_BUILTIN_DECK_META,
} from '../lib/deckMeta.ts';
import type { AnyGameAction, AnySanitizedGameState } from '../lib/roomClient.ts';
import { MAGIC_FORMAT_LIST, getFormatConfig, type MagicFormatId } from '../../shared/games/edh/formats.ts';
import type { SavedDeck } from '../../shared/games/edh/types.ts';
import type { OpSavedDeck } from '../../shared/games/onepiece/types.ts';
import type { LorcanaSavedDeck } from '../../shared/games/lorcana/types.ts';
import type { GundamSavedDeck } from '../../shared/games/gundam/types.ts';
import type { ChatMessage, ClientMessage, RoomSnapshot } from '../../shared/platform/types.ts';

interface LobbyPageProps {
  snapshot: RoomSnapshot<AnySanitizedGameState> | null;
  playerId: string | null;
  connected: boolean;
  error: string | null;
  chat: ChatMessage[];
  onSend: (msg: ClientMessage<AnyGameAction>) => void;
  onLeave: () => void;
}

export function LobbyPage({
  snapshot,
  playerId,
  connected,
  error,
  chat,
  onSend,
  onLeave,
}: LobbyPageProps) {
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');
  const isOnePiece = snapshot?.gameType === 'onepiece';
  const isLorcana = snapshot?.gameType === 'lorcana';
  const isGundam = snapshot?.gameType === 'gundam';
  const edhStarters = EDH_BUILTIN_DECK_META.filter((d) => d.isStarter);
  const [botDeckId, setBotDeckId] = useState<string>(edhStarters[1]?.id ?? edhStarters[0].id);
  const [opBotDeckId, setOpBotDeckId] = useState<string>(
    OP_BUILTIN_DECK_META[1]?.id ?? OP_BUILTIN_DECK_META[0].id,
  );
  const [lorcanaBotDeckId, setLorcanaBotDeckId] = useState<string>(
    LORCANA_BUILTIN_DECK_META[1]?.id ?? LORCANA_BUILTIN_DECK_META[0].id,
  );
  // Full deck data loads lazily, only for this room's game.
  const [decks, setDecks] = useState<SavedDeck[]>([]);
  const [opDecks, setOpDecks] = useState<OpSavedDeck[]>([]);
  const [lorcanaDecks, setLorcanaDecks] = useState<LorcanaSavedDeck[]>([]);
  const [gundamBotDeckId, setGundamBotDeckId] = useState<string>(
    GUNDAM_BUILTIN_DECK_META[1]?.id ?? GUNDAM_BUILTIN_DECK_META[0].id,
  );
  const [gundamDecks, setGundamDecks] = useState<GundamSavedDeck[]>([]);
  const gameType = snapshot?.gameType;
  useEffect(() => {
    let cancelled = false;
    if (gameType === 'onepiece') {
      void import('../lib/opDeckStorage.ts').then((m) => {
        if (!cancelled) setOpDecks(m.listAllOpDecks());
      });
    } else if (gameType === 'lorcana') {
      void import('../lib/lorcanaDeckStorage.ts').then((m) => {
        if (!cancelled) setLorcanaDecks(m.listAllLorcanaDecks());
      });
    } else if (gameType === 'gundam') {
      void import('../lib/gundamDeckStorage.ts').then((m) => {
        if (!cancelled) setGundamDecks(m.listAllGundamDecks());
      });
    } else if (gameType === 'edh') {
      void import('../lib/edhDeckStorage.ts').then((m) => {
        if (!cancelled) setDecks(m.listAllDecks());
      });
    }
    return () => {
      cancelled = true;
    };
  }, [gameType]);

  const me = snapshot?.seats.find((s) => s.playerId === playerId);
  const isHost = Boolean(me?.isHost);
  const roomFormat = getFormatConfig(snapshot?.formatId);

  const handleSelectLorcanaDeck = async (deck: LorcanaSavedDeck) => {
    const { enrichLorcanaDeckWithImages, hydrateLorcanaDeckFromCache } =
      await import('../lib/lorcanaClient.ts');
    const cached = hydrateLorcanaDeckFromCache(deck);
    const enriched = await Promise.race([
      enrichLorcanaDeckWithImages(cached),
      new Promise<LorcanaSavedDeck>((resolve) =>
        window.setTimeout(() => resolve(cached), 2500),
      ),
    ]).catch(() => cached);
    const inks = Array.from(new Set(Object.values(enriched.definitions).map((d) => d.ink)));
    onSend({
      type: 'select_deck',
      deck: {
        id: enriched.id,
        name: enriched.name,
        commanderName: inks.join(' / '),
        colors: inks,
        serialized: enriched,
      },
    });
  };

  const handleSelectGundamDeck = async (deck: GundamSavedDeck) => {
    const { hydrateGundamDeckFromCache } = await import('../lib/gundamClient.ts');
    const hydrated = hydrateGundamDeckFromCache(deck);
    onSend({
      type: 'select_deck',
      deck: {
        id: hydrated.id,
        name: hydrated.name,
        commanderName: hydrated.colors.join(' / '),
        colors: hydrated.colors,
        serialized: hydrated,
      },
    });
  };

  const handleSelectOpDeck = (deck: OpSavedDeck) => {
    const leader = deck.definitions[deck.leaderCode];
    onSend({
      type: 'select_deck',
      deck: {
        id: deck.id,
        name: deck.name,
        commanderName: leader?.name ?? 'Líder',
        colors: leader?.colors ?? [],
        serialized: deck,
      },
    });
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSelectDeck = async (deck: SavedDeck) => {
    const { enrichDeckWithScryfallImages } = await import('../lib/scryfallClient.ts');
    const hydrated = await enrichDeckWithScryfallImages(deck);
    const cmd = hydrated.definitions[hydrated.commanderId];
    onSend({
      type: 'select_deck',
      deck: {
        id: hydrated.id,
        name: hydrated.name,
        commanderName: cmd?.name ?? 'Comandante',
        colors: cmd?.colorIdentity ?? [],
        serialized: hydrated,
      },
    });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSend({ type: 'chat_send', text: chatText });
    setChatText('');
  };

  return (
    <div className="mesa-felt flex min-h-screen flex-col">
      <header className="border-b border-slate-800/70 bg-slate-950/60 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLeave}
              aria-label="Voltar ao início"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-amber-400/50"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="flex items-center gap-2 text-lg font-bold text-slate-100">
                Sala <span className="font-mono text-amber-400">{snapshot?.roomId ?? '...'}</span>
              </h1>
              <p className="text-xs text-slate-400" aria-live="polite">
                {connected ? 'Conectado via WebSocket' : 'Reconectando...'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4 text-amber-400" />}
            {copied ? 'Link copiado!' : 'Copiar convite'}
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Seats */}
          <div className="mesa-panel space-y-3 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Assentos ({snapshot?.seats.length ?? 0}/{snapshot?.maxPlayers ?? 4})
              </h2>
              {isHost && (snapshot?.seats.length ?? 0) < (snapshot?.maxPlayers ?? 4) && (
                <div className="flex items-center gap-2">
                  {isOnePiece ? (
                    <>
                      <select
                        value={opBotDeckId}
                        onChange={(e) => setOpBotDeckId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                      >
                        {OP_BUILTIN_DECK_META.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onSend({ type: 'add_bot', deckId: opBotDeckId })}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30"
                      >
                        <Bot className="h-3.5 w-3.5" />
                        + Bot
                      </button>
                    </>
                  ) : isGundam ? (
                    <>
                      <select
                        value={gundamBotDeckId}
                        onChange={(e) => setGundamBotDeckId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                      >
                        {GUNDAM_BUILTIN_DECK_META.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onSend({ type: 'add_bot', deckId: gundamBotDeckId })}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30"
                      >
                        <Bot className="h-3.5 w-3.5" />
                        + Bot
                      </button>
                    </>
                  ) : isLorcana ? (
                    <>
                      <select
                        value={lorcanaBotDeckId}
                        onChange={(e) => setLorcanaBotDeckId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                      >
                        {LORCANA_BUILTIN_DECK_META.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onSend({ type: 'add_bot', deckId: lorcanaBotDeckId })}
                        className="inline-flex items-center gap-1 rounded-lg bg-purple-500/20 px-2.5 py-1 text-xs font-semibold text-purple-200 ring-1 ring-purple-400/40 hover:bg-purple-500/30"
                      >
                        <Bot className="h-3.5 w-3.5" />
                        + Bot
                      </button>
                    </>
                  ) : (
                    <>
                      <select
                        value={botDeckId}
                        onChange={(e) => setBotDeckId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                      >
                        {edhStarters.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onSend({ type: 'add_bot', deckId: botDeckId })}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30"
                      >
                        <Bot className="h-3.5 w-3.5" />
                        + Bot
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {(snapshot?.seats ?? []).map((seat) => (
                <div
                  key={seat.playerId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                        seat.isBot
                          ? 'bg-sky-500/15 text-sky-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {seat.isBot ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                    </div>
                    <div>
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
                        {seat.name}
                        {seat.isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                        {seat.playerId === playerId && (
                          <span className="text-[10px] font-normal text-amber-300">(você)</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400">{seat.deckName ?? 'Deck padrão'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        seat.ready
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {seat.ready ? 'Pronto' : 'Aguardando'}
                    </span>
                    {isHost && seat.isBot && (
                      <button
                        type="button"
                        onClick={() => onSend({ type: 'remove_bot', botPlayerId: seat.playerId })}
                        className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                        title="Remover bot"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* My Deck & Settings */}
          <div className="mesa-panel space-y-4 rounded-2xl p-5">
            {isOnePiece ? (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200">
                One Piece Card Game · Duelo 1×1 (Líder + 50 cartas · 10 DON!!)
              </div>
            ) : isGundam ? (
              <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200">
                Gundam Card Game · Duelo 1×1 (50 cartas · 6 Shields + EX Base)
              </div>
            ) : isLorcana ? (
              <div className="rounded-xl border border-purple-500/35 bg-purple-500/10 px-3 py-2 text-xs font-semibold text-purple-200">
                Disney Lorcana · Corrida até 20 Lore (60 cartas · até 2 tintas)
              </div>
            ) : (
              <div>
                <label
                  htmlFor="lobby-format-select"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
                >
                  Formato da sala
                </label>
                {isHost && snapshot?.status === 'lobby' ? (
                  <select
                    id="lobby-format-select"
                    value={roomFormat.id}
                    onChange={(e) =>
                      onSend({ type: 'set_format', formatId: e.target.value as MagicFormatId })
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {MAGIC_FORMAT_LIST.map((fmt) => (
                      <option key={fmt.id} value={fmt.id}>
                        {fmt.label} ({fmt.startingLife} vida · {fmt.defaultPlayers === 2 ? '1×1' : `${fmt.minPlayers} a ${fmt.maxPlayers} jogadores`})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs font-semibold text-amber-300">
                    {roomFormat.label} · {roomFormat.startingLife} vida
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Seu Deck
              </label>
              {isOnePiece ? (
                <select
                  value={me?.deckId ?? opDecks[0]?.id ?? ''}
                  onChange={(e) => {
                    const chosen = opDecks.find((d) => d.id === e.target.value);
                    if (chosen) handleSelectOpDeck(chosen);
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-rose-400 focus:outline-none"
                >
                  {opDecks.map((d) => {
                    const leader = d.definitions[d.leaderCode];
                    return (
                      <option key={d.id} value={d.id}>
                        {d.name} ({leader?.colors.join('/') ?? 'OP'} · Vida {leader?.life ?? 5})
                      </option>
                    );
                  })}
                </select>
              ) : isGundam ? (
                <select
                  value={me?.deckId ?? gundamDecks[0]?.id ?? ''}
                  onChange={(e) => {
                    const chosen = gundamDecks.find((d) => d.id === e.target.value);
                    if (chosen) void handleSelectGundamDeck(chosen);
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                >
                  {gundamDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.colors.join('/')})
                    </option>
                  ))}
                </select>
              ) : isLorcana ? (
                <select
                  value={me?.deckId ?? lorcanaDecks[0]?.id ?? ''}
                  onChange={(e) => {
                    const chosen = lorcanaDecks.find((d) => d.id === e.target.value);
                    if (chosen) void handleSelectLorcanaDeck(chosen);
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-purple-400 focus:outline-none"
                >
                  {lorcanaDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  <select
                    value={me?.deckId ?? decks[0]?.id ?? ''}
                    onChange={(e) => {
                      const chosen = decks.find((d) => d.id === e.target.value);
                      if (chosen) void handleSelectDeck(chosen);
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {decks.map((d) => {
                      const df = getFormatConfig(d.formatId);
                      const compat = roomFormat.id === 'casual' || df.id === roomFormat.id;
                      return (
                        <option key={d.id} value={d.id}>
                          {compat ? '✓ ' : '⚠ '}
                          {d.name} ({df.shortLabel})
                        </option>
                      );
                    })}
                  </select>
                  {(() => {
                    const currentDeck = decks.find((d) => d.id === (me?.deckId ?? decks[0]?.id));
                    if (!currentDeck || roomFormat.id === 'casual') return null;
                    const df = getFormatConfig(currentDeck.formatId);
                    if (df.id === roomFormat.id) return null;
                    return (
                      <p className="mt-1 text-[11px] text-amber-300">
                        Deck salvo como {df.label} (sala em {roomFormat.label}).
                      </p>
                    );
                  })()}
                </>
              )}
            </div>

            {isHost && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Velocidade dos Bots</span>
                  <span className="font-mono text-amber-300">
                    {((snapshot?.botDelayMs ?? 1200) / 1000).toFixed(1)}s por ação
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {[800, 1500, 2500].map((ms) => (
                    <button
                      key={ms}
                      type="button"
                      onClick={() => onSend({ type: 'set_bot_delay', botDelayMs: ms })}
                      className={`flex-1 rounded-lg py-1 text-[11px] font-semibold transition ${
                        snapshot?.botDelayMs === ms
                          ? 'bg-amber-500 text-slate-950'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/50'
                      }`}
                    >
                      {(ms / 1000).toFixed(1)}s
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={500}
                  max={3000}
                  step={100}
                  value={snapshot?.botDelayMs ?? 1200}
                  onChange={(e) =>
                    onSend({ type: 'set_bot_delay', botDelayMs: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              {!isHost && (
                <button
                  type="button"
                  onClick={() => onSend({ type: 'toggle_ready' })}
                  className="flex-1 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  {me?.ready ? 'Cancelar Pronto' : 'Estou Pronto'}
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onSend({ type: 'start_game' })}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <Play className="h-4 w-4" />
                  {isOnePiece
                    ? 'Iniciar Partida One Piece'
                    : isLorcana
                      ? 'Iniciar Partida Lorcana'
                      : isGundam
                        ? 'Iniciar Partida Gundam'
                        : 'Iniciar Partida EDH'}
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Lobby Chat */}
        <section className="mesa-panel flex h-[460px] flex-col rounded-2xl p-4">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-300">Chat da Sala</h2>
          <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
            {chat.length === 0 ? (
              <p className="text-slate-500">Nenhuma mensagem ainda. Chame a galera!</p>
            ) : (
              chat.map((m) => (
                <div key={m.id} className="rounded-lg bg-slate-950/60 px-3 py-2">
                  <span className="font-semibold text-amber-300">{m.senderName}: </span>
                  <span className="text-slate-200">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Escreva uma mensagem..."
              maxLength={240}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400"
              aria-label="Enviar"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      </main>

      <FanContentFooter compact game={snapshot?.gameType ?? 'edh'} />
    </div>
  );
}
