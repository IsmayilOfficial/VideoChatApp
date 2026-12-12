import { config } from '../config/env';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceConfigurationResponse {
  iceServers: IceServerEntry[];
  iceTransportPolicy: 'all' | 'relay';
  turnConfigured: boolean;
}

export function getIceConfiguration(): IceConfigurationResponse {
  const iceServers: IceServerEntry[] = [];

  if (config.stunUrls.length > 0) {
    iceServers.push({
      urls: config.stunUrls,
    });
  }

  let turnConfigured = false;
  if (config.turnUrl) {
    const turnUrls = config.turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter((u) => u.startsWith('turn:') || u.startsWith('turns:'));

    if (turnUrls.length > 0) {
      turnConfigured = true;
      const entry: IceServerEntry = {
        urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
      };
      if (config.turnUsername && config.turnCredential) {
        entry.username = config.turnUsername;
        entry.credential = config.turnCredential;
      }
      iceServers.push(entry);
    }
  }

  return {
    iceServers,
    iceTransportPolicy: 'all',
    turnConfigured,
  };
}
