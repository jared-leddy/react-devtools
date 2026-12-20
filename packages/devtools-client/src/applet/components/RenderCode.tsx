import { CodeBlock, IconSvg } from '@devtools/ui/kit';

/** Port of modules/components/components/RenderCode.vue. */
export function RenderCode({
    code,
    onClose
}: {
    code: string;
    onClose: () => void;
}) {
    return (
        <div className="absolute top-0 left-0 flex h-full w-full flex-col rounded-tr-[0.625rem] rounded-br-[0.625rem] bg-white p-2 dark:bg-[#121212]">
            <div className="flex h-12 w-full items-center justify-between p-2">
                <span className="font-medium">Render Code</span>
                <i
                    className="cursor-pointer hover:opacity-80"
                    onClick={onClose}
                >
                    <IconSvg name="i-carbon-close" />
                </i>
            </div>
            <div className="flex-1 overflow-scroll text-[0.875rem]">
                <CodeBlock code={code} lang="javascript" />
            </div>
        </div>
    );
}
