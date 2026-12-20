/**
 * Port of common/SFCView.vue. Vue compiles a remote single-file component at
 * runtime; React has no equivalent that avoids runtime code generation, so the
 * tab reports that it cannot render.
 */
export function SFCView({ name }: { name: string; sfc: string }) {
    return (
        <div className="flex h-full items-center justify-center p-4 text-center opacity-70">
            Tab {name} uses a single-file component, which React DevTools does
            not render.
        </div>
    );
}
