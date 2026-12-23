import type { InspectorNodeTag } from '@devtools/kit';
import { Tooltip } from '@devtools/ui/kit';

/** Vue's "functional" tag colours. */
const kind = { backgroundColor: '#eeeeee', textColor: '#555555' };
const context = { backgroundColor: '#54b9d1', textColor: '#ffffff' };
const escape = { backgroundColor: '#ff984f', textColor: '#000000' };

/**
 * The React component tags worth showing on a tree row, with their colours.
 * As in Vue, a plain component carries no tag: only what sets it apart.
 */
const componentTags: Record<
    string,
    { backgroundColor: string; textColor: string }
> = {
    class: kind,
    'context-consumer': context,
    'context-provider': context,
    'error-boundary': escape,
    'forward-ref': kind,
    lazy: kind,
    memo: kind,
    offscreen: kind,
    portal: escape,
    // Vue's suspense tag colour.
    suspense: { backgroundColor: '#e492e4', textColor: '#ffffff' }
};

/** The route search's mark: vue-router's pink `matches` tag. */
const routeMark = { backgroundColor: '#ec4899', textColor: '#000000' };

/** Drops the tags that only repeat what a component row already says. */
export function componentTreeTags(tags: string[] = []): string[] {
    return tags.filter((tag) => Object.hasOwn(componentTags, tag));
}

/** Port of `toHex`: inspector colours are numbers such as `0xeeeeee`. */
function toCssColor(color: number | string | undefined): string | undefined {
    return typeof color === 'number'
        ? `#${color.toString(16).padStart(6, '0')}`
        : color;
}

/**
 * Port of applet components/basic/NodeTag.vue. An inspector tag brings its own
 * colours; a React component tag is a string that takes them from the table
 * above, and any other string is neutral.
 */
export function NodeTag({ tag }: { tag: InspectorNodeTag | string }) {
    const value =
        typeof tag === 'string'
            ? {
                  label: tag,
                  ...(Object.hasOwn(componentTags, tag)
                      ? componentTags[tag]
                      : tag === 'matches'
                        ? routeMark
                        : undefined)
              }
            : tag;
    const color = toCssColor(value.textColor);
    const backgroundColor = toCssColor(value.backgroundColor);
    const badge = (
        <span
            className={`ml-2 rounded-sm px-1 text-[0.75rem] leading-snug ${backgroundColor ? '' : 'bg-gray-500/30'}`.trim()}
            style={{ backgroundColor, color }}
        >
            {value.label}
        </span>
    );
    return 'tooltip' in value && value.tooltip ? (
        <Tooltip popper={value.tooltip}>{badge}</Tooltip>
    ) : (
        badge
    );
}
