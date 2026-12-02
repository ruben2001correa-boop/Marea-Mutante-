import {
  Anchor,
  Award,
  Compass,
  Flame,
  Globe,
  Heart,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Sliders,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DIFFICULTY_CATALOG,
  MAX_FREE_DEATHS,
  getDifficultyModifiers,
  getRemainingLives,
} from '../game/constants';
import { t } from '../game/i18n';
import type { RoomUiSnapshot } from '../game/multiplayer';
import type { DifficultyLevel, PersistentState } from '../game/types';
import { InstallAppButton } from './InstallAppModal';

interface TitleMenuViewProps {
  state: PersistentState;
  hasSave: boolean;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenSettings?: () => void;
  onOpenAccount?: () => void;
  onChangeDifficulty?: (diff: DifficultyLevel) => void;
  onToggleSound?: () => void;
  onChangeLanguage?: (lang: 'es' | 'en') => void;
  onOpenDonations?: () => void;
  onOpenCredits?: () => void;
  onOpenInstall?: () => void;
  onOpenMultiplayer?: () => void;
  roomSnapshot?: RoomUiSnapshot;
  isFullscreen?: boolean;
  fullscreenSupported?: boolean;
  onToggleFullscreen?: () => void;
}

export function TitleMenuView({
  state,
  hasSave,
  onStartNew,
  onContinue,
  onOpenSettings,
  onOpenAccount,
  onChangeDifficulty,
  onToggleSound,
  onChangeLanguage,
  onOpenDonations,
  onOpenCredits,
  onOpenInstall,
  onOpenMultiplayer,
  roomSnapshot,
  isFullscreen = false,
  fullscreenSupported = false,
  onToggleFullscreen,
}: TitleMenuViewProps) {
  const lang = state.language || 'es';
  const livesLeft = getRemainingLives(state);
  const totalLives = MAX_FREE_DEATHS + (state.extraLivesPurchased || 0);
  const currentDiff = getDifficultyModifiers(state.difficulty);
  const roomConnected = roomSnapshot?.status === 'connected' && Boolean(roomSnapshot.roomName);

  return (
    <section
      aria-label={t(lang, 'gameTitle')}
      className="relative w-full max-w-4xl rounded-2xl bg-[#071625] border border-[#1d4161] shadow-2xl overflow-hidden my-auto"
    >
      {/* Subtle geometric nautical compass emblem in top-right background */}
      <svg
        aria-hidden="true"
        viewBox="0 0 200 200"
        className="pointer-events-none absolute -top-12 -right-12 w-56 h-56 text-sky-400/[0.06]"
      >
        <circle cx="100" cy="100" r="82" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="56" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" />
        <path
          d="M100 10 L114 86 L190 100 L114 114 L100 190 L86 114 L10 100 L86 86 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>

      {/* Header Zone: Clean Title Lockup & Unboxed Voyage Metadata */}
      <header className="relative px-5 pt-5 pb-4 sm:px-7 sm:pt-6 sm:pb-5 border-b border-[#16334d]">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Compass className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'underworldMenu')}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-50 text-balance">
              {t(lang, 'gameTitle')}
            </h1>
            <p className="text-sm text-sky-200/90 max-w-xl">
              {t(lang, 'subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-slate-300 shrink-0">
            <span className={livesLeft > 0 ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
              Vidas {livesLeft}/{totalLives}
            </span>
            {hasSave && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>Día {state.dayCount} · Nv.{state.level}</span>
              </>
            )}
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span style={{ color: currentDiff.badgeColor }} className="font-semibold">
              {currentDiff.label}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content: Balanced 2-Column Nautical Helm Layout */}
      <div className="relative p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (7/12): Expedition Hook, Primary Actions & Difficulty */}
        <div className="lg:col-span-7 space-y-5">
          <p className="text-sm text-slate-300 leading-relaxed max-w-[65ch]">
            Despierta a la deriva sin barco, forja tu propia ruta junto a Vega hacia el trono de
            Rey de los Piratas, recluta tripulación, forja armas divinas y levanta imperios frente a
            La Marina y los Reyes del Mar.
          </p>

          {/* Primary Actions (Single Dominant Gold CTA) */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {hasSave && (
                <button
                  type="button"
                  onClick={onContinue}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-200"
                >
                  <Play className="w-4 h-4 shrink-0" />
                  <span>{t(lang, 'continueGame')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onStartNew}
                className={`min-h-[48px] px-5 py-2.5 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  hasSave
                    ? 'bg-[#0e263c] hover:bg-[#153756] border border-[#28537a] text-slate-100'
                    : 'sm:col-span-2 bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 shadow-lg'
                }`}
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'newGame')}</span>
              </button>
            </div>

            {onOpenMultiplayer && (
              <button
                type="button"
                onClick={onOpenMultiplayer}
                className={`w-full min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-300 ${
                  roomConnected
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                    : 'bg-[#0a1e30] hover:bg-[#112d47] border-[#224c70] text-cyan-200'
                }`}
              >
                <Globe className="w-4 h-4 text-cyan-300 shrink-0" />
                <span>
                  {roomConnected
                    ? `Sala Activa: ${roomSnapshot?.roomName} (${(roomSnapshot?.players.length || 0) + 1}/6)`
                    : 'Multijugador · Un Jugador / Salas'}
                </span>
              </button>
            )}
          </div>

          {/* Difficulty Selector */}
          <div className="pt-4 border-t border-[#16334d] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100">
                <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Dificultad de Expedición</span>
              </span>
              <span className="font-mono-num text-slate-300">
                <span style={{ color: currentDiff.badgeColor }} className="font-semibold">
                  {currentDiff.label}
                </span>
                {' · '}
                {currentDiff.graceDays}d Tregua
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5" role="radiogroup" aria-label="Dificultad de Expedición">
              {DIFFICULTY_CATALOG.map((d) => {
                const active = (state.difficulty || 'superviviente') === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeDifficulty?.(d.id)}
                    className={`min-h-[44px] px-2 py-1.5 rounded-lg border text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      active
                        ? 'bg-[#12304b] shadow-sm'
                        : 'bg-[#091c2d] hover:bg-[#0e273e] opacity-85 hover:opacity-100'
                    }`}
                    style={{
                      borderColor: active ? d.badgeColor : '#1c3c5a',
                    }}
                  >
                    <div
                      className="text-[11px] font-extrabold leading-tight truncate"
                      style={{ color: d.badgeColor }}
                    >
                      {d.label}
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-300 mt-0.5 whitespace-nowrap">
                      x{d.enemyHpMult.toFixed(1)} HP
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>{currentDiff.description}</span>
              <span className="font-mono-num text-[11px] text-sky-300">
                Daño x{currentDiff.enemyDmgMult.toFixed(1)} · Recursos x{currentDiff.resourceMult} · XP x{currentDiff.xpFameMult}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column (5/12): Ship Controls & Lobby Utilities */}
        <div className="lg:col-span-5 lg:border-l lg:border-[#16334d] lg:pl-6 space-y-5 flex flex-col justify-between">
          {/* Lobby Preferences & Utilities */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
              <Anchor className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>Preparación y Ajustes</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#0c2236] hover:bg-[#13324e] border border-[#1f4466] text-xs font-semibold text-amber-200 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sliders className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{t(lang, 'settings')}</span>
                </button>
              )}

              {onToggleSound && (
                <button
                  type="button"
                  onClick={onToggleSound}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#0c2236] hover:bg-[#13324e] border border-[#1f4466] text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {state.sound ? (
                    <Volume2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span>{state.sound ? 'Audio ON' : 'Silencio'}</span>
                </button>
              )}

              {onChangeLanguage && (
                <button
                  type="button"
                  onClick={() => onChangeLanguage(lang === 'es' ? 'en' : 'es')}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#0c2236] hover:bg-[#13324e] border border-[#1f4466] text-xs font-semibold text-cyan-200 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>{lang === 'es' ? 'Español' : 'English'}</span>
                </button>
              )}

              {onOpenAccount && (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#0c2236] hover:bg-[#13324e] border border-[#1f4466] text-xs font-semibold text-sky-200 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>{t(lang, 'account')}</span>
                </button>
              )}

              {fullscreenSupported && onToggleFullscreen && (
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className={`col-span-2 min-h-[40px] px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    isFullscreen
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#0c2236] hover:bg-[#13324e] border-[#1f4466] text-slate-100'
                  }`}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  )}
                  <span>{isFullscreen ? t(lang, 'exitFullscreen') : t(lang, 'fullscreen')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Controls Summary */}
          <div className="pt-4 border-t border-[#16334d] space-y-2">
            <div className="text-xs font-bold text-slate-200">Controles Rápidos</div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              <div>
                <dt className="text-amber-300 font-semibold">Mover</dt>
                <dd className="text-slate-300">WASD / Joystick / Mando</dd>
              </div>
              <div>
                <dt className="text-amber-300 font-semibold">Atacar</dt>
                <dd className="text-slate-300">Clic / Espacio / Auto</dd>
              </div>
              <div>
                <dt className="text-amber-300 font-semibold">Timón / NPC</dt>
                <dd className="text-slate-300">Tecla F / G</dd>
              </div>
              <div>
                <dt className="text-amber-300 font-semibold">Puertas</dt>
                <dd className="text-slate-300">Entra por el lado Sur</dd>
              </div>
            </dl>
          </div>

          {/* Install / Credits / Support */}
          <div className="pt-4 border-t border-[#16334d] flex flex-wrap items-center gap-2">
            <InstallAppButton onOpenGuide={onOpenInstall} />
            {onOpenCredits && (
              <button
                type="button"
                onClick={onOpenCredits}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0c2236] hover:bg-[#13324e] border border-[#2b4d6e] text-amber-200 font-semibold text-xs cursor-pointer whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{t(lang, 'credits')}</span>
              </button>
            )}
            {onOpenDonations && (
              <button
                type="button"
                onClick={onOpenDonations}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 font-semibold text-xs cursor-pointer whitespace-nowrap"
              >
                <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>Apoyo Bre-B</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quiet Footer Attribution */}
      <footer className="px-5 py-3 sm:px-7 bg-[#05101b] border-t border-[#16334d] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>Marea Mutante Studio</span>
        <span>
          Autor: <strong className="text-amber-300 font-semibold">Rubén Darío Correa Cuellar</strong>
        </span>
      </footer>
    </section>
  );
}
