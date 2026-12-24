import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { networkInterfaces } from 'node:os';

const plugin = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
if (!/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+$/.test(plugin.package) || plugin.package.startsWith('dev.')) throw new Error('Invalid plugin package');

export default (phase) => {
  const development = phase === PHASE_DEVELOPMENT_SERVER;
  const localAddresses = development
    ? Object.values(networkInterfaces()).flat().filter(({ family }) => family === 'IPv4').map(({ address }) => address)
    : [];
  const localSdkEntry = resolve(process.cwd(), '../../SharexSDK/src/SharexSDK.js');
  return {
    agentRules: false,
    ...(development ? {} : { output: 'export', basePath: `/SharexApp/${plugin.package.replaceAll('.', '-')}` }),
    ...(development ? { allowedDevOrigins: ['localhost', ...localAddresses] } : {}),
    trailingSlash: true,
    images: { unoptimized: true },
    transpilePackages: ['sharex-sdk'],
    ...(development && existsSync(localSdkEntry) ? {
      turbopack: {
        root: resolve(process.cwd(), '../..'),
        resolveAlias: { 'sharex-sdk': '../../SharexSDK/src/SharexSDK.js' },
      },
    } : {}),
  };
};
