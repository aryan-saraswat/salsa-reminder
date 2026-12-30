import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Vite config with React and Tailwind CSS plugins.
export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
        host: true,
    },
});
