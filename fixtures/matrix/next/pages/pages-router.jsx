import { useState } from 'react';

function NextPagesCounter() {
    const [visits, setVisits] = useState(31);

    return (
        <button id="increment" onClick={() => setVisits(visits + 1)}>
            Pages router visits: {visits}
        </button>
    );
}

export default function PagesRouterPage() {
    return <NextPagesCounter />;
}
