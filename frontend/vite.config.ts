import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

// Vite config with React and Tailwind CSS plugins.
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const apiToken = env.API_TOKEN ?? 'dev-token-change-me';
    const backendOrigin = env.BACKEND_ORIGIN ?? 'http://localhost:3000';

    return {
        plugins: [react(), tailwindcss()],
        server: {
            host: true,
            proxy: {
                '/videos': {
                    target: backendOrigin,
                    changeOrigin: true,
                    headers: {
                        Authorization: `Bearer ${apiToken}`,
                    },
                },
            },
        },
    };
});
