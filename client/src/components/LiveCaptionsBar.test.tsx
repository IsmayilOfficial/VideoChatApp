import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LiveCaptionsBar } from './LiveCaptionsBar';

describe('LiveCaptionsBar', () => {
  it('renders nothing when hidden or caption is empty', () => {
    const { container: hidden } = render(
      <LiveCaptionsBar
        visible={false}
        caption={{ speakerName: 'Alex', text: 'Hello world' }}
      />
    );
    expect(hidden.firstChild).toBeNull();

    const { container: empty } = render(<LiveCaptionsBar visible caption={null} />);
    expect(empty.firstChild).toBeNull();
  });

  it('renders active speaker name and italicized interim caption', () => {
    render(
      <LiveCaptionsBar
        visible
        listening
        caption={{ speakerName: 'Alex', text: 'Testing live captions', isInterim: true }}
      />
    );
    expect(screen.getByRole('status', { name: 'Live captions' })).toBeInTheDocument();
    expect(screen.getByText('Alex:')).toBeInTheDocument();
    const textEl = screen.getByText('Testing live captions');
    expect(textEl.className).toContain('italic');
  });

  it('renders translated caption text with language badge above original text', () => {
    render(
      <LiveCaptionsBar
        visible
        listening
        caption={{
          speakerName: 'Elena',
          text: 'Let us ship today.',
          translatedText: 'Lancemos hoy.',
          translationBadge: 'ES',
        }}
      />
    );
    expect(screen.getByText('Elena:')).toBeInTheDocument();
    expect(screen.getByText('ES')).toBeInTheDocument();
    expect(screen.getByText('Lancemos hoy.')).toBeInTheDocument();
    expect(screen.getByText('Let us ship today.')).toBeInTheDocument();
  });
});
