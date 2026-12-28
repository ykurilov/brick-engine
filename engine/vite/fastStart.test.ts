import { expect, it } from 'vitest';
import { fastStart } from './fastStart.mjs';

type Page = { html: string; tags: { attrs: Record<string, unknown> }[] };
type Inner = {
  configResolved(config: { base: string }): void;
  transformIndexHtml: { handler(html: string, context: { bundle: object }): Page };
};

function openPage(base: string): Page {
  const plugin = fastStart() as unknown as Inner;
  plugin.configResolved({ base });
  const styles = "@font-face{src:url(./letters-1.woff2)}.a{background:url('data:image/png;base64,AA')}";
  return plugin.transformIndexHtml.handler(`<link rel="stylesheet" crossorigin href="${base}assets/index-1.css">`, {
    bundle: {
      'assets/index-1.css': { type: 'asset', source: styles },
      'assets/rapier-1.wasm': { type: 'asset' },
      'assets/letters-1.woff2': { type: 'asset' },
      'assets/coin-1.ogg': { type: 'asset' },
    },
  });
}

it.each(['/', './', '/games/hills/'])('names the physics and the letters in the page itself, base %s', (base) => {
  expect(openPage(base).tags.map((tag) => tag.attrs.href)).toEqual([`${base}assets/rapier-1.wasm`, `${base}assets/letters-1.woff2`]);
});

it.each(['/', './', '/games/hills/'])('puts the styles inside of the page, and they still find their files, base %s', (base) => {
  const { html } = openPage(base);
  expect(html).not.toContain('<link');
  expect(html).toContain(`url(${base}assets/letters-1.woff2)`);
  expect(html).toContain("url('data:image/png;base64,AA')");
});
