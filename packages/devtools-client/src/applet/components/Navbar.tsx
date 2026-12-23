import {
    useVirtualRoute,
    useVirtualRouter
} from '../composables/virtual-router';
import { cx } from '../../utils/cx';

/** Port of applet components/basic/Navbar.vue. */
export function Navbar() {
    const { currentRoute, routes } = useVirtualRoute();
    const router = useVirtualRouter();
    return (
        <ul className="flex gap-3">
            {routes.map((item) => (
                <li
                    className={cx(
                        'flex h-10 cursor-pointer items-center justify-center border-b-[2px] border-solid text-sm leading-none hover:opacity-100',
                        currentRoute.path === item.path
                            ? 'border-primary-400 font-medium text-primary-400 opacity-100'
                            : 'border-transparent opacity-70'
                    )}
                    key={item.path}
                    onClick={() => router.push(item.path)}
                >
                    {item.name}
                </li>
            ))}
        </ul>
    );
}
