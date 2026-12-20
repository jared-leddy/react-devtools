/**
 * Port of applet components/basic/NodeTag.vue. Vue tags carry colours; React
 * component tags are plain strings, so they use the neutral badge colours.
 */
export function NodeTag({ tag }: { tag: string }) {
    return (
        <span className="ml-2 rounded-sm bg-gray-500/30 px-1 text-[0.75rem] leading-snug">
            {tag}
        </span>
    );
}
