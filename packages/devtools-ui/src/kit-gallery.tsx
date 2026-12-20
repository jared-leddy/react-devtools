import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts.css';
import './tailwind.css';
import { Gallery } from './kit-gallery/Gallery';

const params = new URLSearchParams(location.search);
document.documentElement.classList.toggle(
    'dark',
    params.get('theme') !== 'light'
);
document.documentElement.style.background =
    params.get('theme') === 'light' ? '#fff' : '#121212';
const root = document.getElementById('root');
if (root) {
    createRoot(root).render(
        <StrictMode>
            <Gallery state={params.get('state') ?? 'static'} />
        </StrictMode>
    );
}
