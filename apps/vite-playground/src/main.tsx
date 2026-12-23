import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { parsePerfCount, PerfFixture } from './PerfFixture';
import { VitePlaygroundApp } from './VitePlaygroundApp';
import './style.css';

const root = document.getElementById('root');

if (!root) {
    throw new Error('Vite playground root element was not found.');
}

const perfCount = parsePerfCount(window.location.search);

createRoot(root).render(
    <StrictMode>
        {perfCount ? <PerfFixture count={perfCount} /> : <VitePlaygroundApp />}
    </StrictMode>
);
