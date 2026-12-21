/**
 * The store adapter case. A store only reaches DevTools through an adapter, so
 * this fixture is the one that imports a DevTools package.
 */
import { createNekuta, defineStore, NekutaStore, useStore } from '@nekuta/core';
import { registerNekutaDevTools } from '@devtools/nekuta-plugin';
import { createRoot } from 'react-dom/client';

const useCartStore = defineStore({
    id: 'cart',
    state: () => ({ items: 3 })
});

function CartSummary() {
    const cart = useStore(useCartStore);

    return <p id="items">Items: {cart.items}</p>;
}

const nekuta = createNekuta();

registerNekutaDevTools({ nekuta });
createRoot(document.getElementById('root')!).render(
    <NekutaStore nekuta={nekuta}>
        <CartSummary />
    </NekutaStore>
);
