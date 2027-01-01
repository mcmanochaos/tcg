import { useEffect, useState } from 'react';
import {
  Bot,
  BookOpen,
  LogIn,
  PlusCircle,
  Shield,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { FanContentFooter } from '../components/FanContentFooter.tsx';
import { preloadGame } from '../games/registry.ts';
import { GameTutorialButton } from '../components/GameTutorial.tsx';
import { isGuidedTutorialDone } from '../tutorial/guided.ts';
import { listEdhDeckMeta, listGundamDeckMeta, listLorcanaDeckMeta, listOpDeckMeta } from '../lib/deckMeta.ts';
import {
  DEFAULT_FORMAT_ID,
  MAGIC_FORMAT_LIST,
  getFormatConfig,
  type MagicFormatId,
} from '../../shared/games/edh/formats.ts';
import type { GameType } from '../../shared/platform/types.ts';
import { GAME_VISUAL_THEMES, deckShowcaseArt } from '../lib/visualThemes.ts';

const GAME_ORDER: GameType[] = ['edh', 'onepiece', 'gundam', 'lorcana'];

const GAME_HOME_COPY: Record<
  GameType,
  {
    subtitle: string;
    badge: string;
    badgeClass: string;
    titleLead: string;
    titleAccent: string;
    accentClass: string;
    description: string;
    features: [string, string, string];
    deckCardText: string;
    documentTitle: string;
  }
> = {
  edh: {
    subtitle: 'Magic: The Gathering • EDH / Commander',
    badge: 'Plataforma aberta multi-TCG • Foco MVP em Commander',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    titleLead: 'Sua mesa de ',
    titleAccent: 'EDH',
    accentClass: 'text-amber-400',
    description:
      'Jogue partidas online de 2 a 4 jogadores com amigos, teste sua lista no modo Solo (Goldfish) ou enfrente bots inteligentes com decks pré-prontos de 100 cartas — com imagens WebP da Scryfall e controle assistido para qualquer carta importada.',
    features: ['2–4 jogadores online', 'Bots com avaliação de ameaça', 'Taxa & dano de comandante (21)'],
    deckCardText:
      'Importe listas do Moxfield, Archidekt ou MTGA. Validamos 100 cartas, singleton e identidade de cor automaticamente.',
    documentTitle: 'MesaTCG — Magic: The Gathering EDH (Commander)',
  },
  onepiece: {
    subtitle: 'One Piece Card Game • 1×1',
    badge: 'Líder, DON!! e vida — decks reais do meta OP-18',
    badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    titleLead: 'Sua mesa de ',
    titleAccent: 'One Piece',
    accentClass: 'text-rose-400',
    description:
      'Jogue com os 5 decks do meta OP-18 (listas de torneio de dezembro de 2026) ou importe o seu: gerencie os DON!! e derrube a vida do Líder adversário a zero — online 1×1, no Goldfish ou contra o bot, com imagens e dados via optcgapi.com.',
    features: ['1×1 online', 'Bot que bloqueia e usa Counter', 'Trigger de vida resolvido na mesa'],
    deckCardText:
      'Importe seu deck de One Piece e validamos 50 cartas, cores do Líder, máximo de 4 cópias e a banlist vigente antes de jogar.',
    documentTitle: 'MesaTCG — One Piece Card Game 1×1',
  },
  gundam: {
    subtitle: 'Gundam Card Game • 1×1',
    badge: 'Level × custo, Shields e Burst — decks reais do meta GD06',
    badgeClass: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    titleLead: 'Sua mesa de ',
    titleAccent: 'Gundam',
    accentClass: 'text-sky-400',
    description:
      'Comande mobile suits e pilotos: derrube a Base, quebre os 6 Shields e acerte o golpe final — online 1×1, no Goldfish ou contra o bot, com os 5 decks do meta GD06 (listas de torneio) e dados via gcg-api.',
    features: ['1×1 online', 'Bot que bloqueia e usa Action', 'Burst de Shield resolvido na mesa'],
    deckCardText:
      'Importe seu deck de Gundam e validamos 50 cartas, 1–2 cores, máximo de 4 cópias e banlist antes de jogar.',
    documentTitle: 'MesaTCG — Gundam Card Game 1×1',
  },
  lorcana: {
    subtitle: 'Disney Lorcana • 1×1',
    badge: 'Inkwell, quest e lore — decks reais do meta Core',
    badgeClass: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
    titleLead: 'Sua mesa de ',
    titleAccent: 'Lorcana',
    accentClass: 'text-purple-400',
    description:
      'Jogue com os 5 decks do meta Core Constructed (listas de torneio de novembro/dezembro de 2026) ou importe o seu: coloque tinta no Inkwell, faça quest e challenge até chegar a 20 de lore — online 1×1, no Goldfish ou contra o bot, com imagens via Lorcast.',
    features: ['1×1 online', 'Bot que canta, desafia e faz quest', 'Keywords assistidas: Evasive, Ward, Shift…'],
    deckCardText:
      'Importe seu deck de Lorcana e validamos 60+ cartas, até 2 tintas, máximo de 4 cópias e a banlist vigente antes de jogar.',
    documentTitle: 'MesaTCG — Disney Lorcana 1×1',
  },
};

interface HomePageProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  onNavigate: (path: string) => void;
  onStartLocal: (mode: 'goldfish' | 'bots', deckId: string, formatId?: MagicFormatId) => void;
  onStartLocalOp: (mode: 'goldfish' | 'bots', deckId: string) => void;
  onStartLocalLorcana: (mode: 'goldfish' | 'bots', deckId: string) => void;
  onStartLocalGundam: (mode: 'goldfish' | 'bots', deckId: string) => void;
  /** Guided "Aprender a jogar" match for the given game. */
  onStartTutorial: (game: GameType) => void;
}

