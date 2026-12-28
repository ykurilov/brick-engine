import { posix } from 'node:path';

/** Libraries change rarely: apart from the game they stay in the browser when the game is updated, and come side by side. */
const LIBRARIES = [
  ['three', /\/node_modules\/three\/(build|src)\//],
  ['react', /\/node_modules\/(react|react-dom|scheduler)\//],
  [
    'engine-libraries',
    /\/node_modules\/(@react-three|@dimforge|ecctrl|camera-controls|its-fine|suspend-react|react-use-measure|use-sync-external-store|zustand)\/|\/vendor\/physics\//,
  ],
];

const EARLY = [
  // Below the code: it has to come first, and builds the world while the physics is still on its way
  [/\.wasm$/, { as: 'fetch', type: 'application/wasm', fetchpriority: 'low' }],
  [/\.woff2$/, { as: 'font', type: 'font/woff2' }],
];

/**
 * Makes the built game open sooner: the page itself names everything the first picture needs, so nothing waits
 * until the code before it has come and run. Changes nothing while the game is being developed.
 * @returns {import('vite').Plugin}
 */
export function fastStart() {
  let base = '/';
  return {
    name: 'brick-engine:fast-start',
    apply: 'build',
    config: () => ({
      build: {
        rollupOptions: {
          output: { manualChunks: (id) => LIBRARIES.find(([, files]) => files.test(id))?.[0] },
        },
      },
    }),
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return html;
        const early = Object.keys(bundle).flatMap((file) => {
          const attrs = EARLY.find(([files]) => files.test(file))?.[1];
          return attrs ? [{ tag: 'link', attrs: { rel: 'preload', href: base + file, crossorigin: true, ...attrs }, injectTo: 'head' }] : [];
        });
        return { html: withStylesInside(html, bundle, base), tags: early };
      },
    },
  };
}

/** The styles of the page are small, and a file of their own would hold the first picture back for one more trip to the server. */
function withStylesInside(html, bundle, base) {
  return html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (link, href) => {
    const file = href.startsWith(base) ? href.slice(base.length) : href;
    const styles = bundle[file];
    if (styles?.type !== 'asset') return link;
    // Addresses inside of the file count from its folder, inside of the page from the page
    const css = String(styles.source).replace(/url\((["']?)(?!["']?(?:[a-z]+:|\/|#))([^"')]+)/g, (_, quote, path) => {
      return `url(${quote}${base}${posix.join(posix.dirname(file), path)}`;
    });
    return `<style>${css.trim()}</style>`;
  });
}
