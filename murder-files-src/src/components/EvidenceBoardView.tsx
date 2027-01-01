import { useRef, useState } from 'react';
import type { CaseTruth } from '../types/case';
import type {
  BoardCard,
  BoardConnection,
  ConnectionType,
  InvestigationState,
} from '../types/state';

interface EvidenceBoardViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  onUpdateBoard: (cards: BoardCard[], connections: BoardConnection[]) => void;
  onAddTheory: (title: string, suspectId: string | undefined, body: string, cardIds: string[]) => void;
}

const CONNECTION_TYPES: Array<{ id: ConnectionType; label: string; color: string }> = [
  { id: 'supports', label: 'Supports', color: '#6ea37f' },
  { id: 'contradicts', label: 'Contradicts', color: '#c85050' },
  { id: 'connects', label: 'Connects', color: '#c8964a' },
  { id: 'motive', label: 'Motive', color: '#d4844e' },
  { id: 'opportunity', label: 'Opportunity', color: '#7ea2c9' },
  { id: 'identity', label: 'Identity', color: '#b48dc9' },
];

const GROUP_STYLES: Record<string, string> = {
  amber: 'border-[#c8964a] bg-[#241c13]',
  crimson: 'border-[#9e3f3f] bg-[#241514]',
  sage: 'border-[#4f7c5e] bg-[#162019]',
  slate: 'border-[#5a5044] bg-[#1c1814]',
};

