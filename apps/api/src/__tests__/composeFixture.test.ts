import { describe, expect, it } from 'vitest';
import { read, serviceBlock, servicesOnProfile, splitServiceBlocks } from './composeFixture';

const sample = [
  'services:',
  '  db:',
  '    profiles: [dev, deploy]',
  '  api:',
  '    profiles: [deploy]',
  '',
  'volumes:',
  '  apidata:',
  '',
].join('\n');

describe('composeFixture', () => {
  it('splits only the services section into per-service blocks', () => {
    const blocks = splitServiceBlocks(sample);
    expect(blocks.some((block) => block.startsWith('db:'))).toBe(true);
    expect(blocks.some((block) => block.includes('apidata'))).toBe(false);
  });

  it('returns a service block by name or an empty string', () => {
    expect(serviceBlock(sample, 'api')).toContain('profiles: [deploy]');
    expect(serviceBlock(sample, 'missing')).toBe('');
  });

  it('lists services on a profile', () => {
    expect(servicesOnProfile(sample, 'deploy')).toEqual(['db', 'api']);
    expect(servicesOnProfile(sample, 'dev')).toEqual(['db']);
  });

  it('returns no blocks content for text without a services section', () => {
    expect(servicesOnProfile('nothing here', 'dev')).toEqual([]);
  });

  it('reads files relative to the api root', () => {
    expect(read('package.json')).toContain('@futmeet/api');
  });
});
