'use client';

import { useState } from 'react';

export function NextAppCounter() {
    const [visits, setVisits] = useState(21);

    return (
        <button id="increment" onClick={() => setVisits(visits + 1)}>
            App router visits: {visits}
        </button>
    );
}
