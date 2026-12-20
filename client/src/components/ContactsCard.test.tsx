import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ContactEntry, PresenceInfo } from '../types/nexora';
import { ContactsCard } from './ContactsCard';

const sampleContacts: ContactEntry[] = [
  {
    userId: 'NX-ALIC-1001',
    name: 'Alice Chen',
    note: 'Staff Engineer',
    favorite: true,
    createdAt: 1000,
    updatedAt: 1000,
  },
  {
    userId: 'NX-BOBB-2002',
    name: 'Bob Patel',
    favorite: false,
    createdAt: 1000,
    updatedAt: 1000,
  },
  {
    userId: 'NX-CARA-3003',
    name: 'Cara Diaz',
    favorite: false,
    createdAt: 1000,
    updatedAt: 1000,
  },
];

const samplePresence: Record<string, PresenceInfo> = {
  'NX-ALIC-1001': { status: 'online', displayName: 'Alice Chen' },
  'NX-BOBB-2002': { status: 'in_call', displayName: 'Bob Patel' },
};

describe('ContactsCard', () => {
  it('displays live online, in call, and offline indicators and quick-dial triggers', () => {
    const onCall = vi.fn();
    const onToggleFavorite = vi.fn();
    const onRemoveContact = vi.fn();

    render(
      <ContactsCard
        contacts={sampleContacts}
        presenceMap={samplePresence}
        ownUserId="NX-SELF-9999"
        onCall={onCall}
        onSaveContact={vi.fn()}
        onRemoveContact={onRemoveContact}
        onToggleFavorite={onToggleFavorite}
      />
    );

    expect(screen.getByText(/2 online now/i)).toBeInTheDocument();
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByText('In Call')).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Call Alice Chen' }));
    expect(onCall).toHaveBeenCalledWith('NX-ALIC-1001');

    fireEvent.click(screen.getByRole('button', { name: 'Favorite Bob Patel' }));
    expect(onToggleFavorite).toHaveBeenCalledWith('NX-BOBB-2002');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Cara Diaz' }));
    expect(onRemoveContact).toHaveBeenCalledWith('NX-CARA-3003');
  });

  it('validates NEXORA Call ID and saves a new contact', () => {
    const onSaveContact = vi.fn();

    render(
      <ContactsCard
        contacts={[]}
        presenceMap={{}}
        ownUserId="NX-SELF-9999"
        onCall={vi.fn()}
        onSaveContact={onSaveContact}
        onRemoveContact={vi.fn()}
        onToggleFavorite={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Add Contact/i }));

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jordan Taylor' } });
    fireEvent.change(screen.getByLabelText('NEXORA Call ID'), { target: { value: 'invalid-id' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Contact/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/valid NEXORA ID/i);
    expect(onSaveContact).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('NEXORA Call ID'), {
      target: { value: 'nx-jord-4455' },
    });
    fireEvent.change(screen.getByLabelText('Role or Note (optional)'), {
      target: { value: 'Product Design' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Contact/i }));

    expect(onSaveContact).toHaveBeenCalledWith({
      userId: 'NX-JORD-4455',
      name: 'Jordan Taylor',
      note: 'Product Design',
    });
  });
});
