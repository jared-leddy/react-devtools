import type { ReactNode } from 'react';
import { Button, type ButtonProps } from './Button';
import { cx } from './cx';
import { Dropdown, useDropdown } from './Dropdown';
import { Icon } from './Icon';

export interface SelectOption<Value extends number | string, Label> {
    label: Label;
    value: Value;
}

interface SelectBaseProps<Value extends number | string, Label> {
    autoClose?: boolean;
    /** Custom reference element (Vue `button` slot). */
    button?: ReactNode;
    buttonProps?: ButtonProps;
    disabled?: boolean;
    labelRenderer?: (label: Label) => string;
    /** Custom row renderer (Vue `item` slot). */
    item?: (props: {
        active: boolean;
        disabled: boolean;
        item: SelectOption<Value, Label>;
    }) => ReactNode;
    options: SelectOption<Value, Label>[];
    placeholder?: string;
}

export type SelectProps<Value extends number | string, Label> =
    | (SelectBaseProps<Value, Label> & {
          multiple: true;
          onChange: (value: Value[]) => void;
          value: Value[];
      })
    | (SelectBaseProps<Value, Label> & {
          multiple?: false;
          onChange: (value: Value) => void;
          value: Value;
      });

/** Port of ui/src/components/Select.vue (v-model becomes value/onChange). */
export function Select<Value extends number | string, Label = string>(
    props: SelectProps<Value, Label>
) {
    const {
        autoClose = true,
        button,
        buttonProps,
        disabled = false,
        item,
        labelRenderer = (label: Label) => String(label),
        options,
        placeholder = 'Select...'
    } = props;
    const isActive = (candidate: Value) =>
        props.multiple
            ? props.value.includes(candidate)
            : candidate === props.value;
    const selected = options.find((option) => option.value === props.value);
    const label = selected?.label ? labelRenderer(selected.label) : placeholder;

    function toggle(option: SelectOption<Value, Label>) {
        if (props.multiple) {
            props.onChange(
                props.value.includes(option.value)
                    ? props.value.filter((value) => value !== option.value)
                    : [...props.value, option.value]
            );
        } else {
            props.onChange(option.value);
        }
    }

    return (
        <Dropdown
            buttonIconRight={
                <Icon className="inline" icon="i-mdi-chevron-down" />
            }
            buttonProps={buttonProps}
            disabled={disabled}
            label={label}
            popper={() => (
                <div className="m-1 flex w-auto min-w-35 flex-col">
                    {options.map((option) =>
                        item ? (
                            <div
                                className="cursor-pointer"
                                key={option.value}
                                onClick={() => toggle(option)}
                            >
                                {item({
                                    active: isActive(option.value),
                                    disabled,
                                    item: option
                                })}
                            </div>
                        ) : (
                            <SelectItem
                                active={isActive(option.value)}
                                autoClose={autoClose}
                                disabled={disabled}
                                key={option.value}
                                onSelect={() => toggle(option)}
                            >
                                {String(option.label)}
                            </SelectItem>
                        )
                    )}
                </div>
            )}
        >
            {button}
        </Dropdown>
    );
}

function SelectItem({
    active,
    autoClose,
    children,
    disabled,
    onSelect
}: {
    active: boolean;
    autoClose: boolean;
    children: ReactNode;
    disabled: boolean;
    onSelect: () => void;
}) {
    const dropdown = useDropdown();
    return (
        <Button
            className={cx(
                'flex-[auto_1_1]',
                active ? 'active' : 'not-hover:bg-transparent!'
            )}
            disabled={disabled}
            onClick={() => {
                onSelect();
                if (autoClose) dropdown?.hide();
            }}
            round="normal"
        >
            {children}
        </Button>
    );
}
