/**
 * GitHub gives up on a license file with any unusual wording. This reads those files, so that a
 * project is only turned away when its terms really are not open source.
 */
import type { Candidate } from './candidate.ts';
import { graphql, mapLimit } from './github.ts';

const MAX_LENGTH = 64 * 1024;

const FILES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENSE-MIT', 'LICENSE-APACHE'];

const RESTRICTED =
  /commons clause|non-?commercial|sustainable use|elastic license|business source|server side public|fair[- ]?(?:code|source)|functional source|additional (?:conditions|terms|restrictions)|supplemental terms|may not (?:be used|use|remove|provide|sell|offer)|not (?:permitted|allowed) to (?:use|sell)|prior written (?:consent|permission) .{0,60}(?:commercial|host)|commercial (?:use|purposes?) (?:requires?|is prohibited|is not)|must obtain a commercial|all rights reserved\.?\s*(?:no part|unauthorized)|responsible ai license|proprietary|strictly prohibited|(?:alter|remove|change|obscure)\w{0,12}[^.]{0,60}branding/i;

const GRANTS: [string, RegExp][] = [
  ['MIT', /permission is hereby granted, free of charge, to any person obtaining a copy/i],
  ['Apache-2.0', /apache license,?\s+version 2\.0|licensed under the apache license/i],
  ['AGPL-3.0', /gnu affero general public license/i],
  ['GPL-3.0', /gnu general public license\s+version 3/i],
  ['MPL-2.0', /mozilla public license,?\s+version 2\.0/i],
  ['BSD-3-Clause', /redistribution and use in source and binary forms[\s\S]*neither the name/i],
];

export function recognizeLicense(text: string): string | null {
  // Strangers write these files, so their length and every repeat in the patterns are limited.
  if (text.length > MAX_LENGTH) return null;
  // The standard BSD and Apache texts contain phrases that would look like restrictions.
  const body = text
    .replace(/\s+/g, ' ')
    .replace(/neither the name.{0,600}?prior written permission\.?/gi, '')
    .replace(/you may not use this file except[^.]{0,200}\./gi, '')
    .replace(
      /provide additional or different license terms|additional terms or conditions|any additional terms|additional liability/gi,
      '',
    );
  // The full GPL family and Apache texts discuss extra terms at length, so only short files are checked for them.
  const grant = GRANTS.find(([, pattern]) => pattern.test(text))?.[0];
  if (!grant) return null;
  return RESTRICTED.test(body) ? null : grant;
}

export async function fillLicenses(candidates: readonly Candidate[]): Promise<number> {
  const unknown = candidates.filter((candidate) => !candidate.license || candidate.license === 'NOASSERTION');
  const batches = Array.from({ length: Math.ceil(unknown.length / 30) }, (_, i) => unknown.slice(i * 30, (i + 1) * 30));
  let filled = 0;
  await mapLimit(batches, 6, async (batch) => {
    const files = FILES.map((file, i) => `f${i}: object(expression: "HEAD:${file}") { ... on Blob { text } }`).join(' ');
    const repos = batch.map(({ repo }, i) => {
      const [owner = '', name = ''] = repo.split('/');
      return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${files} }`;
    });
    const data = await graphql<Record<string, Record<string, { text?: string | null } | null> | null>>(
      `query { ${repos.join('\n')} }`,
    );
    batch.forEach((candidate, i) => {
      const texts = Object.values(data[`r${i}`] ?? {}).flatMap((blob) => blob?.text ?? []);
      const found = texts.map(recognizeLicense);
      if (found.length === 0 || found.includes(null)) return;
      candidate.license = found[0] ?? null;
      filled++;
    });
  });
  return filled;
}
