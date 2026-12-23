import { Input, Select, Switch } from '@devtools/ui/kit';

export interface PluginSettingOption {
    label: string;
    options?: { label: string; value: number | string }[];
    type: 'boolean' | 'choice' | 'text';
}

export interface SettingsProps {
    onUpdate: (key: string, value: boolean | number | string) => void;
    options: Record<string, PluginSettingOption>;
    values: Record<string, unknown>;
}

/**
 * Port of applet components/settings/Settings.vue. Vue writes through the
 * `updatePluginSettings` RPC; the session has none, so the owner supplies
 * `onUpdate` and decides where the value goes.
 */
export function Settings({ onUpdate, options, values }: SettingsProps) {
    return (
        <div className="flex-1 overflow-y-auto p-2">
            <ul>
                {Object.entries(options).map(([key, item]) => (
                    <li className="flex items-center py-2" key={key}>
                        <div className="max-w-[190px] flex-1 py-1.5 text-sm select-none">
                            {item.label}
                        </div>
                        <div className="w-4/5">
                            {item.type === 'boolean' ? (
                                <div className="flex justify-start">
                                    <Switch
                                        onChange={(value) =>
                                            onUpdate(key, value)
                                        }
                                        value={Boolean(values[key])}
                                    />
                                </div>
                            ) : null}
                            {item.type === 'choice' ? (
                                <Select
                                    onChange={(value) => onUpdate(key, value)}
                                    options={item.options ?? []}
                                    value={values[key] as number | string}
                                />
                            ) : null}
                            {item.type === 'text' ? (
                                <Input
                                    onChange={(value) => onUpdate(key, value)}
                                    value={String(values[key] ?? '')}
                                />
                            ) : null}
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
