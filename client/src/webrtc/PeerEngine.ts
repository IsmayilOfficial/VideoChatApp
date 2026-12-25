import { ConnectionQualityMetrics, ConnectionQualityTier } from '../types/nexora';

export interface PeerEngineCallbacks {
  onSignalSdp: (sdp: RTCSessionDescriptionInit) => void;
  onIceCandidate: (candidate: RTCIceCandidateInit) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
  onQualityUpdate?: (metrics: ConnectionQualityMetrics) => void;
}

export class PeerEngine {
  private pc: RTCPeerConnection;
  private polite: boolean;
  private makingOffer = false;
  private ignoreOffer = false;
  private isSettingRemoteAnswerPending = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private remoteStream: MediaStream;
  private callbacks: PeerEngineCallbacks;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private lastBytesReceived = 0;
  private lastStatsTimestamp = 0;
  private destroyed = false;

  constructor(options: {
    iceServers: RTCIceServer[];
    polite: boolean;
    localStream?: MediaStream | null;
    callbacks: PeerEngineCallbacks;
  }) {
    this.polite = options.polite;
    this.callbacks = options.callbacks;
    this.remoteStream = new MediaStream();

    this.pc = new RTCPeerConnection({
      iceServers: options.iceServers,
    });

    if (options.localStream) {
      for (const track of options.localStream.getTracks()) {
        this.pc.addTrack(track, options.localStream);
      }
    }

    this.pc.onicecandidate = (event) => {
      if (event.candidate && !this.destroyed) {
        this.callbacks.onIceCandidate(event.candidate.toJSON());
      }
    };

    this.pc.ontrack = (event) => {
      if (this.destroyed) return;
      if (event.streams && event.streams[0]) {
        for (const track of event.streams[0].getTracks()) {
          if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
            this.remoteStream.addTrack(track);
          }
        }
      } else if (event.track) {
        if (!this.remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      this.callbacks.onRemoteStream(this.remoteStream);
    };

    this.pc.onnegotiationneeded = async () => {
      await this.createAndSendOffer();
    };

    this.pc.onconnectionstatechange = () => {
      if (!this.destroyed) {
        this.callbacks.onConnectionStateChange(this.pc.connectionState);
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      if (this.destroyed) return;
      if (this.pc.iceConnectionState === 'failed') {
        this.pc.restartIce?.();
      }
    };

    if (this.callbacks.onQualityUpdate) {
      this.statsTimer = setInterval(() => {
        void this.sampleStats();
      }, 2500);
    }
  }

  async createAndSendOffer(): Promise<void> {
    if (this.destroyed) return;
    try {
      this.makingOffer = true;
      await this.pc.setLocalDescription();
      if (this.pc.localDescription) {
        this.callbacks.onSignalSdp(this.pc.localDescription.toJSON());
      }
    } catch (err) {
      console.warn('[PeerEngine] Negotiation offer error:', err);
    } finally {
      this.makingOffer = false;
    }
  }

  async handleRemoteSdp(description: RTCSessionDescriptionInit): Promise<void> {
    if (this.destroyed) return;
    try {
      const readyForOffer =
        !this.makingOffer &&
        (this.pc.signalingState === 'stable' || this.isSettingRemoteAnswerPending);
      const offerCollision = description.type === 'offer' && !readyForOffer;

      this.ignoreOffer = !this.polite && offerCollision;
      if (this.ignoreOffer) {
        return;
      }

      this.isSettingRemoteAnswerPending = description.type === 'answer';
      await this.pc.setRemoteDescription(new RTCSessionDescription(description));
      this.isSettingRemoteAnswerPending = false;

      await this.flushPendingCandidates();

      if (description.type === 'offer') {
        await this.pc.setLocalDescription();
        if (this.pc.localDescription) {
          this.callbacks.onSignalSdp(this.pc.localDescription.toJSON());
        }
      }
    } catch (err) {
      this.isSettingRemoteAnswerPending = false;
      console.warn('[PeerEngine] Remote SDP error:', err);
    }
  }

  async handleRemoteIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (this.destroyed) return;
    if (!this.pc.remoteDescription) {
      this.pendingCandidates.push(candidate);
      return;
    }
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (err) {
      if (!this.ignoreOffer) {
        console.warn('[PeerEngine] Failed adding ICE candidate:', err);
      }
    }
  }

  async replaceTrack(kind: 'audio' | 'video', newTrack: MediaStreamTrack | null, stream?: MediaStream): Promise<void> {
    if (this.destroyed) return;
    const sender =
      this.pc.getSenders().find((s) => s.track?.kind === kind) ||
      this.pc
        .getTransceivers?.()
        .find((t) => t.sender.track?.kind === kind || t.receiver.track?.kind === kind)?.sender;
    if (sender) {
      if (sender.track !== newTrack) {
        await sender.replaceTrack(newTrack);
      }
    } else if (newTrack && stream) {
      this.pc.addTrack(newTrack, stream);
    }
  }

  attachLocalStream(stream: MediaStream): void {
    if (this.destroyed) return;
    const senders = this.pc.getSenders();
    for (const track of stream.getTracks()) {
      const existing = senders.find((s) => s.track?.kind === track.kind);
      if (existing) {
        void existing.replaceTrack(track);
      } else {
        this.pc.addTrack(track, stream);
      }
    }
  }

  private async flushPendingCandidates(): Promise<void> {
    while (this.pendingCandidates.length > 0) {
      const candidate = this.pendingCandidates.shift();
      if (!candidate) continue;
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('[PeerEngine] Buffered ICE error:', err);
      }
    }
  }

