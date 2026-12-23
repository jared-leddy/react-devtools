import { useMemo, useRef, useState } from 'react';
import { Button, IconSvg, Tooltip } from '@devtools/ui/kit';
import {
    useHover,
    useStateEditor,
    useStateEditorContext
} from '../../../composables';
import { cx } from '../../../utils/cx';
import { useToggleExpanded } from '../../composables/toggle-expanded';
import type { InspectorStateField } from '../../utils/state';
import {
    getEditableKind,
    parseEditedValue,
    toEditText
} from '../../utils/edit';
import { ToggleExpanded } from '../ToggleExpanded';
import { ChildStateViewer } from './ChildStateViewer';
import { StateFieldEditor } from './StateFieldEditor';
import { StateFieldInputEditor } from './StateFieldInputEditor';

const STATE_FIELDS_LIMIT_SIZE = 30;

interface Custom {
    display?: string;
    preview?: string;
    type?: string;
    value?: unknown;
}

function getCustom(value: unknown): Custom | undefined {
    if (value && typeof value === 'object' && '_custom' in value)
        return (value as { _custom: Custom })._custom;
    return undefined;
}

function getPrimitiveType(value: unknown): string {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    return typeof value;
}

interface Display {
    className: string;
    text: string;
}

/** Port of `formatInspectorStateValue` for the React value shapes. */
function describe(value: unknown): Display {
    const custom = getCustom(value);
    if (custom) {
        const type = custom.type ?? 'string';
        return {
            className: `${type}-custom-state`,
            text: custom.display ?? ''
        };
    }
    switch (getPrimitiveType(value)) {
        case 'string':
            return { className: 'string-state-type', text: String(value) };
        case 'number':
        case 'bigint':
            return { className: 'literal-state-type', text: String(value) };
        case 'boolean':
            return { className: 'boolean-state-type', text: String(value) };
        case 'null':
            return { className: 'null-state-type', text: 'null' };
        case 'undefined':
            return { className: 'literal-state-type', text: 'undefined' };
        default:
            if (Array.isArray(value))
                return {
                    className: 'array-custom-state',
                    text: `Array(${value.length})`
                };
            if (typeof value === 'object')
                return { className: 'object-custom-state', text: 'Object' };
            return { className: 'unknown-state-type', text: String(value) };
    }
}

function getChildren(
    field: InspectorStateField
): Array<{ key: string; value: unknown }> {
    const nested = getCustom(field.value)
        ? getCustom(field.value)?.value
        : field.value;
    if (Array.isArray(nested))
        return nested.map((value, index) => ({ key: String(index), value }));
    if (nested && typeof nested === 'object' && !getCustom(nested))
        return Object.entries(nested as Record<string, unknown>).map(
            ([key, value]) => ({ key, value })
        );
    return [];
}