const GROUPS: Array<'amber' | 'crimson' | 'sage' | 'slate'> = [
  'amber',
  'crimson',
  'sage',
  'slate',
];

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function EvidenceBoardView({
  truth,
  state,
  onUpdateBoard,
  onAddTheory,
}: EvidenceBoardViewProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connType, setConnType] = useState<ConnectionType>('connects');
  const [pendingFromId, setPendingFromId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [dragState, setDragState] = useState<{
    cardId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const [theoryTitle, setTheoryTitle] = useState('');
  const [theorySuspectId, setTheorySuspectId] = useState('');
  const [theoryBody, setTheoryBody] = useState('');

  const cards = state.boardCards;
  const connections = state.boardConnections;

  const BOARD_W = 1040;
  const BOARD_H = 680;
  const CARD_W = 190;
  const CARD_H = 82;

  const handlePointerDown = (e: React.PointerEvent, card: BoardCard) => {
    if (connectMode) {
      e.stopPropagation();
      if (!pendingFromId) {
        setPendingFromId(card.id);
      } else if (pendingFromId === card.id) {
        setPendingFromId(null);
      } else {
        const exists = connections.some(
          (c) =>
            (c.fromCardId === pendingFromId && c.toCardId === card.id) ||
            (c.fromCardId === card.id && c.toCardId === pendingFromId)
        );
        if (!exists) {
          onUpdateBoard(cards, [
            ...connections,
            {
              id: makeId('conn'),
              fromCardId: pendingFromId,
              toCardId: card.id,
              type: connType,
              label: CONNECTION_TYPES.find((t) => t.id === connType)?.label,
            },
          ]);
        }
        setPendingFromId(null);
      }
      return;
    }

    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragState({
      cardId: card.id,
      offsetX: e.clientX - rect.left + (boardRef.current?.scrollLeft ?? 0) - card.x,
      offsetY: e.clientY - rect.top + (boardRef.current?.scrollTop ?? 0) - card.y,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const rawX = e.clientX - rect.left + boardRef.current.scrollLeft - dragState.offsetX;
    const rawY = e.clientY - rect.top + boardRef.current.scrollTop - dragState.offsetY;
    const x = Math.max(12, Math.min(BOARD_W - CARD_W - 12, Math.round(rawX)));
    const y = Math.max(12, Math.min(BOARD_H - CARD_H - 12, Math.round(rawY)));
    const next = cards.map((c) => (c.id === dragState.cardId ? { ...c, x, y } : c));
    onUpdateBoard(next, connections);
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const handleAutoArrange = () => {
    const suspects = cards.filter((c) => c.kind === 'suspect');
    const evidence = cards.filter((c) => c.kind === 'evidence');
    const others = cards.filter((c) => c.kind === 'location' || c.kind === 'note');
    const next: BoardCard[] = [];
    others.forEach((c, i) => next.push({ ...c, x: 40 + (i % 4) * 235, y: 36 + Math.floor(i / 4) * 110 }));
    suspects.forEach((c, i) => next.push({ ...c, x: 40 + (i % 4) * 235, y: 200 + Math.floor(i / 4) * 115 }));
    evidence.forEach((c, i) => next.push({ ...c, x: 40 + (i % 4) * 235, y: 390 + Math.floor(i / 4) * 115 }));
    onUpdateBoard(next, connections);
  };

  const handleCycleGroup = (cardId: string) => {
    const next = cards.map((c) => {
      if (c.id !== cardId) return c;
      const idx = GROUPS.indexOf(c.group ?? 'slate');
      return { ...c, group: GROUPS[(idx + 1) % GROUPS.length] };
    });
    onUpdateBoard(next, connections);
  };

  const handleRemoveCard = (cardId: string) => {
    onUpdateBoard(
      cards.filter((c) => c.id !== cardId),
      connections.filter((cn) => cn.fromCardId !== cardId && cn.toCardId !== cardId)
    );
  };

  const handleRemoveConn = (connId: string) => {
    onUpdateBoard(
      cards,
      connections.filter((cn) => cn.id !== connId)
    );
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    const idx = cards.length;
    onUpdateBoard(
      [
        ...cards,
        {
          id: makeId('note'),
          kind: 'note',
          title: noteTitle.trim(),
          note: noteBody.trim() || undefined,
          x: 60 + (idx % 3) * 220,
          y: 120 + (idx % 4) * 100,
          group: 'amber',
        },
      ],
      connections
    );
    setNoteTitle('');
    setNoteBody('');
  };

  const addRefCard = (kind: 'suspect' | 'evidence' | 'location', refId: string, title: string, subtitle?: string) => {
    if (cards.some((c) => c.kind === kind && c.refId === refId)) return;
    const idx = cards.length;
    onUpdateBoard(
      [
        ...cards,
        {
          id: `card_${kind}_${refId}`,
          kind,
          refId,
          title,
          subtitle,
          x: 60 + (idx % 4) * 220,
          y: 80 + Math.floor(idx / 4) * 115,
          group: kind === 'suspect' ? 'slate' : kind === 'location' ? 'crimson' : 'amber',
        },
      ],
      connections
    );
  };

  const submitTheory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!theoryTitle.trim() || !theoryBody.trim()) return;
    onAddTheory(
      theoryTitle.trim(),
      theorySuspectId || undefined,
      theoryBody.trim(),
      cards.map((c) => c.id)
    );
    setTheoryTitle('');
    setTheorySuspectId('');
    setTheoryBody('');
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="mf-display text-2xl text-[#f0e7d8]">Evidence Corkboard</h2>
          <p className="text-xs text-[#a69986]">
            {connectMode
              ? pendingFromId
                ? 'Tap a second card to pin a string between them.'
                : 'Tap the first card you want to connect.'
              : 'Drag cards freely to organize leads, or switch to Connect mode.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setConnectMode((v) => !v);
              setPendingFromId(null);
            }}
            className={`min-h-[42px] px-3.5 text-xs font-medium rounded-sm border cursor-pointer ${
              connectMode
                ? 'bg-[#c8964a] border-[#dca95c] text-[#14100b]'
                : 'bg-[#1d1813] border-[#3d342a] text-[#e9e1d3] hover:border-[#6e5a42]'
            }`}
          >
            {connectMode ? 'Done Connecting' : 'Link Cards'}
          </button>

          {connectMode && (
            <select
              value={connType}
              onChange={(e) => setConnType(e.target.value as ConnectionType)}
              aria-label="Connection label"
              className="min-h-[42px] px-2.5 bg-[#171411] border border-[#3d342a] rounded-sm text-xs text-[#e9e1d3]"
            >
              {CONNECTION_TYPES.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setShowAddDrawer((v) => !v)}
            className="min-h-[42px] px-3.5 text-xs bg-[#1d1813] border border-[#3d342a] hover:border-[#6e5a42] text-[#e9e1d3] rounded-sm cursor-pointer"
          >
            {showAddDrawer ? 'Close Tray' : 'Pin Cards'}
          </button>

          <button
            type="button"
            onClick={handleAutoArrange}
            className="min-h-[42px] px-3.5 text-xs bg-[#1d1813] border border-[#3d342a] hover:border-[#6e5a42] text-[#cbbda7] rounded-sm cursor-pointer"
          >
            Auto-Arrange
          </button>
        </div>
      </div>

      {/* Add Card / Custom Note tray */}
      {showAddDrawer && (
        <div className="p-4 bg-[#171411] border border-[#3d342a] rounded-sm space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a] mb-2">
                Suspects
              </div>
              <div className="flex flex-wrap gap-1.5">
                {truth.suspects.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => addRefCard('suspect', s.id, s.name, s.occupation)}
                    className="min-h-[36px] px-2.5 text-xs bg-[#201c17] hover:bg-[#2b251d] border border-[#3d342a] text-[#e9e1d3] rounded-sm cursor-pointer"
                  >
                    + {s.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a] mb-2">
                Collected Evidence
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {truth.evidence
                  .filter((e) => state.collectedEvidenceIds.includes(e.id))
                  .map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => addRefCard('evidence', ev.id, ev.name, ev.category)}
                      className="min-h-[36px] px-2.5 text-xs bg-[#201c17] hover:bg-[#2b251d] border border-[#3d342a] text-[#e9e1d3] rounded-sm cursor-pointer"
                    >
                      + {ev.name}
                    </button>
                  ))}
              </div>
            </div>

            <form onSubmit={handleAddNote} className="space-y-2">
              <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a]">
                Custom Index Note
              </div>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note heading..."
                className="w-full min-h-[38px] px-2.5 bg-[#120f0c] border border-[#3d342a] rounded-sm text-xs text-[#e9e1d3]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Optional detail..."
                  className="flex-1 min-h-[38px] px-2.5 bg-[#120f0c] border border-[#3d342a] rounded-sm text-xs text-[#e9e1d3]"
                />
                <button
                  type="submit"
                  className="min-h-[38px] px-3 bg-[#c8964a] text-[#14100b] text-xs font-semibold rounded-sm cursor-pointer"
                >
                  Pin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Corkboard Surface */}
      <div
        ref={boardRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="mf-corkboard relative overflow-auto rounded-sm border border-[#4a3a2a] h-[460px] sm:h-[540px] touch-none select-none"
      >
        <div className="relative" style={{ width: BOARD_W, height: BOARD_H }}>
          {/* SVG Strings layer */}
          <svg
            width={BOARD_W}
            height={BOARD_H}
            className="absolute inset-0 pointer-events-none"
          >
            {connections.map((conn) => {
              const from = cards.find((c) => c.id === conn.fromCardId);
              const to = cards.find((c) => c.id === conn.toCardId);
              if (!from || !to) return null;
              const x1 = from.x + CARD_W / 2;
              const y1 = from.y + 18;
              const x2 = to.x + CARD_W / 2;
              const y2 = to.y + 18;
              const color =
                CONNECTION_TYPES.find((t) => t.id === conn.type)?.color ?? '#c8964a';
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;

              return (
                <g key={conn.id}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={color}
                    strokeWidth="2"
                    strokeOpacity="0.88"
                  />
                  <rect
                    x={mx - 36}
                    y={my - 9}
                    width="72"
                    height="18"
                    rx="2"
                    fill="#14100d"
                    stroke={color}
                    strokeWidth="1"
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    fill="#f0e7d8"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {conn.label ?? conn.type}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Pinned cards */}
          {cards.map((card) => {
            const isSelected = pendingFromId === card.id;
            const styleClass = GROUP_STYLES[card.group ?? 'slate'];
            return (
              <div
                key={card.id}
                onPointerDown={(e) => handlePointerDown(e, card)}
                style={{
                  left: card.x,
                  top: card.y,
                  width: CARD_W,
                }}
                className={`absolute p-3 rounded-sm border shadow-md cursor-grab active:cursor-grabbing ${styleClass} ${
                  isSelected ? 'ring-2 ring-[#dca95c]' : ''
                }`}
              >
                {/* Brass pushpin */}
                <div className="w-2.5 h-2.5 rounded-full bg-[#c8964a] border border-[#5c431f] mx-auto -mt-4 mb-1.5" />
                <div className="flex items-start justify-between gap-1">
                  <span className="mf-mono text-[9px] uppercase tracking-wider text-[#b7a68d]">
                    {card.kind}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      title="Cycle color"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCycleGroup(card.id);
                      }}
                      className="text-[10px] text-[#a69986] hover:text-[#e9e1d3] px-1 cursor-pointer"
                    >
                      Tag
                    </button>
                    <button
                      type="button"
                      title="Remove card"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveCard(card.id);
                      }}
                      className="text-[10px] text-[#a69986] hover:text-[#df7878] px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div className="mf-display text-sm text-[#f3eadb] leading-snug mt-0.5">
                  {card.title}
                </div>
                {card.subtitle && (
                  <div className="text-[11px] text-[#a69986] truncate">{card.subtitle}</div>
                )}
                {card.note && (
                  <div className="text-[11px] text-[#d5c8b3] mt-1 leading-snug">{card.note}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Active links summary for easy removal */}
      {connections.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {connections.map((conn) => {
            const from = cards.find((c) => c.id === conn.fromCardId);
            const to = cards.find((c) => c.id === conn.toCardId);
            return (
              <button
                key={conn.id}
                type="button"
                onClick={() => handleRemoveConn(conn.id)}
                className="min-h-[34px] px-2.5 text-xs bg-[#171411] border border-[#332c24] hover:border-[#8f3f3f] text-[#c7baa5] rounded-sm cursor-pointer"
              >
                {from?.title.split(' ')[0]} — {conn.label} — {to?.title.split(' ')[0]} ×
              </button>
            );
          })}
        </div>
      )}

      {/* Theory builder */}
      <form
        onSubmit={submitTheory}
        className="p-5 bg-[#14110e] border border-[#332c24] rounded-sm space-y-3"
      >
        <h3 className="mf-display text-lg text-[#f0e7d8]">Log Working Theory</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={theoryTitle}
            onChange={(e) => setTheoryTitle(e.target.value)}
            placeholder="Theory headline..."
            className="min-h-[42px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          />
          <select
            value={theorySuspectId}
            onChange={(e) => setTheorySuspectId(e.target.value)}
            className="min-h-[42px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          >
            <option value="">Suspect (optional)...</option>
            {truth.suspects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={theoryBody}
            onChange={(e) => setTheoryBody(e.target.value)}
            placeholder="Summarize your motive, weapon, and alibi reasoning..."
            className="flex-1 min-h-[42px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          />
          <button
            type="submit"
            className="min-h-[42px] px-5 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm rounded-sm cursor-pointer whitespace-nowrap"
          >
            Save Theory
          </button>
        </div>
      </form>
    </div>
  );
}