  private async sampleStats(): Promise<void> {
    if (this.destroyed || !this.callbacks.onQualityUpdate) return;
    if (this.pc.connectionState !== 'connected') return;

    try {
      const stats = await this.pc.getStats();
      let rttMs: number | null = null;
      let packetsLost = 0;
      let packetsReceived = 0;
      let bytesReceived = 0;

      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && report.state === 'succeeded') {
          if (typeof report.currentRoundTripTime === 'number') {
            rttMs = Math.round(report.currentRoundTripTime * 1000);
          }
        }
        if (report.type === 'inbound-rtp') {
          packetsLost += Number(report.packetsLost || 0);
          packetsReceived += Number(report.packetsReceived || 0);
          bytesReceived += Number(report.bytesReceived || 0);
        }
      });

      const now = Date.now();
      let bitrateKbps: number | null = null;
      if (this.lastStatsTimestamp > 0 && bytesReceived >= this.lastBytesReceived) {
        const dtSec = (now - this.lastStatsTimestamp) / 1000;
        if (dtSec > 0) {
          bitrateKbps = Math.round(((bytesReceived - this.lastBytesReceived) * 8) / (dtSec * 1000));
        }
      }
      this.lastBytesReceived = bytesReceived;
      this.lastStatsTimestamp = now;

      const totalPackets = packetsLost + packetsReceived;
      const packetLossPct =
        totalPackets > 0 ? Number(((packetsLost / totalPackets) * 100).toFixed(1)) : 0;

      let tier: ConnectionQualityTier = 'good';
      if (rttMs !== null) {
        if (rttMs <= 80 && packetLossPct < 1.5) tier = 'excellent';
        else if (rttMs <= 180 && packetLossPct < 4) tier = 'good';
        else if (rttMs <= 320 && packetLossPct < 8) tier = 'fair';
        else tier = 'poor';
      }

      this.callbacks.onQualityUpdate({
        tier,
        rttMs,
        packetLossPct,
        bitrateKbps,
      });
    } catch {
      // Ignore stats polling failure
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.pendingCandidates = [];
    this.pc.onicecandidate = null;
    this.pc.ontrack = null;
    this.pc.onnegotiationneeded = null;
    this.pc.onconnectionstatechange = null;
    this.pc.oniceconnectionstatechange = null;
    this.pc.close();
    for (const track of this.remoteStream.getTracks()) {
      track.stop();
    }
  }
}
