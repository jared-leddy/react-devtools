import { useState } from 'react';
import { IconSvg, Input } from '@devtools/ui/kit';
import { useCopy } from '../composables';
import { AppConnecting } from './AppConnecting';

export interface WaitForConnectionProps {
    local?: string;
    network?: string;
}

function scriptWrapper(source: string) {
    return `<script src="${source}"></script>`;
}

/** Port of WaitForConnection.vue. */
export function WaitForConnection({ local, network }: WaitForConnectionProps) {
    const [localSnippet, setLocal] = useState(() => scriptWrapper(local ?? ''));
    const [networkSnippet, setNetwork] = useState(() =>
        scriptWrapper(network ?? '')
    );
    const { copy } = useCopy();
    const row = (value: string, onChange: (value: string) => void) => (
        <div className="ui-fcc mt-3 flex-row gap-3">
            <Input className="w-[380px]!" onChange={onChange} value={value} />
            <IconSvg
                className="text-primary-300 hover:text-primary-500 cursor-pointer"
                name="i-carbon-copy"
                onClick={() => copy(value)}
            />
        </div>
    );
    return (
        <div className="ui-fcc h-screen w-screen">
            <AppConnecting>
                <p className="text-base-color pt-5 font-bold">
                    Waiting for connection...
                </p>
                {local && network ? (
                    <div className="mt-5">
                        <p className="text-base-color text-center text-sm opacity-80">
                            Add one of the following to the top of your page 👇:
                        </p>
                        {row(localSnippet, setLocal)}
                        {row(networkSnippet, setNetwork)}
                    </div>
                ) : null}
            </AppConnecting>
        </div>
    );
}
