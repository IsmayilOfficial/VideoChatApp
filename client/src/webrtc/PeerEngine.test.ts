import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PeerEngine } from './PeerEngine';

class MockRTCPeerConnection {
  connectionState: RTCPeerConnectionState = 'new';
  iceConnectionState: RTCIceConnectionState = 'new';
  signalingState: RTCSignalingState = 'stable';
  localDescription: RTCSessionDescription | null = null;
  remoteDescription: RTCSessionDescription | null = null;

  onicecandidate: ((ev: { candidate: RTCIceCandidate | null }) => void) | null = null;
  ontrack: ((ev: RTCTrackEvent) => void) | null = null;
  onnegotiationneeded: (() => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;

  addIceCandidate = vi.fn(async () => {});
  setLocalDescription = vi.fn(async () => {
    this.localDescription = {
      type: 'offer',
      sdp: 'mock-sdp',
      toJSON: () => ({ type: 'offer', sdp: 'mock-sdp' }),
    } as RTCSessionDescription;
  });
  setRemoteDescription = vi.fn(async (desc: RTCSessionDescription) => {
    this.remoteDescription = desc;
  });
  getSenders = vi.fn(() => []);
  addTrack = vi.fn();
  close = vi.fn();
}

describe('PeerEngine', () => {
  beforeEach(() => {
    (globalThis as unknown as { RTCPeerConnection: unknown }).RTCPeerConnection =
      MockRTCPeerConnection;
    (globalThis as unknown as { RTCSessionDescription: unknown }).RTCSessionDescription = function (
      init: RTCSessionDescriptionInit
    ) {
      return init;
    };
    (globalThis as unknown as { RTCIceCandidate: unknown }).RTCIceCandidate = function (
      init: RTCIceCandidateInit
    ) {
      return init;
    };
    (globalThis as unknown as { MediaStream: unknown }).MediaStream = class {
      private tracks: MediaStreamTrack[] = [];
      getTracks() {
        return this.tracks;
      }
      addTrack(t: MediaStreamTrack) {
        this.tracks.push(t);
      }
    };
  });

  it('buffers remote ICE candidates until remoteDescription is set and flushes them after SDP', async () => {
    const onSignalSdp = vi.fn();
    const engine = new PeerEngine({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      polite: true,
      callbacks: {
        onSignalSdp,
        onIceCandidate: vi.fn(),
        onRemoteStream: vi.fn(),
        onConnectionStateChange: vi.fn(),
      },
    });

    const internalPc = (engine as unknown as { pc: MockRTCPeerConnection }).pc;

    await engine.handleRemoteIceCandidate({ candidate: 'candidate:1 1 UDP 1 127.0.0.1 9000 typ host' });
    expect(internalPc.addIceCandidate).not.toHaveBeenCalled();

    await engine.handleRemoteSdp({ type: 'offer', sdp: 'v=0\r\n' });
    expect(internalPc.setRemoteDescription).toHaveBeenCalledTimes(1);
    expect(internalPc.addIceCandidate).toHaveBeenCalledTimes(1);
    expect(onSignalSdp).toHaveBeenCalledTimes(1);

    engine.destroy();
    expect(internalPc.close).toHaveBeenCalledTimes(1);
  });
});
