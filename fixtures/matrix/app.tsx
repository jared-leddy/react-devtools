/**
 * An ordinary React app with the shapes DevTools has to read. It imports only
 * React: no DevTools package and no data attributes.
 */
import {
    Component,
    createContext,
    forwardRef,
    lazy,
    memo,
    Suspense,
    useContext,
    useState
} from 'react';
import { createPortal } from 'react-dom';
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
        return <p>Class total: {this.state.total}</p>;
    }
}

const MemoBadge = memo(function MemoBadge({ text }: { text: string }) {
    return <span>{text}</span>;
});

const ForwardField = forwardRef<HTMLInputElement>(
    function ForwardField(_props, ref) {
        return <input ref={ref} defaultValue="forwarded" />;
    }
);

const LazyPanel = lazy(async () => ({
    default: function LazyPanel() {
        return <p>Lazy panel</p>;
    }
}));

function PortalContent() {
    return <p>Portal content</p>;
}

function SecondRootWidget() {
    const [label] = useState('second root');

    return <p>{label}</p>;
}

function MatrixApp() {
    return (
        <ThemeContext.Provider value="dark">
            <HookCounter label="Hook count" />
            <ClassCounter />
            <MemoBadge text="memo" />
            <ForwardField />
            <Suspense fallback={<p>Loading</p>}>
                <LazyPanel />
            </Suspense>
            {createPortal(<PortalContent />, document.body)}
        </ThemeContext.Provider>
    );
}

createRoot(document.getElementById('root')!).render(<MatrixApp />);
createRoot(document.getElementById('secondary')!).render(<SecondRootWidget />);
