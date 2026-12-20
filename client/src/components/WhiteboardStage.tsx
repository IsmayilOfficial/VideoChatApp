import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Circle,
  Download,
  Minus,
  MousePointer2,
  Network,
  Pen,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  WhiteboardElement,
  WhiteboardElementInput,
  WhiteboardElementPatch,
  WhiteboardPoint,
  WhiteboardTool,
} from '../types/nexora';
import {
  buildSmoothPenPath,
  exportWhiteboardToPng,
  WHITEBOARD_HEIGHT,
  WHITEBOARD_INK_COLORS,
  WHITEBOARD_STICKY_COLORS,
  WHITEBOARD_STROKE_WIDTHS,
  WHITEBOARD_WIDTH,
} from '../utils/whiteboardExport';

interface WhiteboardStageProps {
  roomTitle: string;
  currentUserId: string;
  currentUserName: string;
  elements: WhiteboardElement[];
  onAddElement: (element: WhiteboardElementInput) => void;
  onUpdateElement: (elementId: string, patch: WhiteboardElementPatch) => void;
  onDeleteElement: (elementId: string) => void;
  onClearBoard: () => void;
  onSaveSnapshot: () => void;
  onClose: () => void;
  onNotify?: (title: string, message?: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

type DraftDrawing =
  | {
      id: string;
      kind: 'pen';
      points: WhiteboardPoint[];
      color: string;
      strokeWidth: number;
    }
  | {
      id: string;
      kind: 'rect' | 'ellipse' | 'line';
      startX: number;
      startY: number;
      currentX: number;
      currentY: number;
      color: string;
      strokeWidth: number;
    };

function makeElementId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function hitTestShape(el: WhiteboardElement, x: number, y: number): boolean {
  if (el.kind === 'sticky') {
    return x >= el.x && x <= el.x + el.width && y >= el.y && y <= el.y + el.height;
  }
  if (el.kind === 'rect' || el.kind === 'ellipse') {
    const rx = el.width >= 0 ? el.x : el.x + el.width;
    const ry = el.height >= 0 ? el.y : el.y + el.height;
    const rw = Math.abs(el.width);
    const rh = Math.abs(el.height);
    return x >= rx - 8 && x <= rx + rw + 8 && y >= ry - 8 && y <= ry + rh + 8;
  }
  if (el.kind === 'pen') {
    return el.points.some((pt) => Math.hypot(pt.x - x, pt.y - y) <= 12);
  }
  const x1 = el.x;
  const y1 = el.y;
  const x2 = el.x + el.width;
  const y2 = el.y + el.height;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(x - x1, y - y1) <= 10;
  const t = clamp(((x - x1) * dx + (y - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(x - projX, y - projY) <= 12;
}

export const WhiteboardStage: React.FC<WhiteboardStageProps> = ({
  roomTitle,
  currentUserId,
  currentUserName,
  elements,
  onAddElement,
  onUpdateElement,
  onDeleteElement,
  onClearBoard,
  onSaveSnapshot,
  onClose,
  onNotify,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<WhiteboardTool>('pen');
  const [inkColor, setInkColor] = useState<string>(WHITEBOARD_INK_COLORS[1].hex);
  const [stickyColor, setStickyColor] = useState<string>(WHITEBOARD_STICKY_COLORS[0].hex);
  const [strokeWidth, setStrokeWidth] = useState<number>(4);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingStickyId, setEditingStickyId] = useState<string | null>(null);
  const [stickyDraftTexts, setStickyDraftTexts] = useState<Record<string, string>>({});
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [draft, setDraft] = useState<DraftDrawing | null>(null);

  const dragStateRef = useRef<{
    elementId: string;
    startPointerX: number;
    startPointerY: number;
    origX: number;
    origY: number;
    lastEmitAt: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const [dragOverrides, setDragOverrides] = useState<Record<string, { x: number; y: number }>>({});

  const textEmitTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    return () => {
      Object.values(textEmitTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    };
  }, []);

  // Clear selection if selected element disappears from authoritative room state
  useEffect(() => {
    if (selectedId && !elements.some((el) => el.id === selectedId)) {
      setSelectedId(null);
      if (editingStickyId === selectedId) {
        setEditingStickyId(null);
      }
    }
  }, [editingStickyId, elements, selectedId]);

  const myLastElement = useMemo(() => {
    for (let i = elements.length - 1; i >= 0; i -= 1) {
      if (elements[i].authorId === currentUserId) {
        return elements[i];
      }
    }
    return null;
  }, [currentUserId, elements]);

  const selectedElement = useMemo(
    () => (selectedId ? elements.find((el) => el.id === selectedId) || null : null),
    [elements, selectedId]
  );

  const mapPointerToBoard = useCallback((clientX: number, clientY: number): WhiteboardPoint => {
    const safeX = Number.isFinite(clientX) ? clientX : 0;
    const safeY = Number.isFinite(clientY) ? clientY : 0;
    const svg = svgRef.current;
    if (!svg) {
      return {
        x: clamp(safeX, 0, WHITEBOARD_WIDTH),
        y: clamp(safeY, 0, WHITEBOARD_HEIGHT),
      };
    }
    const rect = svg.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return {
        x: clamp(safeX, 0, WHITEBOARD_WIDTH),
        y: clamp(safeY, 0, WHITEBOARD_HEIGHT),
      };
    }
    return {
      x: clamp(((safeX - rect.left) / rect.width) * WHITEBOARD_WIDTH, 0, WHITEBOARD_WIDTH),
      y: clamp(((safeY - rect.top) / rect.height) * WHITEBOARD_HEIGHT, 0, WHITEBOARD_HEIGHT),
    };
  }, []);

  const handleBoardPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    setConfirmingClear(false);

    const pt = mapPointerToBoard(e.clientX, e.clientY);

    if (tool === 'select') {
      // Find topmost hit element
      let hit: WhiteboardElement | null = null;
      for (let i = elements.length - 1; i >= 0; i -= 1) {
        const candidate = elements[i];
        const pos = dragOverrides[candidate.id];
        const effective =
          pos && candidate.kind !== 'pen'
            ? { ...candidate, x: pos.x, y: pos.y }
            : candidate;
        if (hitTestShape(effective, pt.x, pt.y)) {
          hit = effective;
          break;
        }
      }

      if (!hit) {
        setSelectedId(null);
        setEditingStickyId(null);
        return;
      }

      setSelectedId(hit.id);
      if (hit.kind !== 'sticky') {
        setEditingStickyId(null);
      }

      if (hit.kind !== 'pen') {
        dragStateRef.current = {
          elementId: hit.id,
          startPointerX: pt.x,
          startPointerY: pt.y,
          origX: hit.x,
          origY: hit.y,
          lastEmitAt: 0,
          lastX: hit.x,
          lastY: hit.y,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore in jsdom
        }
      }
      return;
    }

    if (tool === 'sticky') {
      const width = 220;
      const height = 160;
      const x = clamp(pt.x - width / 2, 16, WHITEBOARD_WIDTH - width - 16);
      const y = clamp(pt.y - height / 2, 16, WHITEBOARD_HEIGHT - height - 16);
      const id = makeElementId('sticky');
      onAddElement({
        id,
        kind: 'sticky',
        x,
        y,
        width,
        height,
        text: '',
        color: stickyColor,
      });
      setSelectedId(id);
      setEditingStickyId(id);
      setStickyDraftTexts((prev) => ({ ...prev, [id]: '' }));
      setTool('select');
      return;
    }

    setSelectedId(null);
    setEditingStickyId(null);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore in jsdom
    }

    if (tool === 'pen') {
      setDraft({
        id: makeElementId('pen'),
        kind: 'pen',
        points: [pt],
        color: inkColor,
        strokeWidth,
      });
      return;
    }

    if (tool === 'rect' || tool === 'ellipse' || tool === 'line') {
      setDraft({
        id: makeElementId(tool),
        kind: tool,
        startX: pt.x,
        startY: pt.y,
        currentX: pt.x,
        currentY: pt.y,
        color: inkColor,
        strokeWidth,
      });
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = mapPointerToBoard(e.clientX, e.clientY);

    if (dragStateRef.current) {
      const drag = dragStateRef.current;
      const nextX = clamp(drag.origX + (pt.x - drag.startPointerX), -100, WHITEBOARD_WIDTH - 40);
      const nextY = clamp(drag.origY + (pt.y - drag.startPointerY), -100, WHITEBOARD_HEIGHT - 40);
      drag.lastX = nextX;
      drag.lastY = nextY;

      setDragOverrides((prev) => ({
        ...prev,
        [drag.elementId]: { x: nextX, y: nextY },
      }));

      const now = Date.now();
      if (now - drag.lastEmitAt >= 65) {
        drag.lastEmitAt = now;
        onUpdateElement(drag.elementId, { x: nextX, y: nextY });
      }
      return;
    }

    if (!draft) return;

    if (draft.kind === 'pen') {
      const prevPt = draft.points[draft.points.length - 1];
      if (prevPt && Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y) < 3) {
        return;
      }
      if (draft.points.length >= 595) return;
      setDraft({
        ...draft,
        points: [...draft.points, pt],
      });
      return;
    }

    setDraft({
      ...draft,
      currentX: pt.x,
      currentY: pt.y,
    });
  };

  const commitDraftOrDrag = (e?: React.PointerEvent<SVGSVGElement>) => {
    if (e) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    if (dragStateRef.current) {
      const drag = dragStateRef.current;
      dragStateRef.current = null;
      if (drag.lastX !== drag.origX || drag.lastY !== drag.origY) {
        onUpdateElement(drag.elementId, { x: drag.lastX, y: drag.lastY });
      }
      setDragOverrides((prev) => {
        const next = { ...prev };
        delete next[drag.elementId];
        return next;
      });
      return;
    }

    if (!draft) return;

    if (draft.kind === 'pen') {
      onAddElement({
        id: draft.id,
        kind: 'pen',
        points: draft.points,
        color: draft.color,
        strokeWidth: draft.strokeWidth,
      });
    } else {
      const width = draft.currentX - draft.startX;
      const height = draft.currentY - draft.startY;
      const distance = Math.hypot(width, height);
      const finalWidth = distance < 6 ? (draft.kind === 'line' ? 96 : 110) : width;
      const finalHeight = distance < 6 ? (draft.kind === 'line' ? 0 : 76) : height;

      onAddElement({
        id: draft.id,
        kind: draft.kind,
        x: draft.startX,
        y: draft.startY,
        width: finalWidth,
        height: finalHeight,
        color: draft.color,
        strokeWidth: draft.strokeWidth,
      });
    }

    setDraft(null);
  };

  const handleStickyTextChange = (elementId: string, nextValue: string) => {
    const bounded = nextValue.slice(0, 280);
    setStickyDraftTexts((prev) => ({ ...prev, [elementId]: bounded }));
    if (textEmitTimersRef.current[elementId]) {
      window.clearTimeout(textEmitTimersRef.current[elementId]);
    }
    textEmitTimersRef.current[elementId] = window.setTimeout(() => {
      onUpdateElement(elementId, { text: bounded });
      delete textEmitTimersRef.current[elementId];
    }, 180);
  };

  const handleUndo = () => {
    if (!myLastElement) return;
    onDeleteElement(myLastElement.id);
  };

  const handleCreateMindMapTemplate = () => {
    const rootId = makeElementId('sticky');
    const b1Id = makeElementId('sticky');
    const b2Id = makeElementId('sticky');
    const l1Id = makeElementId('line');
    const l2Id = makeElementId('line');

    const rootX = 490;
    const rootY = 280;
    const width = 220;
    const height = 140;

    onAddElement({
      id: rootId,
      kind: 'sticky',
      x: rootX,
      y: rootY,
      width,
      height,
      text: 'Central Goal / Topic',
      color: '#BAE6FD',
    });

    const b1X = rootX - 300;
    const b1Y = rootY - 70;
    onAddElement({
      id: b1Id,
      kind: 'sticky',
      x: b1X,
      y: b1Y,
      width: 200,
      height: 120,
      text: 'Initiatives & Milestones',
      color: '#BBF7D0',
    });
    onAddElement({
      id: l1Id,
      kind: 'line',
      x: rootX,
      y: rootY + height / 2,
      width: b1X + 200 - rootX,
      height: b1Y + 60 - (rootY + height / 2),
      color: '#34D399',
      strokeWidth: 3,
    });

    const b2X = rootX + 320;
    const b2Y = rootY + 60;
    onAddElement({
      id: b2Id,
      kind: 'sticky',
      x: b2X,
      y: b2Y,
      width: 200,
      height: 120,
      text: 'Action Items & Deliverables',
      color: '#FEF08A',
    });
    onAddElement({
      id: l2Id,
      kind: 'line',
      x: rootX + width,
      y: rootY + height / 2,
      width: b2X - (rootX + width),
      height: b2Y + 60 - (rootY + height / 2),
      color: '#FBBF24',
      strokeWidth: 3,
    });

    setSelectedId(rootId);
    onNotify?.('Mind Map Created', 'Generated central topic and connected branch stickies.', 'success');
  };

  const handleBranchSticky = (parentSticky: WhiteboardElement) => {
    if (parentSticky.kind !== 'sticky') return;
    const childId = makeElementId('sticky');
    const lineId = makeElementId('line');

    const childX = clamp(parentSticky.x + parentSticky.width + 60, 20, WHITEBOARD_WIDTH - 220);
    const childY = clamp(parentSticky.y + (Math.random() * 80 - 40), 20, WHITEBOARD_HEIGHT - 160);

    onAddElement({
      id: childId,
      kind: 'sticky',
      x: childX,
      y: childY,
      width: 200,
      height: 120,
      text: 'Sub-topic / Idea',
      color: stickyColor,
    });

    onAddElement({
      id: lineId,
      kind: 'line',
      x: parentSticky.x + parentSticky.width,
      y: parentSticky.y + parentSticky.height / 2,
      width: childX - (parentSticky.x + parentSticky.width),
      height: childY + 60 - (parentSticky.y + parentSticky.height / 2),
      color: inkColor || '#38BDF8',
      strokeWidth: 3,
    });

    setSelectedId(childId);
    setEditingStickyId(childId);
    setStickyDraftTexts((prev) => ({ ...prev, [childId]: 'Sub-topic / Idea' }));
  };

  const handleExportPng = async () => {
    setExportingPng(true);
    try {
      const result = await exportWhiteboardToPng(elements, roomTitle);
      if (result.ok) {
        onNotify?.('Whiteboard Exported', `Downloaded ${result.filename}.`, 'success');
      } else {
        onNotify?.('Export Failed', 'Unable to generate PNG image in this browser.', 'error');
      }
    } finally {
      setExportingPng(false);
    }
  };

  const handlePaletteSelect = (hex: string, isStickyPalette: boolean) => {
    if (isStickyPalette) {
      setStickyColor(hex);
      if (selectedElement?.kind === 'sticky') {
        onUpdateElement(selectedElement.id, { color: hex });
      }
    } else {
      setInkColor(hex);
      if (selectedElement && selectedElement.kind !== 'sticky') {
        onUpdateElement(selectedElement.id, { color: hex });
      }
    }
  };

  const showStickyPalette = tool === 'sticky' || selectedElement?.kind === 'sticky';

  const toolButtons: Array<{
    id: WhiteboardTool;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'select', label: 'Select', icon: <MousePointer2 className="h-3.5 w-3.5" /> },
    { id: 'pen', label: 'Pen', icon: <Pen className="h-3.5 w-3.5" /> },
    { id: 'rect', label: 'Rectangle', icon: <Square className="h-3.5 w-3.5" /> },
    { id: 'ellipse', label: 'Ellipse', icon: <Circle className="h-3.5 w-3.5" /> },
    { id: 'line', label: 'Line', icon: <Minus className="h-3.5 w-3.5 -rotate-45" /> },
    { id: 'sticky', label: 'Sticky Note', icon: <StickyNote className="h-3.5 w-3.5" /> },
  ];

  return (
    <section
      aria-label="Collaborative Room Whiteboard"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B0F1A]/95 shadow-2xl"
    >
      {/* Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0E1424]/95 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#12182B] p-1">
            {toolButtons.map((btn) => {
              const active = tool === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setTool(btn.id)}
                  aria-label={btn.label}
                  aria-pressed={active}
                  title={btn.label}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {btn.icon}
                  <span className="hidden xl:inline">{btn.label}</span>
                </button>
              );
            })}
          </div>

          {/* Color Palette */}
          <div
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-2 py-1.5"
            role="group"
            aria-label={showStickyPalette ? 'Sticky note color' : 'Ink color'}
          >
            {(showStickyPalette ? WHITEBOARD_STICKY_COLORS : WHITEBOARD_INK_COLORS).map((swatch) => {
              const SWATCH_CLASS_MAP: Record<string, string> = {
                '#E2E8F0': 'bg-[#E2E8F0]',
                '#38BDF8': 'bg-[#38BDF8]',
                '#818CF8': 'bg-[#818CF8]',
                '#34D399': 'bg-[#34D399]',
                '#FBBF24': 'bg-[#FBBF24]',
                '#FB7185': 'bg-[#FB7185]',
                '#FEF08A': 'bg-[#FEF08A]',
                '#BAE6FD': 'bg-[#BAE6FD]',
                '#BBF7D0': 'bg-[#BBF7D0]',
                '#FBCFE8': 'bg-[#FBCFE8]',
                '#DDD6FE': 'bg-[#DDD6FE]',
              };
              const currentColor =
                selectedElement && (selectedElement.kind === 'sticky') === showStickyPalette
                  ? selectedElement.color
                  : showStickyPalette
                    ? stickyColor
                    : inkColor;
              const selected = currentColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => handlePaletteSelect(swatch.hex, showStickyPalette)}
                  aria-label={`Color ${swatch.label}`}
                  aria-pressed={selected}
                  title={swatch.label}
                  className={`h-5 w-5 rounded-md border transition-transform shrink-0 ${
                    SWATCH_CLASS_MAP[swatch.hex] || 'bg-slate-200'
                  } ${
                    selected
                      ? 'scale-110 border-white ring-2 ring-cyan-400/70'
                      : 'border-white/20 hover:scale-105'
                  }`}
                />
              );
            })}
          </div>

          {/* Stroke Width */}
          {!showStickyPalette && (
            <div
              className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#12182B] p-1"
              role="group"
              aria-label="Stroke width"
            >
              {WHITEBOARD_STROKE_WIDTHS.map((sw) => {
                const active = strokeWidth === sw.value;
                return (
                  <button
                    key={sw.value}
                    type="button"
                    onClick={() => setStrokeWidth(sw.value)}
                    aria-label={`Stroke ${sw.label}`}
                    aria-pressed={active}
                    className={`h-7 min-w-[28px] rounded-md px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {sw.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-1.5 font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            {elements.length} {elements.length === 1 ? 'item' : 'items'}
          </span>

          <button
            type="button"
            onClick={handleCreateMindMapTemplate}
            aria-label="Generate Mind Map Template"
            title="Create central topic with connected branches"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-600/20 px-2.5 text-xs font-medium text-cyan-100 hover:bg-cyan-600/30 transition-colors whitespace-nowrap shrink-0"
          >
            <Network className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden md:inline">Mind Map</span>
          </button>

          {selectedElement?.kind === 'sticky' && (
            <button
              type="button"
              onClick={() => handleBranchSticky(selectedElement)}
              aria-label="Add connected branch sticky note"
              title="Add connected branch node to selected sticky note"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-600/20 px-2.5 text-xs font-medium text-indigo-100 hover:bg-indigo-600/30 transition-colors whitespace-nowrap shrink-0"
            >
              <Network className="h-3.5 w-3.5 text-indigo-300" />
              <span>+ Branch</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleUndo}
            disabled={!myLastElement}
            aria-label="Undo last stroke"
            title="Undo your last element"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#12182B] px-2.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          {selectedElement && (
            <button
              type="button"
              onClick={() => onDeleteElement(selectedElement.id)}
              aria-label="Delete selected element"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}

          {confirmingClear ? (
            <div className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/70 px-2 py-1">
              <span className="text-[11px] text-rose-200 whitespace-nowrap">Clear all?</span>
              <button
                type="button"
                onClick={() => {
                  onClearBoard();
                  setConfirmingClear(false);
                }}
                className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500 whitespace-nowrap"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="rounded px-1.5 py-0.5 text-[11px] text-slate-300 hover:text-white whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              disabled={elements.length === 0}
              aria-label="Clear board"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#12182B] px-2.5 text-xs font-medium text-slate-200 hover:bg-rose-500/15 hover:border-rose-500/30 hover:text-rose-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSaveSnapshot}
            disabled={elements.length === 0}
            aria-label="Save board snapshot"
            title="Save snapshot to browser storage"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#12182B] px-2.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden md:inline">Save</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={exportingPng}
            aria-label="Export PNG"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-600/20 px-2.5 text-xs font-medium text-indigo-100 hover:bg-indigo-600/30 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{exportingPng ? 'Exporting...' : 'PNG'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close whiteboard"
            title="Close whiteboard"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#12182B] text-slate-300 hover:bg-white/10 hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive Normalized 1200x720 Canvas Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#070B14] p-2 sm:p-3">
        <div className="relative aspect-[5/3] max-h-full w-full max-w-full overflow-hidden rounded-xl border border-white/10 bg-[#0B0F1A] shadow-inner">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WHITEBOARD_WIDTH} ${WHITEBOARD_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            data-testid="whiteboard-canvas"
            onPointerDown={handleBoardPointerDown}
            onPointerMove={handleBoardPointerMove}
            onPointerUp={commitDraftOrDrag}
            onPointerCancel={commitDraftOrDrag}
            className={`h-full w-full touch-none select-none ${
              tool === 'select' ? 'cursor-default' : tool === 'sticky' ? 'cursor-copy' : 'cursor-crosshair'
            }`}
          >
            <defs>
              <pattern
                id="nexora-wb-grid"
                width="40"
                height="40"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.08)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            <rect
              x="0"
              y="0"
              width={WHITEBOARD_WIDTH}
              height={WHITEBOARD_HEIGHT}
              fill="url(#nexora-wb-grid)"
            />

            {elements.map((el) => {
              const override = dragOverrides[el.id];
              const isSelected = selectedId === el.id;

              if (el.kind === 'pen') {
                return (
                  <g key={el.id}>
                    <path
                      d={buildSmoothPenPath(el.points)}
                      fill="none"
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {isSelected && el.points.length > 0 && (
                      <circle
                        cx={el.points[0].x}
                        cy={el.points[0].y}
                        r={8}
                        fill="none"
                        stroke="#22D3EE"
                        strokeWidth={2}
                        strokeDasharray="3 3"
                      />
                    )}
                  </g>
                );
              }

              if (el.kind === 'rect') {
                const effX = override ? override.x : el.x;
                const effY = override ? override.y : el.y;
                const rx = el.width >= 0 ? effX : effX + el.width;
                const ry = el.height >= 0 ? effY : effY + el.height;
                const rw = Math.abs(el.width);
                const rh = Math.abs(el.height);
                return (
                  <g key={el.id}>
                    <rect
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rh}
                      rx={8}
                      fill={`${el.color}18`}
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                    />
                    {isSelected && (
                      <rect
                        x={rx - 6}
                        y={ry - 6}
                        width={rw + 12}
                        height={rh + 12}
                        rx={10}
                        fill="none"
                        stroke="#22D3EE"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                      />
                    )}
                  </g>
                );
              }

              if (el.kind === 'ellipse') {
                const effX = override ? override.x : el.x;
                const effY = override ? override.y : el.y;
                const rx = el.width >= 0 ? effX : effX + el.width;
                const ry = el.height >= 0 ? effY : effY + el.height;
                const rw = Math.abs(el.width);
                const rh = Math.abs(el.height);
                return (
                  <g key={el.id}>
                    <ellipse
                      cx={rx + rw / 2}
                      cy={ry + rh / 2}
                      rx={Math.max(1, rw / 2)}
                      ry={Math.max(1, rh / 2)}
                      fill={`${el.color}18`}
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                    />
                    {isSelected && (
                      <rect
                        x={rx - 6}
                        y={ry - 6}
                        width={rw + 12}
                        height={rh + 12}
                        rx={10}
                        fill="none"
                        stroke="#22D3EE"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                      />
                    )}
                  </g>
                );
              }

              if (el.kind === 'line') {
                const effX = override ? override.x : el.x;
                const effY = override ? override.y : el.y;
                return (
                  <g key={el.id}>
                    <line
                      x1={effX}
                      y1={effY}
                      x2={effX + el.width}
                      y2={effY + el.height}
                      stroke={el.color}
                      strokeWidth={el.strokeWidth}
                      strokeLinecap="round"
                    />
                    {isSelected && (
                      <>
                        <circle cx={effX} cy={effY} r={5} fill="#22D3EE" />
                        <circle
                          cx={effX + el.width}
                          cy={effY + el.height}
                          r={5}
                          fill="#22D3EE"
                        />
                      </>
                    )}
                  </g>
                );
              }

              if (el.kind !== 'sticky') {
                return null;
              }

              // Sticky Note
              const effX = override ? override.x : el.x;
              const effY = override ? override.y : el.y;
              const isEditing = editingStickyId === el.id;
              const displayedText =
                stickyDraftTexts[el.id] !== undefined ? stickyDraftTexts[el.id] : el.text;

              return (
                <g key={el.id}>
                  <rect
                    x={effX}
                    y={effY}
                    width={el.width}
                    height={el.height}
                    rx={12}
                    fill={el.color}
                    stroke={isSelected ? '#22D3EE' : 'rgba(15, 23, 42, 0.22)'}
                    strokeWidth={isSelected ? 3 : 1.5}
                  />
                  <foreignObject
                    x={effX}
                    y={effY}
                    width={el.width}
                    height={el.height}
                  >
                    <div
                      onDoubleClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedId(el.id);
                        setEditingStickyId(el.id);
                      }}
                      className="flex h-full w-full flex-col justify-between p-2.5 text-slate-900"
                    >
                      <div className="flex items-center justify-between gap-1 border-b border-slate-900/10 pb-1 text-[11px] font-semibold text-slate-800/75">
                        <span className="truncate">{el.authorName || currentUserName}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onPointerDown={(ev) => ev.stopPropagation()}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              handleBranchSticky(el);
                            }}
                            title="Add connected branch node"
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-indigo-950 bg-indigo-500/20 hover:bg-indigo-500/30 transition-colors"
                          >
                            + Branch
                          </button>
                          <button
                            type="button"
                            onPointerDown={(ev) => ev.stopPropagation()}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedId(el.id);
                              setEditingStickyId(isEditing ? null : el.id);
                            }}
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 hover:bg-slate-900/10"
                          >
                            {isEditing ? 'Done' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            aria-label="Remove sticky note"
                            onPointerDown={(ev) => ev.stopPropagation()}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              onDeleteElement(el.id);
                            }}
                            className="rounded p-0.5 text-slate-700 hover:bg-slate-900/10 hover:text-rose-700"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={displayedText}
                          maxLength={280}
                          placeholder="Write note..."
                          onPointerDown={(ev) => ev.stopPropagation()}
                          onChange={(ev) => handleStickyTextChange(el.id, ev.target.value)}
                          onBlur={() => setEditingStickyId(null)}
                          className="mt-1.5 flex-1 resize-none bg-transparent text-[13px] font-medium leading-snug text-slate-900 placeholder:text-slate-700/50 focus:outline-none"
                        />
                      ) : (
                        <div
                          onPointerDown={(ev) => {
                            if (tool === 'select') return;
                            ev.stopPropagation();
                            setSelectedId(el.id);
                            setEditingStickyId(el.id);
                          }}
                          className="mt-1.5 flex-1 overflow-hidden whitespace-pre-wrap break-words text-[13px] font-medium leading-snug text-slate-900"
                        >
                          {displayedText || (
                            <span className="italic text-slate-700/60">Double-click to edit...</span>
                          )}
                        </div>
                      )}
                    </div>
                  </foreignObject>
                </g>
              );
            })}

            {/* Live Active Draft Preview */}
            {draft?.kind === 'pen' && (
              <path
                d={buildSmoothPenPath(draft.points)}
                fill="none"
                stroke={draft.color}
                strokeWidth={draft.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.9}
              />
            )}
            {draft?.kind === 'rect' && (
              <rect
                x={draft.currentX >= draft.startX ? draft.startX : draft.currentX}
                y={draft.currentY >= draft.startY ? draft.startY : draft.currentY}
                width={Math.abs(draft.currentX - draft.startX)}
                height={Math.abs(draft.currentY - draft.startY)}
                rx={8}
                fill={`${draft.color}18`}
                stroke={draft.color}
                strokeWidth={draft.strokeWidth}
                strokeDasharray="6 4"
              />
            )}
            {draft?.kind === 'ellipse' && (
              <ellipse
                cx={(draft.startX + draft.currentX) / 2}
                cy={(draft.startY + draft.currentY) / 2}
                rx={Math.max(1, Math.abs(draft.currentX - draft.startX) / 2)}
                ry={Math.max(1, Math.abs(draft.currentY - draft.startY) / 2)}
                fill={`${draft.color}18`}
                stroke={draft.color}
                strokeWidth={draft.strokeWidth}
                strokeDasharray="6 4"
              />
            )}
            {draft?.kind === 'line' && (
              <line
                x1={draft.startX}
                y1={draft.startY}
                x2={draft.currentX}
                y2={draft.currentY}
                stroke={draft.color}
                strokeWidth={draft.strokeWidth}
                strokeLinecap="round"
                strokeDasharray="6 4"
              />
            )}
          </svg>

          {elements.length === 0 && !draft && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rounded-xl border border-white/10 bg-[#0D1221]/80 px-4 py-2.5 text-center backdrop-blur-sm">
                <p className="text-xs font-medium text-slate-200">
                  Shared Room Whiteboard Ready
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Sketch with Pen, drop Shapes or Sticky Notes — changes sync live for everyone.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