/** Port of StateFieldViewer.vue. Fields the page marks editable change in place. */
export function StateFieldViewer({
    data,
    depth,
    expandedStateId = '',
    index
}: {
    data: InspectorStateField;
    depth: number;
    expandedStateId?: string;
    index: string;
}) {
    const [limit, setLimit] = useState(STATE_FIELDS_LIMIT_SIZE);
    const { expanded, toggleExpanded } = useToggleExpanded(expandedStateId);
    const container = useRef<HTMLDivElement>(null);
    const { isHovering } = useHover(container);
    const { disableEdit, onEdit } = useStateEditorContext();
    const { editing, editingText, setEditingText, toggleEditing } =
        useStateEditor();
    const [editError, setEditError] = useState<string>();
    const editKind = getEditableKind(data.value);
    const canEdit =
        !disableEdit &&
        !!onEdit &&
        !!data.editable &&
        !!data.editPath &&
        !!editKind;
    const startEditing = () => {
        setEditError(undefined);
        setEditingText(toEditText(data.value));
        toggleEditing();
    };
    const submitEdit = async () => {
        if (!onEdit || !data.editPath || !editKind) return;
        const parsed = parseEditedValue(editKind, editingText);
        if (!parsed.ok) return;
        const response = await onEdit({
            path: data.editPath,
            value: parsed.value
        });
        if (response.ok) {
            setEditError(undefined);
            toggleEditing();
        } else setEditError(response.error);
    };
    const display = describe(data.value);
    const custom = getCustom(data.value);
    const path = useMemo(() => data.path ?? [data.key], [data.key, data.path]);
    const displayedKey = path[path.length - 1];
    const allChildren = useMemo(() => getChildren(data), [data]);
    const id = `${depth}-${index}`;
    const open = expanded.includes(id);
    // Rows are only built once a field is open, so a deep value costs nothing
    // until the user expands it.
    const children = useMemo<InspectorStateField[]>(
        () =>
            allChildren.slice(0, open ? limit : 0).map((child) => ({
                editable: false,
                key: child.key,
                path: [...path, child.key],
                stateType: data.stateType,
                value: child.value
            })),
        [allChildren, data.stateType, limit, open, path]
    );
    const hasChildren = allChildren.length > 0;
    const isString = getPrimitiveType(data.value) === 'string';
    const isCustomFunction = custom?.type === 'function';
    const isComponent = custom?.type === 'component';
    return (
        <div>
            <div
                className={cx(
                    'font-data-field flex items-center text-[0.875rem]',
                    hasChildren && 'cursor-pointer hover:bg-active'
                )}
                onClick={() => toggleExpanded(id)}
                ref={container}
                style={{ paddingLeft: `${depth * 15 + 4}px` }}
            >
                {hasChildren ? (
                    <ToggleExpanded value={open} />
                ) : (
                    <span className="pl-5" />
                )}
                <span className="whitespace-nowrap text-purple-700 opacity-70 dark:text-purple-300">
                    {displayedKey}
                </span>
                <span className="mx-1">:</span>
                <span
                    className={cx(
                        'flex whitespace-nowrap dark:text-[#bdc6cf]',
                        display.className,
                        isCustomFunction &&
                            'italic [&>span]:font-[Menlo,monospace] [&>span]:text-[#0033cc] dark:[&>span]:text-[#997fff]!',
                        isComponent &&
                            'text-primary-500 before:text-[#aaa] before:content-["<"] after:text-[#aaa] after:content-[">"]'
                    )}
                >
                    {editing ? (
                        <StateFieldInputEditor
                            current={data.value}
                            onCancel={toggleEditing}
                            onChange={setEditingText}
                            onSubmit={() => void submitEdit()}
                            value={editingText}
                        />
                    ) : custom?.preview ? (
                        <Tooltip popper={custom.preview}>
                            <span className="flex">{display.text}</span>
                        </Tooltip>
                    ) : (
                        <span
                            className={cx(
                                'flex max-w-[30rem] whitespace-nowrap',
                                isString
                                    ? 'select-text truncate'
                                    : 'overflow-hidden text-ellipsis'
                            )}
                            title={
                                isString
                                    ? String(data.value)
                                    : display.text.length > 60
                                      ? display.text
                                      : undefined
                            }
                        >
                            {isString ? `"${display.text}"` : display.text}
                        </span>
                    )}
                </span>
                <StateFieldEditor
                    data={data}
                    hovering={isHovering}
                    onEdit={canEdit ? startEditing : undefined}
                />
            </div>
            {editError ? (
                <div
                    className="text-[0.75rem] text-rose-500"
                    role="alert"
                    style={{ paddingLeft: `${depth * 15 + 24}px` }}
                >
                    {editError}
                </div>
            ) : null}
            {hasChildren && open ? (
                <div>
                    <ChildStateViewer
                        data={children}
                        depth={depth}
                        expandedStateId={expandedStateId}
                        index={index}
                    />
                    {allChildren.length > limit ? (
                        <Tooltip popper="Show more">
                            <Button
                                className="ml-4"
                                flat
                                icon={
                                    <IconSvg name="i-material-symbols-more-horiz" />
                                }
                                onClick={() =>
                                    setLimit((n) => n + STATE_FIELDS_LIMIT_SIZE)
                                }
                                size="mini"
                            />
                        </Tooltip>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}
