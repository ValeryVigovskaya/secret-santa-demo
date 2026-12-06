import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Home } from '../pages/home';
import './postcard.css';

const client = new QueryClient({
  defaultOptions: {
    queries: { retry: 1 },
    mutations: { gcTime: 0 },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}><Home /></QueryClientProvider>
  </StrictMode>,
);