/**
 * "Aprender a jogar": guided match against the bot (the star), with the
 * text rules as a secondary reference link underneath.
 */
function GuidedTutorialButtons({
  game,
  onStartTutorial,
  accentClassName,
}: {
  game: GameType;
  onStartTutorial: (game: GameType) => void;
  accentClassName: string;
}) {
  const done = isGuidedTutorialDone(game);
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => onStartTutorial(game)}
        className={`w-full rounded-xl border px-3 py-2.5 text-sm font-bold transition ${accentClassName}`}
      >
        🎓 Aprender a jogar — partida guiada{done ? ' ✓' : ''}
      </button>
      <GameTutorialButton
        game={game}
        label="Regras em texto (referência)"
        className="w-full rounded-lg px-3 py-1 text-xs font-medium text-slate-400 transition hover:text-slate-200"
      />
    </div>
  );
}

export function HomePage({
  playerName,
  onPlayerNameChange,
  onNavigate,
  onStartLocal,
  onStartLocalOp,
  onStartLocalLorcana,
  onStartLocalGundam,
  onStartTutorial,
}: HomePageProps) {
  const [joinCode, setJoinCode] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedGame, setSelectedGame] = useState<GameType>('edh');
  const gameCopy = GAME_HOME_COPY[selectedGame];

  // Tab title follows the selected game on the home screen too.
  useEffect(() => {
    document.title = gameCopy.documentTitle;
  }, [gameCopy.documentTitle]);
  const opDecks = listOpDeckMeta();
  const [selectedOpDeckId, setSelectedOpDeckId] = useState<string>(opDecks[0]?.id ?? 'op-meta-buggy');
  const gundamDecks = listGundamDeckMeta();
  const [selectedGundamDeckId, setSelectedGundamDeckId] = useState<string>(
    gundamDecks[0]?.id ?? 'gundam-meta-mobile-fighter',
  );
  const lorcanaDecks = listLorcanaDeckMeta();
  const [selectedLorcanaDeckId, setSelectedLorcanaDeckId] = useState<string>(
    lorcanaDecks[0]?.id ?? 'lorcana-meta-emerald-steel-evasive',
  );
  const decks = listEdhDeckMeta();
  const [selectedFormatId, setSelectedFormatId] = useState<MagicFormatId>(DEFAULT_FORMAT_ID);
  const [selectedDeckId, setSelectedDeckId] = useState<string>(decks[0]?.id ?? 'starter-krenko');
  const selectedFormat = getFormatConfig(selectedFormatId);
  const selectedDeck = decks.find((d) => d.id === selectedDeckId) ?? decks[0];
  const isDeckCompatible =
    selectedFormat.id === 'casual' ||
    (selectedDeck?.formatId ?? 'commander') === selectedFormat.id;
  const [lastRoomId] = useState<string | null>(() => {
    try {
      const prefix = 'mesatcg:session:';
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(prefix)) {
          const code = key.slice(prefix.length).trim().toUpperCase();
          if (/^[A-Z0-9]{4,12}$/.test(code)) return code;
        }
      }
    } catch {
      // Ignore storage access errors
    }
    return null;
  });

  const handleCreateRoom = async () => {
    setError(null);
    setCreatingRoom(true);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          selectedGame === 'onepiece'
            ? { gameType: 'onepiece', maxPlayers: 2 }
            : selectedGame === 'lorcana'
              ? { gameType: 'lorcana', maxPlayers: 2 }
              : selectedGame === 'gundam'
                ? { gameType: 'gundam', maxPlayers: 2 }
              : {
                  gameType: 'edh',
                  formatId: selectedFormatId,
                  maxPlayers: selectedFormat.defaultPlayers,
                },
        ),
      });
      if (!res.ok) {
        throw new Error('Servidor multiplayer indisponível neste ambiente. Use "Jogar vs Bots" ou rode wrangler dev.');
      }
      const data = (await res.json()) as { roomId: string };
      onNavigate(`/room/${data.roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a sala.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    if (!cleaned) {
      setError('Digite o código da sala para entrar.');
      return;
    }
    setError(null);
    onNavigate(`/room/${cleaned}`);
  };

  return (
    <div className="mesa-felt flex min-h-screen flex-col">
      <header className="border-b border-slate-800/70 bg-slate-950/60 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shadow">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-100">
                Mesa<span className="text-amber-400">TCG</span>
              </h1>
              <p className="text-[11px] text-slate-400">{gameCopy.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/decks')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
          >
            <BookOpen className="h-4 w-4 text-amber-400" />
            Meus Decks
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-6">
        {/* Collage hero: the four universes side by side */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-700/60 shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
          <div className="mesa-home-hero grid h-56 grid-cols-4 sm:h-72">
            {GAME_ORDER.map((game) => (
              <button
                key={game}
                type="button"
                onClick={() => { setSelectedGame(game); preloadGame(game); }}
                className="game-panel relative overflow-hidden text-left"
                data-active={selectedGame === game}
                aria-label={`Jogar ${GAME_VISUAL_THEMES[game].label}`}
              >
                <img
                  src={GAME_VISUAL_THEMES[game].heroArt}
                  alt=""
                  className="absolute inset-0 h-full w-full scale-[1.7] object-cover object-[50%_16%]"
                  loading="lazy"
                  draggable={false}
                />
                <span className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/25" />
                <span className={`absolute bottom-2 left-2 text-[11px] font-black tracking-wide uppercase sm:text-sm ${GAME_VISUAL_THEMES[game].accentClass}`}>
                  {GAME_VISUAL_THEMES[game].label}
                </span>
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <h2 className="text-4xl font-black tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.9)] sm:text-6xl">
              Mesa<span className="text-amber-400">TCG</span>
            </h2>
            <p className="mt-1 text-xs font-semibold text-slate-100 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] sm:text-sm">
              Magic, One Piece, Gundam e Lorcana na mesma mesa
            </p>
          </div>
          <div className="pointer-events-none absolute right-3 bottom-3 hidden gap-1 sm:flex" aria-hidden="true">
            {GAME_ORDER.map((game, i) => (
              <img
                key={game}
                src={GAME_VISUAL_THEMES[game].heroCard}
                alt=""
                loading="lazy"
                draggable={false}
                className="card-gloss w-14 rounded-md border border-white/50 shadow-[0_10px_24px_rgba(0,0,0,0.65)] transition-transform hover:-translate-y-2"
                style={{ transform: `rotate(${(i - 1.5) * 7}deg)` }}
              />
            ))}
          </div>
        </section>

        {/* Hero */}
        <section className="grid gap-8 lg:grid-cols-[1.25fr_0.9fr] lg:items-center">
          <div className="space-y-4">
            <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${gameCopy.badgeClass}`}>
              <Sparkles className="h-3.5 w-3.5" />
              {gameCopy.badge}
            </div>
            <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
              {gameCopy.titleLead}
              <span className={gameCopy.accentClass}>{gameCopy.titleAccent}</span> rápida, escura e
              sem travar.
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {gameCopy.description}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-amber-400/80" /> {gameCopy.features[0]}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Bot className="h-4 w-4 text-sky-400/80" /> {gameCopy.features[1]}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Swords className="h-4 w-4 text-rose-400/80" /> {gameCopy.features[2]}
              </span>
            </div>
          </div>

          {/* Quick Player Config */}
          <div className="mesa-panel space-y-4 rounded-2xl p-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Seu nome na mesa
              </label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => onPlayerNameChange(e.target.value)}
                maxLength={24}
                placeholder="Ex: Márcio"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Jogo
              </span>
              <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 p-1">
                <button
                  type="button"
                  onClick={() => { setSelectedGame('edh'); preloadGame('edh'); }}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold transition ${
                    selectedGame === 'edh'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Magic
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedGame('onepiece'); preloadGame('onepiece'); }}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold transition ${
                    selectedGame === 'onepiece'
                      ? 'bg-rose-500 text-white shadow'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  One Piece
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedGame('gundam'); preloadGame('gundam'); }}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold transition ${
                    selectedGame === 'gundam'
                      ? 'bg-sky-500 text-white shadow'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Gundam
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedGame('lorcana'); preloadGame('lorcana'); }}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold transition ${
                    selectedGame === 'lorcana'
                      ? 'bg-purple-500 text-white shadow'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Lorcana
                </button>
              </div>
            </div>

            {selectedGame === 'gundam' ? (
              <>
                <div>
                  <label
                    htmlFor="home-gundam-deck-select"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Deck Gundam — meta GD06 (50 cartas)
                  </label>
                  <select
                    id="home-gundam-deck-select"
                    value={selectedGundamDeckId}
                    onChange={(e) => setSelectedGundamDeckId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                  >
                    {gundamDecks.map((deck) => (
                      <option key={deck.id} value={deck.id}>
                        {deck.name} ({deck.colors?.join('/') ?? 'Gundam'})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {gundamDecks.find((d) => d.id === selectedGundamDeckId)?.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onStartLocalGundam('bots', selectedGundamDeckId)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-sky-400"
                  >
                    <Bot className="h-4 w-4" />
                    1×1 vs Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartLocalGundam('goldfish', selectedGundamDeckId)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-sky-400/60 hover:bg-slate-700"
                  >
                    <Sparkles className="h-4 w-4 text-sky-300" />
                    Goldfish
                  </button>
                </div>
                <GuidedTutorialButtons game="gundam" onStartTutorial={onStartTutorial} accentClassName="border-sky-500/60 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30" />
              </>
            ) : selectedGame === 'lorcana' ? (
              <>
                <div>
                  <label
                    htmlFor="home-lorcana-deck-select"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Deck Disney Lorcana — meta Core (60 cartas · 20 Lore)
                  </label>
                  <select
                    id="home-lorcana-deck-select"
                    value={selectedLorcanaDeckId}
                    onChange={(e) => setSelectedLorcanaDeckId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 focus:border-purple-400 focus:outline-none"
                  >
                    {lorcanaDecks.map((deck) => (
                      <option key={deck.id} value={deck.id}>
                        {deck.name}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {lorcanaDecks.find((d) => d.id === selectedLorcanaDeckId)?.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onStartLocalLorcana('bots', selectedLorcanaDeckId)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-purple-500 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-purple-400"
                  >
                    <Bot className="h-4 w-4" />
                    1×1 vs Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartLocalLorcana('goldfish', selectedLorcanaDeckId)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-purple-400/60 hover:bg-slate-700"
                  >
                    <Sparkles className="h-4 w-4 text-purple-300" />
                    Goldfish
                  </button>
                </div>
                <GuidedTutorialButtons game="lorcana" onStartTutorial={onStartTutorial} accentClassName="border-purple-500/60 bg-purple-500/20 text-purple-100 hover:bg-purple-500/30" />
              </>
            ) : selectedGame === 'onepiece' ? (
              <>
                <div>
                  <label
                    htmlFor="home-op-deck-select"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Deck One Piece — meta OP-18 (1 Líder + 50 cartas)
                  </label>
                  <select
                    id="home-op-deck-select"
                    value={selectedOpDeckId}
                    onChange={(e) => setSelectedOpDeckId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 focus:border-rose-400 focus:outline-none"
                  >
                    {opDecks.map((deck) => (
                      <option key={deck.id} value={deck.id}>
                        {deck.name} ({deck.leaderColors?.join('/') ?? 'OP'} · Vida {deck.leaderLife ?? 5})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {opDecks.find((d) => d.id === selectedOpDeckId)?.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onStartLocalOp('bots', selectedOpDeckId)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400"
                  >
                    <Bot className="h-4 w-4" />
                    1×1 vs Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartLocalOp('goldfish', selectedOpDeckId)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-rose-400/60 hover:bg-slate-700"
                  >
                    <Sparkles className="h-4 w-4 text-rose-300" />
                    Goldfish
                  </button>
                </div>
                <GuidedTutorialButtons game="onepiece" onStartTutorial={onStartTutorial} accentClassName="border-rose-500/60 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30" />
              </>
            ) : (
              <>
            <div>
              <label
                htmlFor="home-format-select"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Formato da partida
              </label>
              <select
                id="home-format-select"
                value={selectedFormatId}
                onChange={(e) => setSelectedFormatId(e.target.value as MagicFormatId)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {MAGIC_FORMAT_LIST.map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    {fmt.label} ({fmt.startingLife} vida · {fmt.defaultPlayers === 2 ? '1×1' : `${fmt.minPlayers} a ${fmt.maxPlayers} jogadores`})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Deck para jogar agora (Solo / Bots)
              </label>
              <select
                value={selectedDeckId}
                onChange={(e) => setSelectedDeckId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {decks.map((deck) => {
                  const deckFmt = getFormatConfig(deck.formatId);
                  const compat =
                    selectedFormat.id === 'casual' || deckFmt.id === selectedFormat.id;
                  return (
                    <option key={deck.id} value={deck.id}>
                      {compat ? '✓ ' : '⚠ '}
                      {deck.name} ({deckFmt.shortLabel})
                    </option>
                  );
                })}
              </select>
              {!isDeckCompatible && selectedDeck && (
                <p className="mt-1 text-[11px] text-amber-300">
                  Este deck foi salvo como {getFormatConfig(selectedDeck.formatId).label}. No modo{' '}
                  {selectedFormat.label}, ele ainda pode ser testado (use Casual para sem restrições).
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onStartLocal('bots', selectedDeckId, selectedFormatId)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
              >
                <Bot className="h-4 w-4" />
                {selectedFormat.defaultPlayers === 2 ? '1×1 vs Bot' : 'vs Bots'}
              </button>
              <button
                type="button"
                onClick={() => onStartLocal('goldfish', selectedDeckId, selectedFormatId)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-400/60 hover:bg-slate-700"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                Goldfish
              </button>
            </div>
            <GuidedTutorialButtons game="edh" onStartTutorial={onStartTutorial} accentClassName="border-amber-500/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30" />
              </>
            )}
          </div>
        </section>


        {/* Deck showcase: meta decks as deck-box covers */}
        <section>
          <h3 className="mb-3 text-sm font-bold tracking-wide text-slate-100">
            Vitrine de decks — {GAME_VISUAL_THEMES[selectedGame].label}
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(selectedGame === 'edh'
              ? [
                  ...decks.filter((d) => !d.isStarter && !d.isCustom).slice(0, 5).map((d) => ({ id: d.id, name: d.name, badge: 'Comunidade', coverArtUrl: d.coverArtUrl })),
                  ...decks.filter((d) => d.isCustom).map((d) => ({ id: d.id, name: d.name, badge: 'Meu deck', coverArtUrl: d.coverArtUrl })),
                ]
              : selectedGame === 'onepiece'
                ? [
                    ...opDecks.filter((d) => !d.isCustom).slice(0, 5).map((d) => ({ id: d.id, name: d.name, badge: 'Meta OP-18', coverArtUrl: d.coverArtUrl })),
                    ...opDecks.filter((d) => d.isCustom).map((d) => ({ id: d.id, name: d.name, badge: 'Meu deck', coverArtUrl: d.coverArtUrl })),
                  ]
                : selectedGame === 'gundam'
                  ? [
                      ...gundamDecks.filter((d) => !d.isCustom).slice(0, 5).map((d) => ({ id: d.id, name: d.name, badge: 'Meta GD06', coverArtUrl: d.coverArtUrl })),
                      ...gundamDecks.filter((d) => d.isCustom).map((d) => ({ id: d.id, name: d.name, badge: 'Meu deck', coverArtUrl: d.coverArtUrl })),
                    ]
                  : [
                      ...lorcanaDecks.filter((d) => !d.isCustom).slice(0, 5).map((d) => ({ id: d.id, name: d.name, badge: 'Meta Core', coverArtUrl: d.coverArtUrl })),
                      ...lorcanaDecks.filter((d) => d.isCustom).map((d) => ({ id: d.id, name: d.name, badge: 'Meu deck', coverArtUrl: d.coverArtUrl })),
                    ]
            ).map((deck) => {
              const coverArt = deck.coverArtUrl ?? deckShowcaseArt(deck.id);
              const isSelected =
                selectedGame === 'edh' ? selectedDeckId === deck.id
                : selectedGame === 'onepiece' ? selectedOpDeckId === deck.id
                : selectedGame === 'gundam' ? selectedGundamDeckId === deck.id
                : selectedLorcanaDeckId === deck.id;
              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => {
                    if (selectedGame === 'edh') setSelectedDeckId(deck.id);
                    else if (selectedGame === 'onepiece') setSelectedOpDeckId(deck.id);
                    else if (selectedGame === 'gundam') setSelectedGundamDeckId(deck.id);
                    else setSelectedLorcanaDeckId(deck.id);
                  }}
                  className={`deck-tile group relative overflow-hidden rounded-2xl border text-left ring-2 ${
                    isSelected ? GAME_VISUAL_THEMES[selectedGame].ringClass : 'border-slate-700/60 ring-transparent'
                  }`}
                >
                  {coverArt ? (
                    <img
                      src={coverArt}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      onError={(e) => {
                        e.currentTarget.style.opacity = '0';
                      }}
                      className="card-gloss aspect-[4/3] w-full scale-[1.45] bg-slate-800 object-cover object-[50%_16%]"
                    />
                  ) : (
                    <span className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950 px-3 text-center text-sm font-black tracking-wide text-slate-300 uppercase">
                      {deck.name}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/20 to-transparent" />
                  <span className="absolute top-2 left-2 rounded-full bg-amber-500 px-2 py-0.5 text-[9px] font-black tracking-wider text-slate-950 uppercase">
                    {deck.badge}
                  </span>
                  <span className="absolute right-2 bottom-2 left-2 text-xs leading-tight font-bold text-white drop-shadow">
                    {deck.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Action Cards */}
        <section className="grid gap-4 md:grid-cols-3">
          <div className="mesa-panel flex flex-col justify-between rounded-2xl p-5">
            <div>
              <PlusCircle className="h-6 w-6 text-amber-400" />
              <h3 className="mt-3 text-base font-bold text-slate-100">Criar Sala Online</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Abra uma sala com Durable Object (WebSocket + reconexão + bots opcionais) e mande o
                link para os amigos.
              </p>
            </div>
            <button
              type="button"
              disabled={creatingRoom}
              onClick={() => void handleCreateRoom()}
              className="mt-4 w-full rounded-xl bg-amber-500/90 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              {creatingRoom
                ? 'Criando sala...'
                : selectedGame === 'onepiece'
                  ? 'Nova Sala One Piece 1×1'
                  : selectedGame === 'lorcana'
                    ? 'Nova Sala Lorcana 1×1'
                    : selectedGame === 'gundam'
                      ? 'Nova Sala Gundam 1×1'
                    : `Nova Sala ${selectedFormat.shortLabel}`}
            </button>
          </div>

          <form onSubmit={handleJoinRoom} className="mesa-panel flex flex-col justify-between rounded-2xl p-5">
            <div>
              <LogIn className="h-6 w-6 text-sky-400" />
              <h3 className="mt-3 text-base font-bold text-slate-100">Entrar por Código</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Recebeu um código de sala? Digite abaixo para entrar direto no lobby.
              </p>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="EX: K9P4X2"
                maxLength={12}
                className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm uppercase tracking-widest text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="mt-3 w-full rounded-xl border border-sky-500/50 bg-sky-500/15 px-4 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/25"
            >
              Entrar na Sala
            </button>
          </form>

          <div className="mesa-panel flex flex-col justify-between rounded-2xl p-5">
            <div>
              <BookOpen className="h-6 w-6 text-emerald-400" />
              <h3 className="mt-3 text-base font-bold text-slate-100">Gerenciador de Decks</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {gameCopy.deckCardText}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/decks')}
              className="mt-4 w-full rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              Abrir Decks ({decks.length})
            </button>
          </div>
        </section>

        {lastRoomId && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            <span>
              Você tem uma sessão salva na sala{' '}
              <strong className="font-mono text-amber-300">{lastRoomId}</strong>.
            </span>
            <button
              type="button"
              onClick={() => onNavigate(`/room/${lastRoomId}`)}
              className="rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              Voltar à última sala
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <section className="rounded-2xl border border-slate-800/80 bg-slate-950/40 p-4 text-xs text-slate-400">
          <p className="font-semibold text-slate-300">Preparado para múltiplos TCGs</p>
          <p className="mt-1">
            Magic EDH, One Piece, Gundam e Disney Lorcana já jogam na mesma infraestrutura de sala,
            protocolo WebSocket, chat e reconexão — cada jogo carrega só quando você escolhe ele,
            e os próximos TCGs entram sem reescrever o servidor.
          </p>
        </section>
      </main>

      <FanContentFooter game={selectedGame} />
    </div>
  );
}
