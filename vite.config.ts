import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) {
              return undefined;
            }

            if (id.includes('/recharts/')) {
              return 'charts';
            }

            if (id.includes('/motion/') || id.includes('/framer-motion/')) {
              return 'motion';
            }

            if (id.includes('/lucide-react/')) {
              return 'icons';
            }

            if (id.includes('/@base-ui/')) {
              return 'ui-vendor';
            }

            if (id.includes('/sonner/')) {
              return 'notifications';
            }

            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify: file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
