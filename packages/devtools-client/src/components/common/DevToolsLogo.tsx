import type { SVGProps } from 'react';

/** Port of common/DevToolsLogo.vue with the React atom in place of the Vue mark. */
export function DevToolsLogo(props: SVGProps<SVGSVGElement>) {
    return (
        <svg
            fill="none"
            viewBox="0 0 566 154"
            xmlns="http://www.w3.org/2000/svg"
            {...props}
        >
            <g transform="translate(0 0) scale(0.77)" fill="none">
                <ReactAtom />
            </g>
            <text
                fill="currentColor"
                fontFamily="DM Sans, Avenir, Helvetica, Arial, sans-serif"
                fontSize="96"
                fontWeight="700"
                x="152"
                y="118"
            >
                DevTools
            </text>
        </svg>
    );
}

/** The React atom: three orbits and a nucleus, in the React cyan. */
export function ReactAtom() {
    return (
        <g stroke="#61dafb" strokeWidth="9" fill="none">
            <circle cx="100" cy="100" fill="#61dafb" r="14" stroke="none" />
            <ellipse cx="100" cy="100" rx="88" ry="34" />
            <ellipse
                cx="100"
                cy="100"
                rx="88"
                ry="34"
                transform="rotate(60 100 100)"
            />
            <ellipse
                cx="100"
                cy="100"
                rx="88"
                ry="34"
                transform="rotate(120 100 100)"
            />
        </g>
    );
}

/** Square React mark used by the rail and the connecting screen. */
export function ReactLogo({ className, ...props }: SVGProps<SVGSVGElement>) {
    return (
        <svg
            className={className}
            viewBox="0 0 200 200"
            xmlns="http://www.w3.org/2000/svg"
            {...props}
        >
            <ReactAtom />
        </svg>
    );
}
