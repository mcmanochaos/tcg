import { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';

/**
 * One-line hint shown only on portrait phones (CSS .rotate-hint):
 * the table is optimized for landscape. Dismissible per session;
 * never blocks play in portrait.
 */
export function LandscapeHint() {
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem('mesatcg:rotate-hint') === 'off',
  );
  if (dismissed) return null;
  return (
    <div className="rotate-hint items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-200">
      <RotateCcw className="h-3.5 w-3.5 shrink-0 -scale-x-100" />
      <span>Vire o celular deitado pra jogar lateralmente — a mesa cabe melhor.</span>
      <button
        type="button"
        aria-label="Fechar aviso"
        className="shrink-0 rounded p-0.5 hover:bg-amber-500/20"
        onClick={() => {
          sessionStorage.setItem('mesatcg:rotate-hint', 'off');
          setDismissed(true);
        }}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
