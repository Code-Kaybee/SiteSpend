import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rolldownOptions: {
      // The UI is client-only. Lucide marks its React exports for RSC bundlers.
      onwarn(warning, defaultHandler) {
        if (
          warning.code === 'MODULE_LEVEL_DIRECTIVE' &&
          warning.id?.includes('lucide-react/') &&
          warning.message.includes('use client')
        )
          return;
        defaultHandler(warning);
      },
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: 'stellar-xdr',
              test: /node_modules\/@stellar\/(js-xdr|stellar-sdk\/lib\/esm\/xdr)\//,
            },
          ],
        },
      },
    },
  },
});
