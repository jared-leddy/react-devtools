import { createRoot } from 'react-dom/client';
import './style.css';

const root = document.getElementById('root');

if (root) {
    createRoot(root).render(
        <div className="dt-extension-smoke">
            <section
                aria-label="React root tree"
                className="dt-extension-smoke__tree"
            >
                <h2>Root tree</h2>
                <ol>
                    <li>App</li>
                    <li>SmokeFixture</li>
                </ol>
            </section>
        </div>
    );
}
