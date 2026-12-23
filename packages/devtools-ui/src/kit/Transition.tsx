import { useEffect, useRef, useState, type ReactNode } from 'react';

type Phase = 'enter-from' | 'enter-to' | 'idle' | 'leave-from' | 'leave-to';

export interface TransitionClasses {
    enterFrom?: string;
    enterTo?: string;
    leaveFrom?: string;
    leaveTo?: string;
}

export interface TransitionProps extends TransitionClasses {
    /** Called with the class for the current phase while mounted. */
    children: (phaseClass: string | undefined) => ReactNode;
    /** Milliseconds a leave transition takes before unmounting. */
    duration?: number;
    onAfterLeave?: () => void;
    show: boolean;
}

/**
 * Vue `<Transition>` for React: mounts on show, applies enter/leave classes
 * for one frame each, and unmounts after the leave duration.
 */
export function Transition({
    children,
    duration = 300,
    enterFrom,
    enterTo,
    leaveFrom,
    leaveTo,
    onAfterLeave,
    show
}: TransitionProps) {
    const [mounted, setMounted] = useState(show);
    const [phase, setPhase] = useState<Phase>(show ? 'idle' : 'leave-to');
    const afterLeave = useRef(onAfterLeave);
    afterLeave.current = onAfterLeave;

    useEffect(() => {
        let frame = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;
        if (show) {
            setMounted(true);
            setPhase('enter-from');
            frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(() => {
                    setPhase('enter-to');
                    timer = setTimeout(() => setPhase('idle'), duration);
                });
            });
        } else {
            setPhase('leave-from');
            frame = requestAnimationFrame(() => {
                setPhase('leave-to');
                timer = setTimeout(() => {
                    setMounted(false);
                    afterLeave.current?.();
                }, duration);
            });
        }
        return () => {
            cancelAnimationFrame(frame);
            if (timer) clearTimeout(timer);
        };
    }, [duration, show]);

    if (!mounted) return null;
    const classes: Record<Phase, string | undefined> = {
        'enter-from': enterFrom,
        'enter-to': enterTo,
        idle: undefined,
        'leave-from': leaveFrom,
        'leave-to': leaveTo
    };
    return <>{children(classes[phase])}</>;
}
