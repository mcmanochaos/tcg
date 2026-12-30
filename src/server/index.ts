import { getFormatConfig, isValidFormatId } from '../shared/games/edh/formats.ts';
import { GameRoom } from './GameRoom.ts';
import { handleGundamCards, handleGundamImage } from './gundamProxy.ts';
import { handleLorcanaCards } from './lorcanaProxy.ts';
import { handleOnePieceCards, handleOnePieceImage } from './onePieceProxy.ts';
import { handleScryfallCollection, handleScryfallNamed } from './scryfallProxy.ts';
import type { GameType } from '../shared/platform/types.ts';

export { GameRoom };

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

function normalizeRoomId(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/health') {
      return Response.json({ ok: true, service: 'mesatcg-edh', timestamp: Date.now() });
    }

    if (pathname === '/api/scryfall/collection') {
      return handleScryfallCollection(request);
    }

    if (pathname === '/api/scryfall/named') {
      return handleScryfallNamed(request);
    }

    if (pathname === '/api/onepiece/cards') {
      return handleOnePieceCards(request);
    }

    if (pathname === '/api/lorcana/cards') {
      return handleLorcanaCards(request);
    }

    if (pathname === '/api/gundam/cards') {
      return handleGundamCards(request);
    }

    const gundamImgMatch = pathname.match(/^\/api\/gundam\/image\/([^/]+)$/);
    if (gundamImgMatch && request.method === 'GET') {
      return handleGundamImage(request, decodeURIComponent(gundamImgMatch[1]));
    }

    const opImgMatch = pathname.match(/^\/api\/onepiece\/image\/([^/]+)$/);
    if (opImgMatch && request.method === 'GET') {
      return handleOnePieceImage(request, decodeURIComponent(opImgMatch[1]));
    }

    if (pathname === '/api/rooms' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        gameType?: GameType;
        formatId?: string;
        maxPlayers?: number;
      };
      const gameType: GameType =
        body.gameType === 'onepiece'
          ? 'onepiece'
          : body.gameType === 'lorcana'
            ? 'lorcana'
            : body.gameType === 'gundam'
              ? 'gundam'
              : 'edh';
      const format =
        gameType === 'edh'
          ? getFormatConfig(isValidFormatId(body.formatId) ? body.formatId : 'commander')
          : null;
      const maxPlayers =
        gameType === 'onepiece' || gameType === 'gundam'
          ? 2
          : gameType === 'lorcana'
            ? Math.max(2, Math.min(4, body.maxPlayers ?? 2))
            : Math.max(
                format!.minPlayers,
                Math.min(format!.maxPlayers, body.maxPlayers ?? format!.defaultPlayers),
              );
      for (let attempt = 0; attempt < 5; attempt++) {
        const roomId = generateRoomCode(6);
        const stub = env.GAME_ROOM.getByName(roomId);
        const initRes = await stub.fetch('https://room.internal/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId,
            gameType,
            formatId: format
              ? format.id
              : gameType === 'onepiece'
                ? 'onepiece-1v1'
                : gameType === 'gundam'
                  ? 'gundam-1v1'
                  : 'lorcana-1v1',
            maxPlayers,
          }),
        });
        if (initRes.status === 409) {
          continue;
        }
        const summary = await initRes.json();
        console.log(
          JSON.stringify({ message: 'room created', roomId, gameType, formatId: format?.id }),
        );
        return Response.json(summary, { status: 201 });
      }
      return Response.json(
        { error: 'Não foi possível gerar um código de sala único. Tente novamente.' },
        { status: 503 },
      );
    }

    const summaryMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)$/);
    if (summaryMatch && request.method === 'GET') {
      const roomId = normalizeRoomId(summaryMatch[1]);
      const stub = env.GAME_ROOM.getByName(roomId);
      return stub.fetch('https://room.internal/summary');
    }

    const wsMatch = pathname.match(/^\/ws\/rooms\/([A-Za-z0-9]+)$/);
    if (wsMatch) {
      const roomId = normalizeRoomId(wsMatch[1]);
      const stub = env.GAME_ROOM.getByName(roomId);
      const forwardedUrl = new URL(request.url);
      forwardedUrl.searchParams.set('roomId', roomId);
      return stub.fetch(new Request(forwardedUrl.toString(), request));
    }

    // Serve SPA static assets (with single-page-application fallback)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
