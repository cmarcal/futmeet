import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const apiRoot = resolve(import.meta.dirname, '../../..');

export const read = (file: string): string => readFileSync(resolve(apiRoot, file), 'utf8');

export const splitServiceBlocks = (compose: string): string[] => {
  const servicesBlock = compose.split(/^services:\s*$/m)[1]?.split(/^volumes:/m)[0] ?? '';
  return servicesBlock.split(/^ {2}(?=[a-z]+:\s*$)/m);
};

export const serviceBlock = (compose: string, name: string): string =>
  splitServiceBlocks(compose).find((block) => block.startsWith(`${name}:`)) ?? '';

export const servicesOnProfile = (compose: string, profile: string): string[] =>
  splitServiceBlocks(compose)
    .filter((block) => new RegExp(`profiles:\\s*\\[[^\\]]*\\b${profile}\\b`).test(block))
    .map((block) => block.split(':')[0] as string);
