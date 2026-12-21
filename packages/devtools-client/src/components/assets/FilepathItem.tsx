import { Tooltip } from '@devtools/ui/kit';
import { useCopy } from '../../composables';
import { cx } from '../../utils/cx';

export interface FilepathItemProps {
    filepath: string;
    lineBreak?: boolean;
}

/** Port of components/assets/FilepathItem.vue. */
export function FilepathItem({ filepath, lineBreak }: FilepathItemProps) {
    const { copy } = useCopy();
    return (
        <Tooltip popper="Copy file path">
            <button
                className={cx(
                    'text-left font-mono hover:underline',
                    !lineBreak && 'truncate overflow-hidden whitespace-nowrap'
                )}
                onClick={() => copy(filepath)}
                title={filepath}
                type="button"
            >
                {filepath}
            </button>
        </Tooltip>
    );
}
