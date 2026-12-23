/**
 * What the extension panel is driven against: every value it should follow can
 * be changed from the page. Like app.tsx it imports only React.
 */
import { Component, createContext, useContext, useState } from 'react';
import { createRoot } from 'react-dom/client';

const ThemeContext = createContext('light');

function HookCounter({ label }: { label: string }) {
    const [count, setCount] = useState(7);
    const theme = useContext(ThemeContext);

    return (
        <p>
            {label}: {count} ({theme}){' '}
            <button
                id="increment"
                onClick={() => setCount((value) => value + 1)}
            >
                Increment
            </button>
        </p>
    );
}

class ClassCounter extends Component<object, { total: number }> {
    state = { total: 11 };

    render() {
        return (
            <p>
                Class total: {this.state.total}{' '}
                <button
                    id="class-increment"
                    onClick={() => this.setState({ total: 12 })}
                >
                    Increment class
                </button>
            </p>
        );
    }
}

/** Counts its own clicks, to show the picker swallows the one that picks it. */
function PickTarget() {
    const [clicks, setClicks] = useState(0);

    return (
        <p>
            <button
                id="pick-target"
                onClick={() => setClicks((value) => value + 1)}
            >
                Clicked {clicks}
            </button>
        </p>
    );
}

function PanelApp() {
    const [label, setLabel] = useState('first label');
    const [theme, setTheme] = useState('light');

    return (
        <ThemeContext.Provider value={theme}>
            <button id="rename" onClick={() => setLabel('second label')}>
                Rename
            </button>
            <button id="retheme" onClick={() => setTheme('dark')}>
                Retheme
            </button>
            <HookCounter label={label} />
            <ClassCounter />
            <PickTarget />
        </ThemeContext.Provider>
    );
}

createRoot(document.getElementById('root')!).render(<PanelApp />);
