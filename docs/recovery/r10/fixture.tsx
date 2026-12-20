import { useState } from 'react';
import { createRoot } from 'react-dom/client';

function CoexistCounter({ marker }: { marker: string }) {
    const [count, setCount] = useState(7);
    return (
        <button id="increment" onClick={() => setCount((value) => value + 1)}>
            {marker}: {count}
        </button>
    );
}
CoexistCounter.displayName = 'CoexistCounter';
function CoexistApp() {
    return (
        <main>
            <h1>R10 real renderer coexistence</h1>
            <CoexistCounter marker="R10 observed prop" />
        </main>
    );
}
CoexistApp.displayName = 'CoexistApp';
createRoot(document.getElementById('app')!).render(<CoexistApp />);
