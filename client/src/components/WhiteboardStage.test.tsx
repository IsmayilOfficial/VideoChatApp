import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WhiteboardStage } from './WhiteboardStage';
import { WhiteboardElement } from '../types/nexora';
import * as exportUtils from '../utils/whiteboardExport';

describe('WhiteboardStage', () => {
  const sampleElements: WhiteboardElement[] = [
    {
      id: 'pen_1',
      kind: 'pen',
      points: [
        { x: 50, y: 50 },
        { x: 120, y: 110 },
      ],
      color: '#38BDF8',
      strokeWidth: 4,
      authorId: 'NX-USER-1111',
      authorName: 'Alex Rivera',
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: 'sticky_1',
      kind: 'sticky',
      x: 240,
      y: 160,
      width: 220,
      height: 160,
      text: 'Finalize API rollout',
      color: '#FEF08A',
      authorId: 'NX-PEER-2222',
      authorName: 'Samira Chen',
      createdAt: 2000,
      updatedAt: 2000,
    },
  ];

  it('draws shapes, places sticky notes, supports undo, clear confirm, save, and PNG export', async () => {
    const onAddElement = vi.fn();
    const onUpdateElement = vi.fn();
    const onDeleteElement = vi.fn();
    const onClearBoard = vi.fn();
    const onSaveSnapshot = vi.fn();
    const onClose = vi.fn();
    const exportSpy = vi
      .spyOn(exportUtils, 'exportWhiteboardToPng')
      .mockResolvedValue({ ok: true, filename: 'nexora-whiteboard-sprint-2026.png' });

    render(
      <WhiteboardStage
        roomTitle="Sprint Sync"
        currentUserId="NX-USER-1111"
        currentUserName="Alex Rivera"
        elements={sampleElements}
        onAddElement={onAddElement}
        onUpdateElement={onUpdateElement}
        onDeleteElement={onDeleteElement}
        onClearBoard={onClearBoard}
        onSaveSnapshot={onSaveSnapshot}
        onClose={onClose}
      />
    );

    expect(screen.getByText('2 items')).toBeInTheDocument();
    expect(screen.getByText('Finalize API rollout')).toBeInTheDocument();

    // Draw a rectangle
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle' }));
    const canvas = screen.getByTestId('whiteboard-canvas');
    const dispatchPointer = (type: string, clientX: number, clientY: number, pointerId: number) => {
      const evt = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
      Object.defineProperty(evt, 'pointerId', { value: pointerId });
      Object.defineProperty(evt, 'pointerType', { value: 'mouse' });
      fireEvent(canvas, evt);
    };

    dispatchPointer('pointerdown', 100, 120, 1);
    dispatchPointer('pointermove', 300, 260, 1);
    dispatchPointer('pointerup', 300, 260, 1);

    expect(onAddElement).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'rect',
        x: 100,
        y: 120,
        width: 200,
        height: 140,
      })
    );

    // Place a sticky note
    fireEvent.click(screen.getByRole('button', { name: 'Sticky Note' }));
    dispatchPointer('pointerdown', 400, 320, 2);
    expect(onAddElement).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'sticky',
        width: 220,
        height: 160,
      })
    );

    // Undo deletes current user's own last element (pen_1), not Samira's sticky_1
    fireEvent.click(screen.getByRole('button', { name: 'Undo last stroke' }));
    expect(onDeleteElement).toHaveBeenCalledWith('pen_1');

    // Clear board uses inline confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Clear board' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onClearBoard).toHaveBeenCalledTimes(1);

    // Save snapshot
    fireEvent.click(screen.getByRole('button', { name: 'Save board snapshot' }));
    expect(onSaveSnapshot).toHaveBeenCalledTimes(1);

    // Export PNG
    fireEvent.click(screen.getByRole('button', { name: 'Export PNG' }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith(sampleElements, 'Sprint Sync');
    });

    exportSpy.mockRestore();
  });
});
