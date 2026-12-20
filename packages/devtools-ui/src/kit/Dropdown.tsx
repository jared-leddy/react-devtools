import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Button, type ButtonProps } from './Button';
import { Popper, type FloatingCommonProps } from './Popper';

interface DropdownContextValue {
    disabled: boolean;
    hide: () => void;
}

const DropdownContext = createContext<DropdownContextValue | undefined>(
    undefined
);

/** Replaces `inject('$ui-dropdown-disabled')` and floating-vue's `v-close-popper`. */
export function useDropdown() {
    return useContext(DropdownContext);
}

export interface DropdownProps extends FloatingCommonProps {
    buttonClass?: string;
    buttonProps?: ButtonProps;
    /** Replaces the default button as the reference (Vue default slot). */
    children?: ReactNode;
    /** Content after the button label (Vue `button-icon-right` slot). */
    buttonIconRight?: ReactNode;
    /** Content before the button label (Vue `button-icon` slot). */
    buttonIcon?: ReactNode;
    label?: string;
    onVisibleChange?: (visible: boolean) => void;
    /** Popper content (Vue `popper` slot). */
    popper?: (controls: { hide: () => void }) => ReactNode;
}

/** Port of ui/src/components/Dropdown.vue (floating-vue Dropdown). */
export function Dropdown({
    buttonClass = '',
    buttonIcon,
    buttonIconRight,
    buttonProps = {},
    children,
    disabled = false,
    distance = 0,
    label,
    onVisibleChange,
    placement,
    popper,
    shown,
    skidding,
    trigger = 'click'
}: DropdownProps) {
    return (
        <Popper
            className="inline-block w-auto"
            content={({ hide }) => (
                <DropdownProvider disabled={disabled} hide={hide}>
                    <div className="overflow-hidden rounded-lg shadow-lg">
                        {popper ? (
                            popper({ hide })
                        ) : (
                            <div className="p-2 opacity-40">Empty...</div>
                        )}
                    </div>
                </DropdownProvider>
            )}
            disabled={disabled}
            distance={distance + 6}
            onShownChange={onVisibleChange}
            placement={placement}
            shown={shown}
            skidding={skidding}
            theme="dropdown"
            trigger={trigger}
        >
            {children ?? (
                <Button
                    {...buttonProps}
                    className={buttonClass}
                    disabled={disabled}
                    icon={buttonIcon}
                    iconRight={buttonIconRight}
                >
                    {label}
                </Button>
            )}
        </Popper>
    );
}

function DropdownProvider({
    children,
    disabled,
    hide
}: DropdownContextValue & { children: ReactNode }) {
    const value = useMemo(() => ({ disabled, hide }), [disabled, hide]);
    return (
        <DropdownContext.Provider value={value}>
            {children}
        </DropdownContext.Provider>
    );
}
